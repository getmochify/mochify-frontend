import { env } from '$env/dynamic/private';
import { Kysely } from 'kysely';
import { D1Dialect } from 'kysely-d1';
import { getPostHogClient } from '$lib/server/posthog';
import { mirrorPlan } from '$lib/server/resendContacts';
import { reseedBucket } from '$lib/server/bucket';
import { scheduleDayPassUpsell } from '$lib/server/dayPassUpsell';

// Uploads each pass grants. Keep in step with DAY_PASS_OPS / DAY_PASS_PLUS_OPS
// in the uploaders (ImageUpload, PromptFormApp) and the copy on /pricing.
export const DAY_PASS_OPS = 100;
export const DAY_PASS_PLUS_OPS = 300;
export const DAY_PASS_MAX_OPS = 1000;
const DAY_PASS_MS = 24 * 60 * 60 * 1000;

/**
 * The uploads a Polar product's pass grants, or null for any other product.
 *
 * Day Pass+ is the same pass with a bigger allowance, not a new tier: it is
 * plan 'day' with ops_limit 300. The worker sizes the bucket from ops_limit
 * (its PLAN_LIMITS.day is only a fallback) and core never looks at the plan,
 * so expiry, batch size, file size and gen-AI all follow the Day Pass as-is.
 */
export function dayPassOpsForProduct(productId: string | null | undefined): number | null {
	if (!productId) return null;
	if (productId === env.POLAR_PRODUCT_ID_DAY_PASS) return DAY_PASS_OPS;
	// `?? ''` like the Growth ids: unset is a product this deployment does not sell.
	if (productId === (env.POLAR_PRODUCT_ID_DAY_PASS_PLUS ?? '')) return DAY_PASS_PLUS_OPS;
	if (productId === (env.POLAR_PRODUCT_ID_DAY_PASS_MAX ?? '')) return DAY_PASS_MAX_OPS;
	return null;
}

/**
 * Put a user on a 24-hour Day Pass, starting now. Used by order.created for a
 * buyer who already has an account, and by the user-create hook for one whose
 * account was only just created by the activation link (`claimPendingDayPass`).
 */
export async function grantDayPass(
	db: D1Database,
	resendKey: string | undefined,
	user: { id: string; email: string },
	orderId: string,
	ops: number = DAY_PASS_OPS
): Promise<void> {
	const kysely = new Kysely<any>({ dialect: new D1Dialect({ database: db }) }); // eslint-disable-line @typescript-eslint/no-explicit-any
	// Epoch-ms numbers, matching every other profile writer (subscription cases,
	// admin upgrade).
	const now = Date.now();
	const quotaPeriodEnd = now + DAY_PASS_MS;

	await kysely
		.insertInto('profile')
		.values({
			user_id: user.id,
			plan: 'day',
			ops_limit: ops,
			quota_period_end: quotaPeriodEnd,
			created_at: now,
			updated_at: now
		})
		.onConflict((oc) =>
			oc.column('user_id').doUpdateSet({
				plan: 'day',
				ops_limit: ops,
				quota_period_end: quotaPeriodEnd,
				updated_at: now
			})
		)
		.execute();

	await reseedBucket(user.id, 'day', ops, quotaPeriodEnd);
	// Declines for an unverified address.
	await mirrorPlan(db, resendKey, user.id);
	// The once-per-buyer Seller offer, timed to land as this pass runs out.
	// Swallows its own errors. It replaced a `day_pass.activated` Resend event
	// that no Automation was ever built on: the offer needs a per-buyer code
	// sized to what they paid, which a dashboard Automation cannot mint.
	await scheduleDayPassUpsell(db, resendKey, user);

	const posthog = getPostHogClient();
	posthog.capture({
		distinctId: user.id,
		event: 'day_pass_activated',
		properties: { polar_order_id: orderId, ops }
	});
	await posthog.flush();
}

/** Hold a paid pass for an email with no account yet (see migration 0005). */
export async function parkDayPass(
	db: D1Database,
	email: string,
	orderId: string,
	ops: number
): Promise<void> {
	// ops_limit is migration 0006: which pass was bought, so a parked Day Pass+
	// is not claimed as a 100-upload pass.
	await db
		.prepare(
			'INSERT INTO pending_day_pass (email, order_id, ops_limit, created_at) VALUES (?, ?, ?, ?) ' +
				'ON CONFLICT(email) DO UPDATE SET order_id = excluded.order_id, ' +
				'ops_limit = excluded.ops_limit, created_at = excluded.created_at'
		)
		.bind(email.toLowerCase(), orderId, ops, Date.now())
		.run();
}

/**
 * Grant a parked pass to a newly created account, if its email has one. The row
 * is removed only after the grant succeeds, so a failure leaves it for a retry
 * by hand rather than losing a paid pass. Errors are logged, never thrown: this
 * runs inside account creation.
 */
export async function claimPendingDayPass(
	db: D1Database,
	resendKey: string | undefined,
	user: { id: string; email: string }
): Promise<void> {
	try {
		const email = user.email.toLowerCase();
		const row = await db
			.prepare('SELECT order_id, ops_limit FROM pending_day_pass WHERE email = ?')
			.bind(email)
			.first<{ order_id: string; ops_limit: number | null }>();
		if (!row) return;
		await grantDayPass(db, resendKey, user, row.order_id, row.ops_limit ?? DAY_PASS_OPS);
		await db.prepare('DELETE FROM pending_day_pass WHERE email = ?').bind(email).run();
	} catch (e) {
		console.error('[daypass] pending grant failed:', e);
	}
}
