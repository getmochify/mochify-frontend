import { env } from '$env/dynamic/private';
import { PUBLIC_APP_URL } from '$env/static/public';
import { createPolarClient, mintSingleUseDiscount } from '$lib/server/discounts';
import { getPriceTable } from '$lib/server/prices';
import { getPostHogClient } from '$lib/server/posthog';
import { cancelScheduledEmail } from '$lib/server/emails/scheduled';
import { formatMoney, scheduleDayPassUpsellEmail } from '$lib/server/emails/dayPassUpsell';

/**
 * Day Pass to Seller upsell.
 *
 * One email per buyer, ever, landing when their first pass runs out (24 hours
 * after it was granted), offering what they paid for the pass off their first
 * month of Seller. Of the 20 buyers in the 90 days to 2026-11-28, none went on
 * to subscribe, and 4 bought more than one pass.
 *
 * Two entry points, because a first-time buyer has no account when the order
 * webhook runs:
 * - `recordDayPassOrder` (order webhook) stores what the pass cost, keyed by
 *   email. First purchase only.
 * - `scheduleDayPassUpsell` (grantDayPass, so both the existing-account path
 *   and the parked-pass claim) mints the code and schedules the email.
 * Subscribing before it lands cancels it (`settleDayPassUpsell`).
 */

/** Delay from grant to send: the pass's own length, so it lands as it expires. */
const SEND_DELAY_MS = 24 * 60 * 60 * 1000;
/** How long the code works after the email arrives. */
const VALID_DAYS = 7;
// The pass price as a share of Seller's first month, clamped. A Day Pass+ costs
// about as much as a month of Seller, and 100% off would be a free month.
const MIN_BASIS_POINTS = 1000;
const MAX_BASIS_POINTS = 5000;

/**
 * Remember the first pass a buyer paid for. INSERT OR IGNORE on the email key
 * is what makes the upsell once per person: a later pass changes nothing.
 * Never throws; a lost row costs one email, never the pass.
 */
export async function recordDayPassOrder(
	db: D1Database,
	order: { email: string; orderId: string; amount: number; currency: string }
): Promise<void> {
	try {
		await db
			.prepare(
				'INSERT OR IGNORE INTO day_pass_upsell (email, order_id, amount, currency, created_at) VALUES (?, ?, ?, ?, ?)'
			)
			.bind(
				order.email.toLowerCase(),
				order.orderId,
				order.amount,
				order.currency.toLowerCase(),
				Date.now()
			)
			.run();
	} catch (e) {
		console.error('[day-pass-upsell] record failed:', e);
	}
}

async function skip(db: D1Database, email: string, userId: string, reason: string): Promise<void> {
	await db
		.prepare('UPDATE day_pass_upsell SET skip_reason = ? WHERE email = ?')
		.bind(reason, email)
		.run();
	const posthog = getPostHogClient();
	posthog.capture({
		distinctId: userId,
		event: 'day_pass_upsell_skipped',
		properties: { reason }
	});
	await posthog.flush();
}

/**
 * Mint the code and schedule the email for a buyer whose pass was just granted.
 * Called from grantDayPass, after the profile write. Never throws: this runs
 * inside a Day Pass activation, sometimes inside account creation.
 */
export async function scheduleDayPassUpsell(
	db: D1Database,
	resendKey: string | undefined,
	user: { id: string; email: string }
): Promise<void> {
	try {
		const email = user.email.toLowerCase();
		const now = Date.now();
		// The claim. Only a row that has never been claimed moves on, so a
		// repeat grant (a Polar redelivery, a second pass) does nothing.
		const claim = await db
			.prepare(
				'UPDATE day_pass_upsell SET user_id = ?, claimed_at = ? WHERE email = ? AND claimed_at IS NULL'
			)
			.bind(user.id, now, email)
			.run();
		if ((claim.meta?.changes ?? 0) === 0) return;

		const row = await db
			.prepare('SELECT amount, currency FROM day_pass_upsell WHERE email = ?')
			.bind(email)
			.first<{ amount: number; currency: string }>();
		if (!row) return;

		const profile = await db
			.prepare(
				'SELECT marketing_opt_out, polar_subscription_id, polar_customer_id FROM profile WHERE user_id = ? LIMIT 1'
			)
			.bind(user.id)
			.first<{
				marketing_opt_out: number | null;
				polar_subscription_id: string | null;
				polar_customer_id: string | null;
			}>();
		if (profile?.marketing_opt_out) return skip(db, email, user.id, 'opted_out');
		// Only the subscription webhooks write polar_customer_id, and a cancel
		// keeps it, so it marks anyone who has ever subscribed.
		if (profile?.polar_subscription_id || profile?.polar_customer_id) {
			return skip(db, email, user.id, 'ever_subscribed');
		}

		const sellerId = env.POLAR_PRODUCT_ID_SELLER_MONTHLY;
		const sellerPrice = sellerId
			? (await getPriceTable(createPolarClient()))?.[sellerId]?.[row.currency]
			: undefined;
		// No FX: the discount is sized against Seller in the currency the pass
		// was paid in, or not at all.
		if (!sellerPrice || row.amount <= 0) return skip(db, email, user.id, 'no_price');

		const raw = Math.round((row.amount / sellerPrice) * 10000);
		const basisPoints = Math.min(MAX_BASIS_POINTS, Math.max(MIN_BASIS_POINTS, raw));
		const sendAt = new Date(now + SEND_DELAY_MS);

		const discount = await mintSingleUseDiscount({
			name: `Day Pass upsell (${user.id})`,
			prefix: 'DAYPASS',
			basisPoints,
			products: [sellerId],
			expiresAt: new Date(sendAt.getTime() + VALID_DAYS * 24 * 60 * 60 * 1000),
			metadata: { user_id: user.id, campaign: 'day_pass_upsell' }
		});
		// Left claimed with no code: retrying risks a second live code, and the
		// console.error in the mint is the alert.
		if (!discount) return skip(db, email, user.id, 'mint_failed');

		const discounted = sellerPrice - Math.round((sellerPrice * basisPoints) / 10000);
		const emailId = await scheduleDayPassUpsellEmail(
			resendKey,
			user.email,
			user.id,
			PUBLIC_APP_URL,
			{
				code: discount.code,
				paid: formatMoney(row.amount, row.currency),
				full: formatMoney(sellerPrice, row.currency),
				discounted: formatMoney(discounted, row.currency),
				capped: raw > MAX_BASIS_POINTS,
				validDays: VALID_DAYS
			},
			sendAt
		);

		await db
			.prepare(
				'UPDATE day_pass_upsell SET basis_points = ?, discount_id = ?, discount_code = ?, email_id = ?, send_at = ? WHERE email = ?'
			)
			.bind(basisPoints, discount.id, discount.code, emailId, sendAt.getTime(), email)
			.run();

		const posthog = getPostHogClient();
		posthog.capture({
			distinctId: user.id,
			event: 'day_pass_upsell_scheduled',
			properties: {
				basis_points: basisPoints,
				currency: row.currency,
				discount_code: discount.code,
				scheduled: emailId !== null
			}
		});
		await posthog.flush();
	} catch (e) {
		console.error('[day-pass-upsell] schedule failed:', e);
	}
}

/**
 * The minted code's discount id, for /api/checkout. Scoped to the user's own
 * row, and null once the code is spent or past its expiry (`send_at` plus
 * VALID_DAYS, the date Polar was given), so an old email link opens an ordinary
 * checkout instead of one Polar refuses to create.
 */
export async function discountIdForUpsellCode(
	db: D1Database,
	userId: string,
	code: string
): Promise<string | null> {
	const row = await db
		.prepare(
			`SELECT discount_id FROM day_pass_upsell
			 WHERE user_id = ? AND discount_code = ? AND converted_at IS NULL AND send_at > ? LIMIT 1`
		)
		.bind(userId, code, Date.now() - VALID_DAYS * 24 * 60 * 60 * 1000)
		.first<{ discount_id: string | null }>();
	return row?.discount_id ?? null;
}

/**
 * Whether this buyer has an upsell offer that is still on its way or still
 * redeemable. The abandoned cart flow stays quiet meanwhile, so nobody holds
 * two different discount codes for the same plan.
 */
export async function hasLiveUpsell(db: D1Database, userId: string): Promise<boolean> {
	const row = await db
		.prepare(
			`SELECT 1 AS live FROM day_pass_upsell
			 WHERE user_id = ? AND discount_id IS NOT NULL AND converted_at IS NULL AND send_at > ? LIMIT 1`
		)
		.bind(userId, Date.now() - VALID_DAYS * 24 * 60 * 60 * 1000)
		.first<{ live: number }>();
	return row !== null;
}

/**
 * On a subscription going active: cancel the email if it has not landed yet,
 * and record the conversion. Runs on created/active/updated like
 * settleConversion, so the cancel gets more than one attempt; `converted_at IS
 * NULL` keeps the event to one per buyer.
 */
export async function settleDayPassUpsell(
	db: D1Database,
	resendKey: string | undefined,
	userId: string,
	discountId: string | null
): Promise<void> {
	try {
		const row = await db
			.prepare(
				'SELECT email, email_id, send_at, discount_id FROM day_pass_upsell WHERE user_id = ? AND converted_at IS NULL LIMIT 1'
			)
			.bind(userId)
			.first<{
				email: string;
				email_id: string | null;
				send_at: number | null;
				discount_id: string | null;
			}>();
		if (!row) return;

		if (row.email_id && row.send_at && row.send_at > Date.now()) {
			if (await cancelScheduledEmail(resendKey, row.email_id)) {
				await db
					.prepare('UPDATE day_pass_upsell SET email_id = NULL WHERE email = ?')
					.bind(row.email)
					.run();
			}
		}

		const res = await db
			.prepare(
				'UPDATE day_pass_upsell SET converted_at = ? WHERE email = ? AND converted_at IS NULL'
			)
			.bind(Date.now(), row.email)
			.run();
		if ((res.meta?.changes ?? 0) === 0) return;

		const posthog = getPostHogClient();
		posthog.capture({
			distinctId: userId,
			event: 'day_pass_upsell_converted',
			properties: {
				redeemed: discountId !== null && discountId === row.discount_id,
				before_email: row.send_at !== null && row.send_at > Date.now()
			}
		});
		await posthog.flush();
	} catch (e) {
		console.error('[day-pass-upsell] settle failed:', e);
	}
}
