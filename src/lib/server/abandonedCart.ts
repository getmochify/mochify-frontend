import { CODE_TTL_DAYS, NEW50_BASIS_POINTS, createPolarClient } from '$lib/server/discounts';
import { hasLiveUpsell } from '$lib/server/dayPassUpsell';
import { formatMoney } from '$lib/server/emails/dayPassUpsell';
import { cancelScheduledEmail } from '$lib/server/emails/scheduled';
import { PLAN_PRODUCT_IDS, getPriceTable } from '$lib/server/prices';
import { USD_PRICES } from '$lib/currency';
import { planExpired } from '$lib/planExpiry';

// Plans we are willing to send a "new customer" offer to.
//
// A running Day Pass (plan 'day') is excluded: they have paid something in the
// last 24 hours, and following that with a discount offer reads badly. A lapsed
// one counts as free, because `profile.plan` stays 'day' forever after a pass
// (see $lib/planExpiry) and they are the warmest non-subscribers we have.
const ELIGIBLE_PLANS = new Set(['free']);

/** Don't email the same person about this more than once a month. */
const SUPPRESSION_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export type Qualification = { ok: true } | { ok: false; reason: string };

/**
 * Decide whether a user counts as a new customer worth emailing.
 *
 * Polar has no new-customer rule of its own, so this is the whole of the
 * enforcement. Every caller must run it before minting.
 */
export async function qualifyForRecovery(db: D1Database, userId: string): Promise<Qualification> {
	const row = await db
		.prepare(
			`SELECT u.deleted_at, p.plan, p.quota_period_end, p.polar_subscription_id,
			        p.polar_customer_id, p.marketing_opt_out
			 FROM user u LEFT JOIN profile p ON p.user_id = u.id
			 WHERE u.id = ? LIMIT 1`
		)
		.bind(userId)
		.first<{
			deleted_at: number | null;
			plan: string | null;
			quota_period_end: number | string | null;
			polar_subscription_id: string | null;
			polar_customer_id: string | null;
			marketing_opt_out: number | null;
		}>();

	// No user row: the account was purged after the checkout was opened. Not to
	// be confused with a missing profile row, which leaves every `p.` column null
	// and means a free user who has never transacted, exactly the target.
	if (!row || row.deleted_at !== null) return { ok: false, reason: 'account_deleted' };
	if (row.marketing_opt_out) return { ok: false, reason: 'opted_out' };
	if (row.polar_subscription_id) return { ok: false, reason: 'has_subscription' };
	// Only the subscription webhooks write polar_customer_id, and a revoke keeps
	// it while resetting plan to 'free', so it marks anyone who ever subscribed.
	// Same test as the Day Pass upsell: this offer is for new customers.
	if (row.polar_customer_id) return { ok: false, reason: 'ever_subscribed' };
	const stored = row.plan ?? 'free';
	const plan = planExpired(stored, row.quota_period_end) ? 'free' : stored;
	if (!ELIGIBLE_PLANS.has(plan)) return { ok: false, reason: `plan_${plan}` };
	if (await hasLiveUpsell(db, userId)) return { ok: false, reason: 'day_pass_offer' };

	const recent = await db
		.prepare('SELECT id FROM abandoned_checkout WHERE user_id = ? AND created_at > ? LIMIT 1')
		.bind(userId, Date.now() - SUPPRESSION_WINDOW_MS)
		.first<{ id: string }>();
	if (recent) return { ok: false, reason: 'recently_emailed' };

	return { ok: true };
}

/**
 * Claim this checkout id, returning false if it was already claimed.
 *
 * This runs BEFORE minting and sending, and that ordering is the point. Polar
 * retries checkout.expired on any non-2xx, and it can redeliver even after a
 * 200. Claiming first means a redelivery loses the race and exits, instead of
 * minting a second live discount code and sending a second email.
 */
export async function claimCheckout(
	db: D1Database,
	row: {
		id: string;
		userId: string;
		email: string;
		productId: string | null;
		plan: string;
		billing: string;
		/** ISO 3166-1 alpha-2, or null when the checkout carried no address. */
		country: string | null;
	}
): Promise<boolean> {
	const res = await db
		.prepare(
			`INSERT OR IGNORE INTO abandoned_checkout
			 (id, user_id, email, product_id, plan, billing, country, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			row.id,
			row.userId,
			row.email,
			row.productId,
			row.plan,
			row.billing,
			row.country,
			Date.now()
		)
		.run();
	return (res.meta?.changes ?? 0) > 0;
}

export async function attachDiscount(
	db: D1Database,
	checkoutId: string,
	discount: { id: string; code: string },
	emails: { firstId: string | null; followupId: string | null }
): Promise<void> {
	await db
		.prepare(
			`UPDATE abandoned_checkout
			 SET discount_id = ?, discount_code = ?, first_email_id = ?, followup_email_id = ?
			 WHERE id = ?`
		)
		.bind(discount.id, discount.code, emails.firstId, emails.followupId, checkoutId)
		.run();
}

/**
 * The first-month and renewal prices to quote, in the currency the buyer saw at
 * checkout. Falls back to USD when Polar's price table is unavailable or has no
 * price in that currency; never converts. The discount is rounded the way Polar
 * rounds it, so the figure in the email is the figure on the checkout.
 */
export async function recoveryPrices(
	kv: KVNamespace | undefined,
	plan: string,
	currency: string | null | undefined
): Promise<{ full: string; discounted: string }> {
	const key = plan === 'pro' ? 'proMonthly' : 'sellerMonthly';
	const local = currency?.toLowerCase() ?? 'usd';
	const amount =
		local === 'usd'
			? undefined
			: (await getPriceTable(createPolarClient(), kv).catch(() => null))?.[
					PLAN_PRODUCT_IDS()[key]
				]?.[local];
	const full = amount ?? USD_PRICES[key];
	const shown = amount === undefined ? 'usd' : local;
	return {
		full: formatMoney(full, shown),
		discounted: formatMoney(full - Math.round((full * NEW50_BASIS_POINTS) / 10000), shown)
	};
}

/**
 * Look up a minted code so /api/checkout can auto-apply it from an email link.
 * Null once the code is spent or expired, so an old link opens an ordinary
 * checkout instead of one Polar refuses to create.
 */
export async function discountIdForCode(
	db: D1Database,
	userId: string,
	code: string
): Promise<string | null> {
	const row = await db
		.prepare(
			`SELECT discount_id FROM abandoned_checkout
			 WHERE user_id = ? AND discount_code = ? AND converted_at IS NULL AND created_at > ? LIMIT 1`
		)
		.bind(userId, code, Date.now() - CODE_TTL_DAYS * 24 * 60 * 60 * 1000)
		.first<{ discount_id: string | null }>();
	return row?.discount_id ?? null;
}

type CartRow = { id: string; followup_email_id: string | null; discount_code: string | null };

/**
 * Mark a recovery converted and cancel the pending follow-up.
 *
 * Called from the shared subscription.created/active/updated case rather than
 * from subscription.active alone. The cancel is a network call, and if it fails
 * the follow-up ships to someone who has just paid. Polar generally delivers
 * more than one of those three events on an upgrade, so sitting on the shared
 * path buys two or three independent attempts for free. Clearing
 * followup_email_id only on success is what lets the next one try again.
 *
 * Returns the recovery when this call is the one that stamped `converted_at`
 * and the buyer used the code we minted, otherwise null. Every later webhook
 * for the same subscription, renewals included, gets null, so the caller can
 * report the conversion exactly once.
 */
export async function settleConversion(
	db: D1Database,
	resendKey: string | undefined,
	userId: string,
	discountId: string | null
): Promise<{ id: string; discount_code: string | null } | null> {
	// Prefer an exact match on the discount actually redeemed. Subscription
	// carries discountId, so an attributed recovery is provable rather than
	// inferred.
	const redeemed = discountId
		? await db
				.prepare(
					'SELECT id, followup_email_id, discount_code FROM abandoned_checkout WHERE discount_id = ? LIMIT 1'
				)
				.bind(discountId)
				.first<CartRow>()
		: null;
	// Otherwise the user's most recent open row: they came back and subscribed
	// without a code, or with one that is not ours (a DAYPASS or support code).
	const row =
		redeemed ??
		(await db
			.prepare(
				`SELECT id, followup_email_id, discount_code FROM abandoned_checkout
				 WHERE user_id = ? AND converted_at IS NULL
				 ORDER BY created_at DESC LIMIT 1`
			)
			.bind(userId)
			.first<CartRow>());

	if (!row) return null;

	if (row.followup_email_id && (await cancelScheduledEmail(resendKey, row.followup_email_id))) {
		await db
			.prepare('UPDATE abandoned_checkout SET followup_email_id = NULL WHERE id = ?')
			.bind(row.id)
			.run();
	}

	const res = await db
		.prepare('UPDATE abandoned_checkout SET converted_at = ? WHERE id = ? AND converted_at IS NULL')
		.bind(Date.now(), row.id)
		.run();
	const justConverted = (res.meta?.changes ?? 0) > 0;
	return justConverted && redeemed ? { id: row.id, discount_code: row.discount_code } : null;
}
