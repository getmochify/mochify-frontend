/**
 * One free allowance per browser.
 *
 * A handful of people (Dec 2026, about six a month) made several Gmail accounts
 * on one browser to collect a fresh 25 free images on each, and none of them
 * ever opened a checkout. The first account on a browser keeps its free 25;
 * an account made later on that same browser starts with no free allowance of
 * its own, so the limit card offers a Day Pass instead of another account.
 *
 * The device is a random first-party cookie (DEVICE_COOKIE, set in
 * hooks.server.ts), never an IP: mobile carriers put whole regions behind one
 * address, so an IP rule would refuse genuine signups. Clearing cookies gets
 * round it, which is fine; this only has to make the extra Gmail pointless.
 *
 * Only `ops_limit` on a free profile is touched. Buying anything rewrites it
 * (webhook, Day Pass grant), so a limited account can always pay its way out.
 */

export const DEVICE_COOKIE = 'mochi_did';

const DEVICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The device id from a Cookie header, or null when absent or not one of ours. */
export function deviceIdFromCookies(cookieHeader: string | null | undefined): string | null {
	if (!cookieHeader) return null;
	const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${DEVICE_COOKIE}=([^;]+)`));
	const value = match?.[1];
	return value && DEVICE_ID.test(value) ? value : null;
}

/** Links an account to a device. Idempotent; called on every sign-in. */
export async function recordDevice(
	db: D1Database,
	deviceId: string,
	userId: string
): Promise<void> {
	await db
		.prepare(
			`INSERT OR IGNORE INTO device_account (device_id, user_id, created_at) VALUES (?, ?, ?)`
		)
		.bind(deviceId, userId, Date.now())
		.run();
}

/**
 * For a brand-new account: link it to the device and, when another account
 * already uses that device, give it no free allowance. Returns whether it was
 * limited.
 *
 * Must run before anything in the signup hook writes a paid plan (the Day Pass
 * claim): the update only ever applies to a profile still on 'free'.
 */
export async function limitExtraDeviceAccount(
	db: D1Database,
	deviceId: string,
	userId: string
): Promise<boolean> {
	const now = Date.now();
	const [, others] = await db.batch<{ n: number }>([
		db
			.prepare(
				`INSERT OR IGNORE INTO device_account (device_id, user_id, created_at) VALUES (?, ?, ?)`
			)
			.bind(deviceId, userId, now),
		db
			.prepare(`SELECT count(*) AS n FROM device_account WHERE device_id = ? AND user_id != ?`)
			.bind(deviceId, userId)
	]);
	if (!others.results[0]?.n) return false;

	await db
		.prepare(
			`INSERT INTO profile (user_id, plan, ops_limit, created_at, updated_at)
			 VALUES (?, 'free', 0, ?, ?)
			 ON CONFLICT(user_id) DO UPDATE SET ops_limit = 0, updated_at = ?
			 WHERE profile.plan = 'free'`
		)
		.bind(userId, now, now, now)
		.run();
	return true;
}
