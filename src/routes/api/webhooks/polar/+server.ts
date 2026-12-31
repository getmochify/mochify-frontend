import { validateEvent, WebhookVerificationError } from '@polar-sh/sdk/webhooks';
import { Kysely } from 'kysely';
import { D1Dialect } from 'kysely-d1';
import { env } from '$env/dynamic/private';
// Build-time inlined — CF_WORKER_* live in the build env (like the auth handoff
// routes), NOT the Worker's runtime bindings, so they must come from static/private.
// Reading them via $env/dynamic/private would resolve to undefined at runtime and
// silently skip the token-bucket reseed on every plan change.
import { CF_WORKER_URL } from '$env/static/private';
import { PUBLIC_APP_URL } from '$env/static/public';
import type { RequestHandler } from './$types';
import { getPostHogClient } from '$lib/server/posthog';
import { mintAbandonedCartDiscount, planForProduct } from '$lib/server/discounts';
import { sendAbandonedCartEmails } from '$lib/server/emails/abandonedCart';
import {
	qualifyForRecovery,
	claimCheckout,
	attachDiscount,
	recoveryPrices,
	settleConversion
} from '$lib/server/abandonedCart';
import { mirrorPlan } from '$lib/server/resendContacts';
import { cancelCartFollowups } from '$lib/server/pendingEmails';
import { recordDayPassOrder, settleDayPassUpsell } from '$lib/server/dayPassUpsell';
import { sendDayPassLink } from '$lib/server/dayPassLink';
import { reseedBucket, sha256Hex } from '$lib/server/bucket';
import {
	claimPendingDayPass,
	dayPassOpsForProduct,
	grantDayPass,
	parkDayPass
} from '$lib/server/dayPassGrant';

async function updateUsageKv(
	kv: KVNamespace | undefined,
	userId: string,
	plan: string,
	opsLimit: number
): Promise<void> {
	if (!kv) return;
	const raw = await kv.get(userId).catch(() => null);
	const existing = raw ? (JSON.parse(raw) as { remaining?: number }) : null;
	// Preserve how many ops they've used so the counter doesn't reset visually,
	// but always update quota and plan to the new values.
	const usedSoFar =
		existing?.remaining !== undefined
			? Math.max(0, (existing as { remaining: number; quota?: number }).quota ?? opsLimit) -
				existing.remaining
			: 0;
	await kv
		.put(
			userId,
			JSON.stringify({
				remaining: Math.max(0, opsLimit - usedSoFar),
				quota: opsLimit,
				plan,
				updatedAt: new Date().toISOString()
			})
		)
		.catch(() => {});
}

// The Free plan's monthly allowance: matches /pricing, the dashboard's seed row
// and the worker's PLAN_LIMITS.free.
const FREE_OPS_LIMIT = 25;

// Subscription plans whose holder buying a Day Pass gets it as a top-up rather
// than a plan change. Same set as STORAGE_PLANS in $lib/server/storagePlan.
const SUBSCRIPTION_PLANS = new Set(['seller', 'pro', 'growth']);

// Add a Day Pass's uploads to a subscriber's live bucket without touching their
// plan (worker /credit; see applyCredit in mochify-worker's quota.ts). Unlike
// reseedBucket this throws on failure: the worker applies each orderId once, so
// letting the webhook 500 and Polar retry is safe, and a silently dropped
// credit is a paid-for pass that never arrived.
async function creditBucket(userId: string, amount: number, orderId: string): Promise<string> {
	if (!CF_WORKER_URL || !env.CF_WORKER_TOKEN) throw new Error('[daypass] worker not configured');
	const res = await fetch(`${CF_WORKER_URL}/credit`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', 'X-Worker-Token': env.CF_WORKER_TOKEN ?? '' },
		body: JSON.stringify({ identifier: await sha256Hex(userId), userId, amount, orderId })
	});
	if (!res.ok)
		throw new Error(`[daypass] credit failed: ${res.status} ${await res.text().catch(() => '')}`);
	const { status } = (await res.json()) as { status: string };
	return status;
}

// Resolve the app user id for a Polar customer. Prefer the externalId set at
// checkout; fall back to an email match for customers created without one. A
// day-pass buyer (order.created, bought via a raw Polar link while often logged
// out) gets a Polar customer with NO externalId; when they later subscribe,
// Polar reuses that email-matched customer, so the subscription webhook arrives
// with externalId still empty. Without this fallback that webhook silently
// no-ops (if (!userId) break) and the paying user stays on free.
async function resolveUserId(
	db: D1Database,
	customer: { externalId?: string | null; email?: string | null }
): Promise<string | null> {
	if (customer.externalId) return customer.externalId;
	if (customer.email) {
		const row = await db
			// lower() on both sides, like every other lookup of a Polar email, and
			// what lets it use idx_user_email_lower.
			.prepare('SELECT id FROM user WHERE lower(email) = lower(?) LIMIT 1')
			.bind(customer.email)
			.first<{ id: string }>();
		return row?.id ?? null;
	}
	return null;
}

// Whether the profile has moved on to a different subscription than `subId`.
// Someone who switches plan by buying the new one and then cancelling the old
// one still gets the old one's ending events, which must not take away the plan
// they are paying for.
async function onAnotherSubscription(
	db: D1Database,
	userId: string,
	subId: string
): Promise<boolean> {
	const row = await db
		.prepare('SELECT polar_subscription_id FROM profile WHERE user_id = ? LIMIT 1')
		.bind(userId)
		.first<{ polar_subscription_id: string | null }>();
	return !!row?.polar_subscription_id && row.polar_subscription_id !== subId;
}

export const POST: RequestHandler = async ({ request, platform }) => {
	const body = await request.text();
	const headers = Object.fromEntries(request.headers.entries());

	let event;
	try {
		event = validateEvent(body, headers, env.POLAR_WEBHOOK_SECRET);
	} catch (err) {
		if (err instanceof WebhookVerificationError) {
			return new Response('Invalid signature', { status: 403 });
		}
		return new Response('Webhook error', { status: 400 });
	}

	const db = platform?.env?.DB;
	if (!db) return new Response('Database unavailable', { status: 503 });

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const kysely = new Kysely<any>({ dialect: new D1Dialect({ database: db }) });
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const kv = platform?.env?.USAGE_KV;

	const PRODUCT_PLAN_MAP: Record<string, { plan: 'seller' | 'pro' | 'growth'; ops_limit: number }> =
		{
			[env.POLAR_PRODUCT_ID_SELLER_MONTHLY]: { plan: 'seller', ops_limit: 300 },
			[env.POLAR_PRODUCT_ID_SELLER_YEARLY]: { plan: 'seller', ops_limit: 300 },
			[env.POLAR_PRODUCT_ID_PRO_MONTHLY]: { plan: 'pro', ops_limit: 1200 },
			[env.POLAR_PRODUCT_ID_PRO_YEARLY]: { plan: 'pro', ops_limit: 1200 },
			// Inert until POLAR_PRODUCT_ID_GROWTH_* env vars are set to the Polar product
			// IDs. `?? ''` keeps the computed key a string before the vars are defined
			// (svelte-kit only types known env vars as string); '' never matches a real id.
			[env.POLAR_PRODUCT_ID_GROWTH_MONTHLY ?? '']: { plan: 'growth', ops_limit: 5000 },
			[env.POLAR_PRODUCT_ID_GROWTH_YEARLY ?? '']: { plan: 'growth', ops_limit: 5000 }
		};

	switch (event.type) {
		// Subscription became active (first payment succeeded).
		case 'subscription.active':
		// Subscription was created (may still be awaiting payment).
		case 'subscription.created':
		// Subscription renewed or plan changed.
		case 'subscription.updated': {
			const sub = event.data;
			const userId = await resolveUserId(db, sub.customer);
			if (!userId) break;

			// Still 'active' after a cancellation until the paid period ends, so
			// this keeps the plan for the time already paid for.
			const isActive = sub.status === 'active';
			// Only a subscription that is ending can be the stale one; a live one
			// with a new id is a plan switch and must take over.
			if (
				(!isActive || sub.cancelAtPeriodEnd) &&
				(await onAnotherSubscription(db, userId, sub.id))
			)
				break;
			const tier = PRODUCT_PLAN_MAP[sub.product.id];
			if (!tier) {
				console.error(
					`[webhook] Unknown product id=${sub.product.id}. Known: ${JSON.stringify(Object.keys(PRODUCT_PLAN_MAP))}`
				);
			}
			const resolvedTier = tier ?? { plan: 'free' as const, ops_limit: FREE_OPS_LIMIT };
			const plan = isActive ? resolvedTier.plan : 'free';
			const opsLimit = isActive ? resolvedTier.ops_limit : FREE_OPS_LIMIT;
			const periodEnd = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : null;
			const now = Date.now();

			await kysely
				.insertInto('profile')
				.values({
					user_id: userId,
					plan,
					polar_subscription_id: sub.id,
					polar_customer_id: sub.customer.id,
					quota_period_end: periodEnd,
					ops_limit: opsLimit,
					created_at: now,
					updated_at: now
				})
				.onConflict((oc) =>
					oc.column('user_id').doUpdateSet({
						plan,
						polar_subscription_id: sub.id,
						polar_customer_id: sub.customer.id,
						quota_period_end: periodEnd,
						ops_limit: opsLimit,
						updated_at: now
					})
				)
				.execute();
			await updateUsageKv(kv, userId, plan, opsLimit);
			await reseedBucket(userId, plan, opsLimit, periodEnd);
			// Keep the Resend contact's `tier` property honest. Segments are built
			// on it, so a subscriber left sitting at `free` would keep receiving the
			// upgrade nudges they have just paid to stop seeing. Awaited after the
			// D1 write like every other mirror, and it swallows its own errors.
			await mirrorPlan(db, platform?.env?.RESEND_API_KEY, userId);
			if (isActive) {
				// Runs on all three of created/active/updated, not just active, so the
				// follow-up cancel gets more than one attempt. See settleConversion.
				const recovery = await settleConversion(
					db,
					platform?.env?.RESEND_API_KEY,
					userId,
					sub.discountId ?? null
				).catch((e) => {
					console.error('[abandoned-cart] settle failed:', e);
					return null;
				});
				await settleDayPassUpsell(
					db,
					platform?.env?.RESEND_API_KEY,
					userId,
					sub.discountId ?? null
				);

				const posthog = getPostHogClient();
				posthog.capture({
					distinctId: userId,
					event: 'subscription_activated',
					properties: { plan, ops_limit: opsLimit, webhook_event: event.type }
				});
				// Only on the webhook that recorded the conversion, so renewals
				// and the other two events of the same upgrade do not repeat it.
				if (recovery) {
					posthog.capture({
						distinctId: userId,
						event: 'abandoned_cart_converted',
						properties: { plan, discount_code: recovery.discount_code, checkout_id: recovery.id }
					});
				}
				await posthog.flush();
			}
			break;
		}

		// Checkout session timed out without being completed. This is the abandoned
		// cart trigger. It is inert until `checkout.expired` is ticked on for this
		// endpoint in the Polar dashboard — adding the case here is not enough.
		case 'checkout.expired': {
			const co = event.data;
			const posthog = getPostHogClient();

			const userId = await resolveUserId(db, {
				externalId: co.externalCustomerId,
				email: co.customerEmail
			});
			const email = co.customerEmail;
			// Billing country, for the payment-method targeting in the recovery
			// email (see indiaPaymentNote in emails/abandonedCart). Null when the
			// buyer left before filling the address in, which is fine: a decline
			// happens after that step.
			const country = co.customerBillingAddress?.country ?? null;
			// Only Seller and Pro. A day pass checkout that expires is not a cart
			// we have an offer for, and Growth is left out by design (see
			// discountableProductIds), so both are reported as 'not_a_plan'.
			const target = planForProduct(co.productId);

			const skip = !userId ? 'no_user' : !email ? 'no_email' : !target ? 'not_a_plan' : null;
			if (skip) {
				posthog.capture({
					distinctId: userId ?? email ?? 'anonymous',
					event: 'abandoned_cart_detected',
					// `prewarm`: a Day Pass checkout created ahead of a click that
					// may never have come (see `prewarmDayPass`), so most of these
					// were never opened. Filter on it before reading the count.
					properties: { qualified: false, reason: skip, prewarm: co.metadata?.prewarm === '1' }
				});
				await posthog.flush();
				break;
			}

			const qualified = await qualifyForRecovery(db, userId!);
			posthog.capture({
				distinctId: userId!,
				event: 'abandoned_cart_detected',
				properties: {
					qualified: qualified.ok,
					reason: qualified.ok ? null : qualified.reason,
					plan: target!.plan,
					country
				}
			});

			if (!qualified.ok) {
				await posthog.flush();
				break;
			}

			// Claim before minting. A Polar redelivery that gets here concurrently
			// loses this insert and exits, rather than minting a second live code.
			const claimed = await claimCheckout(db, {
				id: co.id,
				userId: userId!,
				email: email!,
				productId: co.productId,
				plan: target!.plan,
				billing: target!.billing,
				country
			});
			if (!claimed) {
				await posthog.flush();
				break;
			}

			const discount = await mintAbandonedCartDiscount(userId!);
			if (!discount) {
				// The row stays claimed with no discount. Deliberate: retrying risks
				// a duplicate mint, and the 30-day suppression will not trap the user
				// forever. The console.error in mintAbandonedCartDiscount is the alert.
				await posthog.flush();
				break;
			}

			const emails = await sendAbandonedCartEmails(platform?.env?.RESEND_API_KEY, email!, userId!, {
				plan: target!.plan,
				// Always offer monthly. The discount is scoped to the monthly
				// products, so linking someone back to an annual checkout would
				// hand them a code Polar then refuses to apply.
				billing: 'monthly',
				code: discount.code,
				appUrl: PUBLIC_APP_URL,
				country,
				prices: await recoveryPrices(kv, target!.plan, co.currency)
			});

			await attachDiscount(db, co.id, discount, emails);

			// Only when Resend accepted it; sendAbandonedCartEmails logs a refusal.
			if (emails.firstId !== null) {
				posthog.capture({
					distinctId: userId!,
					event: 'abandoned_cart_email_sent',
					properties: {
						plan: target!.plan,
						discount_code: discount.code,
						scheduled_followup: emails.followupId !== null
					}
				});
			}
			await posthog.flush();
			break;
		}

		// User re-activated a previously cancelled subscription before it expired.
		case 'subscription.uncanceled': {
			const sub = event.data;
			const userId = await resolveUserId(db, sub.customer);
			if (!userId) break;

			const unctier = PRODUCT_PLAN_MAP[sub.product.id];
			if (!unctier) {
				console.error(`[webhook] uncanceled: Unknown product id=${sub.product.id}`);
			}
			const tier = unctier ?? { plan: 'free' as const, ops_limit: FREE_OPS_LIMIT };
			const periodEnd = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : null;
			const now = Date.now();

			await kysely
				.insertInto('profile')
				.values({
					user_id: userId,
					plan: tier.plan,
					polar_subscription_id: sub.id,
					polar_customer_id: sub.customer.id,
					quota_period_end: periodEnd,
					ops_limit: tier.ops_limit,
					created_at: now,
					updated_at: now
				})
				.onConflict((oc) =>
					oc.column('user_id').doUpdateSet({
						plan: tier.plan,
						polar_subscription_id: sub.id,
						polar_customer_id: sub.customer.id,
						quota_period_end: periodEnd,
						ops_limit: tier.ops_limit,
						updated_at: now
					})
				)
				.execute();
			await updateUsageKv(kv, userId, tier.plan, tier.ops_limit);
			await reseedBucket(userId, tier.plan, tier.ops_limit, periodEnd);
			await mirrorPlan(db, platform?.env?.RESEND_API_KEY, userId);
			break;
		}

		// Cancelled, but paid up to the end of the period: access stays until then,
		// as the pricing FAQ promises, so this only records it. The downgrade is
		// `subscription.revoked` below. This used to downgrade here too, cutting
		// people off early whenever it arrived after `subscription.updated`.
		case 'subscription.canceled': {
			const sub = event.data;
			const userId = await resolveUserId(db, sub.customer);
			if (!userId) break;

			const posthog = getPostHogClient();
			posthog.capture({
				distinctId: userId,
				event: 'subscription_cancelled',
				properties: { webhook_event: event.type }
			});
			await posthog.flush();
			break;
		}

		// Access is over: the cancelled period ended, it was cancelled with
		// immediate effect, or payment retries ran out.
		case 'subscription.revoked': {
			const sub = event.data;
			const userId = await resolveUserId(db, sub.customer);
			if (!userId) break;
			if (await onAnotherSubscription(db, userId, sub.id)) break;

			const now = Date.now();
			await kysely
				.insertInto('profile')
				.values({
					user_id: userId,
					plan: 'free',
					polar_subscription_id: null,
					polar_customer_id: sub.customer.id,
					quota_period_end: null,
					ops_limit: FREE_OPS_LIMIT,
					created_at: now,
					updated_at: now
				})
				.onConflict((oc) =>
					oc.column('user_id').doUpdateSet({
						plan: 'free',
						polar_subscription_id: null,
						polar_customer_id: sub.customer.id,
						quota_period_end: null,
						ops_limit: FREE_OPS_LIMIT,
						updated_at: now
					})
				)
				.execute();
			await updateUsageKv(kv, userId, 'free', FREE_OPS_LIMIT);
			await reseedBucket(userId, 'free', FREE_OPS_LIMIT, null);
			await mirrorPlan(db, platform?.env?.RESEND_API_KEY, userId);
			const posthog = getPostHogClient();
			posthog.capture({
				distinctId: userId,
				event: 'subscription_cancelled',
				properties: { webhook_event: event.type }
			});
			await posthog.flush();
			break;
		}

		// One-time day pass purchase.
		case 'order.created': {
			const order = event.data;
			// Only process paid, one-time purchases for a day pass product: the
			// Day Pass or Day Pass+, which differ only in how many uploads.
			if (order.status !== 'paid') break;
			if (order.billingReason !== 'purchase') break;
			const passOps = dayPassOpsForProduct(order.product?.id);
			if (passOps === null) break;

			const email = order.customer.email;
			if (!email) break;

			// One per Polar order, whichever path below grants it: the count of
			// paid passes, rather than summing day_pass_pending and
			// day_pass_activated or trusting the client's checkout_overlay_paid.
			// Polar can retry a webhook, so count distinct polar_order_id.
			{
				const posthog = getPostHogClient();
				posthog.capture({
					distinctId: email,
					event: 'day_pass_order_paid',
					properties: { polar_order_id: order.id, ops: passOps }
				});
				await posthog.flush();
			}

			// A subscriber gets the pass as a top-up. The path below writes
			// plan 'day' over whatever they had, and a lapsed pass reads as
			// free, so a Seller, Pro or Growth customer who bought one was on
			// the free tier a day later. Checked before the magic link: they
			// already have an account, and a Polar retry would resend it.
			// Case-insensitive, like every other lookup of a Polar email: an
			// exact match let a subscriber whose Polar address differed only in
			// case fall through to the path below and lose their plan. The same
			// row serves the grant below, so one lookup covers both.
			const existing = await db
				.prepare(
					'SELECT u.id AS id, u.email AS email, p.plan AS plan FROM user u LEFT JOIN profile p ON p.user_id = u.id WHERE lower(u.email) = lower(?) LIMIT 1'
				)
				.bind(email)
				.first<{ id: string; email: string; plan: string | null }>();
			if (existing?.plan && SUBSCRIPTION_PLANS.has(existing.plan)) {
				const status = await creditBucket(existing.id, passOps, order.id);
				if (status === 'ok') {
					const posthog = getPostHogClient();
					posthog.capture({
						distinctId: existing.id,
						event: 'day_pass_activated',
						properties: {
							polar_order_id: order.id,
							mode: 'subscriber_credit',
							plan: existing.plan,
							ops: passOps
						}
					});
					await posthog.flush();
				}
				break;
			}

			// They may be here because the abandoned cart email pointed them at the
			// pass (its India UPI note does), so don't follow up on that cart two
			// days later. The cart stays unconverted: a pass is not the plan, and
			// the code they were sent still works. Swallows its own errors.
			if (existing) await cancelCartFollowups(db, platform?.env?.RESEND_API_KEY, existing.id);

			// What this pass cost, for the Seller upsell that follows it. Recorded
			// before either grant path below, because both end in grantDayPass,
			// which reads it. First pass per buyer only; swallows its own errors.
			await recordDayPassOrder(db, {
				email,
				orderId: order.id,
				amount: order.netAmount,
				currency: order.currency
			});

			// A buyer with an account gets the pass now. A first-time buyer has
			// none yet: the magic-link plugin creates the user when the link is
			// clicked, not when it is sent, so the order is parked and the
			// user-create hook in $lib/auth grants it on activation. This used to
			// look the email up, find nobody and stop, and first-time buyers paid
			// for a pass they never received. Parked before the link goes out, so
			// even an instant click finds the row.
			if (existing) {
				await grantDayPass(db, platform?.env?.RESEND_API_KEY, existing, order.id, passOps);
			} else {
				// Thrown on purpose if it fails (e.g. migration 0005 not applied):
				// Polar retries a 500, and a dropped row is a paid pass lost.
				await parkDayPass(db, email, order.id, passOps);
				// The paying tab may have created the account (api/auth/day-pass/
				// activate) between the lookup above and the park; its claim
				// found nothing yet, so claim on its behalf.
				const created = await db
					.prepare('SELECT id, email FROM user WHERE lower(email) = lower(?) LIMIT 1')
					.bind(email)
					.first<{ id: string; email: string }>();
				if (created) await claimPendingDayPass(db, platform?.env?.RESEND_API_KEY, created);
				const posthog = getPostHogClient();
				posthog.capture({
					distinctId: email,
					event: 'day_pass_pending',
					properties: { polar_order_id: order.id, ops: passOps }
				});
				await posthog.flush();
			}

			await sendDayPassLink(
				db,
				platform?.env?.RESEND_API_KEY,
				email,
				order.metadata?.return_path,
				'webhook'
			).catch((e: unknown) => console.error('[daypass] magic link send failed:', e));
			break;
		}

		default:
			// Unhandled event types — return 200 so Polar doesn't retry.
			break;
	}

	return new Response(null, { status: 200 });
};
