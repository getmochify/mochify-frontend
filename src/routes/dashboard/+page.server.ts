import { saveAiOptin } from '$lib/server/aiOptin';
import { fail, redirect } from '@sveltejs/kit';
import { syncContactFromProfile } from '$lib/server/resendContacts';
import { isUseCase } from '$lib/useCases';
import { env } from '$env/dynamic/private';
import { Kysely } from 'kysely';
import { D1Dialect } from 'kysely-d1';
import { mirrorMarketingConsent, removeContact } from '$lib/server/resendContacts';
import { fetchUsage, type UsageSummary } from '$lib/server/usage';
// Shared with /api/drive/connect, which needs the same gate before it sends
// anyone to Google.
import { assertStoragePlan } from '$lib/server/storagePlan';
import { createPolarClient } from '$lib/server/discounts';
import { cancelSubscriptions } from '$lib/server/cancelSubscriptions';
import { cancelPendingMarketing } from '$lib/server/pendingEmails';
import { purgeSessions } from '$lib/server/sessionCache';
import { countryFromRequest } from '$lib/server/currency';
import { localisedPlanPrices } from '$lib/server/prices';
import type { PageServerLoad } from './$types';

const WORKER_URL = env.CF_WORKER_URL || 'https://id.mochify.app';

// All key CRUD (status read + generate/regenerate) goes to the tokens worker, not
// core (Frankfurt). We already hold locals.user.id here and vouch for it with
// X-Worker-Token — the same trust model the extension/CLI key flows use — so there
// is no need to round-trip a Bearer session out to Frankfurt. Core only ever
// proxied these to the same worker anyway. Prefer the in-network TOKENS service
// binding (RPC, no public hop) and fall back to a public fetch until it's bound.
function callWorker(platform: App.Platform | undefined, path: string, init: RequestInit = {}) {
	const headers = {
		...(init.headers as Record<string, string> | undefined),
		'X-Worker-Token': env.CF_WORKER_TOKEN ?? ''
	};
	const req = new Request(`${WORKER_URL}${path}`, { ...init, headers });
	return platform?.env?.TOKENS ? platform.env.TOKENS.fetch(req) : fetch(req);
}

// Generate "mchy_" + hex(24 random bytes) = 53-char opaque key, matching core's
// historical format and the public docs. The stored hash is SHA-256 over the full
// string (prefix included) — exactly what the squish hot path hashes to validate.
// Only the hash reaches the worker; the plaintext is returned to the caller once.
async function issueKey(
	platform: App.Platform | undefined,
	userId: string
): Promise<string | null> {
	const rawBytes = crypto.getRandomValues(new Uint8Array(24));
	const key =
		'mchy_' +
		Array.from(rawBytes)
			.map((b) => b.toString(16).padStart(2, '0'))
			.join('');
	const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
	const keyHash = Array.from(new Uint8Array(hashBuf))
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
	const res = await callWorker(platform, `/apikey/${keyHash}`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json' },
		// The dashboard's own key: CLI and extension sign-ins hold their own.
		body: JSON.stringify({ userId, client: 'dashboard' })
	});
	return res.ok ? key : null;
}

// Clients that sign in with a key of their own, shown on the dashboard so
// they can be signed out. The dashboard's key is the API key card itself.
const SIGNED_IN_APPS = ['cli', 'extension'];

// Shape the worker returns for a bucket connection. The secret is never part
// of this — only a masked hint of the access key id.
export interface BucketConnection {
	connected: boolean;
	label?: string;
	provider?: 's3' | 'r2' | 'compatible';
	endpoint?: string | null;
	bucket?: string;
	region?: string;
	prefix?: string;
	forcePathStyle?: boolean;
	accessKeyIdMasked?: string;
	status?: 'unverified' | 'ok' | 'error';
	statusDetail?: string | null;
	lastVerifiedAt?: string | null;
}

// Shape the worker returns for a Google Drive connection. No tokens and no
// folder id: the browser has no use for either, and a credential that never
// reaches a DOM cannot leak from one.
export interface DriveConnection {
	connected: boolean;
	email?: string | null;
	folderName?: string;
	status?: 'unverified' | 'ok' | 'error';
	statusDetail?: string | null;
	lastVerifiedAt?: string | null;
}

// The worker answers some failures with plain text — 'Unauthorized' on a token
// mismatch, 'Not found' on an unrouted path, and a bare message when a handler
// throws. Calling res.json() on those raises a SyntaxError, which the callers'
// catch blocks then report as "could not reach the storage service", hiding a
// service that was reached and had something useful to say. Read text first.
async function workerJson(
	res: Response
): Promise<{ data: Record<string, unknown>; raw: string | null }> {
	const raw = await res.text();
	try {
		return { data: JSON.parse(raw) as Record<string, unknown>, raw: null };
	} catch {
		return { data: {}, raw: raw.slice(0, 120) };
	}
}

// Keep the HTTP status in the message. It is the difference between "the route
// is not deployed" (404), "the tokens are mismatched" (401), and "the handler
// blew up" (500) — three very different fixes that otherwise look identical.
function workerError(res: Response, data: Record<string, unknown>, raw: string | null): string {
	if (typeof data.error === 'string') return data.error;
	return `Storage service error (HTTP ${res.status})${raw ? `: ${raw}` : ''}`;
}

async function loadBucket(
	platform: App.Platform | undefined,
	userId: string
): Promise<BucketConnection> {
	try {
		const res = await callWorker(platform, `/user/${userId}/bucket`);
		const { data, raw } = await workerJson(res);
		if (res.ok) return data as unknown as BucketConnection;
		// Degrade to "not connected" so the dashboard still renders, but say
		// why in the logs — a silent 404 here means the routes are not deployed.
		console.error('[dashboard] bucket status load rejected:', res.status, raw ?? data);
	} catch (e) {
		console.error('[dashboard] bucket status load failed:', e);
	}
	return { connected: false };
}

async function loadDrive(
	platform: App.Platform | undefined,
	userId: string
): Promise<DriveConnection> {
	try {
		const res = await callWorker(platform, `/user/${userId}/drive`);
		const { data, raw } = await workerJson(res);
		if (res.ok) return data as unknown as DriveConnection;
		console.error('[dashboard] drive status load rejected:', res.status, raw ?? data);
	} catch (e) {
		console.error('[dashboard] drive status load failed:', e);
	}
	return { connected: false };
}

// API-key status: the worker returns the same { has_key, created_at } core proxied,
// so the card renders from server data with no client round-trip. The bucket
// connection and usage summary are fetched alongside it — three independent
// worker calls (all against the same TOKENS binding), so they run concurrently
// rather than stacking their latency. Usage previously round-tripped from the
// client after hydration (GET /api/usage in onMount), which meant a visible
// loading flash on every dashboard visit; fetchUsage() never throws (it
// degrades to free-tier defaults on failure, same as /api/usage always has),
// so folding it into this Promise.all can't turn a key/bucket success into a
// 500.
export const load: PageServerLoad = async ({ locals, request, platform }) => {
	if (!locals.user)
		return {
			hasKey: false,
			keyCreatedAt: null,
			bucket: { connected: false },
			drive: { connected: false },
			usage: null as UsageSummary | null,
			pricing: null as Awaited<ReturnType<typeof localisedPlanPrices>>
		};

	const userId = locals.user.id;
	const [keyResult, bucket, drive, usage, pricing] = await Promise.all([
		(async () => {
			try {
				const res = await callWorker(platform, `/user/${userId}/apikey?client=dashboard`);
				if (res.ok) {
					const body = (await res.json()) as {
						has_key?: boolean;
						created_at?: string | null;
						keys?: { client: string; created_at: string }[];
					};
					return {
						hasKey: body.has_key ?? false,
						keyCreatedAt: body.created_at ?? null,
						// The CLI and the extension sign in with keys of their own,
						// listed so a lost laptop can still be signed out.
						signedInApps: (body.keys ?? []).filter((k) => SIGNED_IN_APPS.includes(k.client))
					};
				}
			} catch (e) {
				console.error('[dashboard] apikey status load failed:', e);
			}
			return { hasKey: false, keyCreatedAt: null, signedInApps: [] };
		})(),
		loadBucket(platform, userId),
		loadDrive(platform, userId),
		fetchUsage({ locals, request, platform }),
		// Same localised prices the pricing page shows, so the upgrade CTA below
		// the usage card doesn't quote USD to a buyer Polar will charge in GBP.
		// Cached in KV and in the isolate, and a USD visitor never calls Polar
		// at all, so this rides along in the Promise.all for free.
		localisedPlanPrices(
			createPolarClient(),
			platform?.env?.USAGE_KV,
			countryFromRequest(request, platform)
		)
	]);

	return { ...keyResult, bucket, drive, usage, pricing };
};

export const actions = {
	// Issue a new API key. Refuses if one already exists (mirrors core's old 409)
	// so the caller regenerates instead — a bare re-PUT would orphan the previous
	// key's KV entry, leaving it valid until its cache TTL expires.
	generateKey: async ({ locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });

		const statusRes = await callWorker(platform, `/user/${locals.user.id}/apikey?client=dashboard`);
		if (statusRes.ok) {
			const s = (await statusRes.json()) as { has_key?: boolean; created_at?: string | null };
			if (s.has_key) {
				return fail(409, { error: 'A key already exists. Regenerate to replace it.' });
			}
		}

		const key = await issueKey(platform, locals.user.id);
		if (!key) return fail(502, { error: 'Could not generate a key. Try again.' });
		return { apiKey: key, createdAt: new Date().toISOString() };
	},

	// Replaces the dashboard's key only. The worker evicts the old one from its
	// KV cache as part of the PUT; the CLI's and the extension's keys keep
	// working (they used to be revoked here too).
	regenerateKey: async ({ locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });

		const key = await issueKey(platform, locals.user.id);
		if (!key) return fail(502, { error: 'Could not regenerate the key. Try again.' });
		return { apiKey: key, createdAt: new Date().toISOString() };
	},

	// Sign one app (the CLI or the extension) out by revoking its key.
	signOutApp: async ({ request, locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });
		const client = String((await request.formData()).get('client') ?? '');
		if (!SIGNED_IN_APPS.includes(client)) return fail(400, { error: 'Unknown app' });
		const res = await callWorker(platform, `/user/${locals.user.id}/apikey?client=${client}`, {
			method: 'DELETE'
		}).catch(() => null);
		if (!res?.ok) return fail(502, { error: 'Could not sign it out. Try again.' });
		return { signedOut: client };
	},

	// Third-party AI consent toggle, default off. See saveAiOptin for what it governs.
	setAiOptin: async ({ request, locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });

		const db = platform?.env?.DB;
		if (!db) return fail(500, { error: 'Database unavailable' });

		const form = await request.formData();
		const optin = form.get('optin') === '1' ? 1 : 0;

		try {
			await saveAiOptin(db, locals.user.id, optin === 1);
		} catch (e) {
			console.error('[dashboard] setAiOptin failed:', e);
			return fail(500, { error: 'Could not save your preference' });
		}

		return { success: true, optin };
	},

	// "What will you mainly use Mochify for?", asked on the dashboard for everyone
	// who never saw the register form's select: Google and magic-link signups, and
	// every account that existed before the question did.
	//
	// Same upsert reasoning as the two actions around it. A free user may have no
	// profile row, and an existing row must have only this one column touched, so a
	// paid user's plan and limits are never disturbed.
	setUseCase: async ({ request, locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });

		const db = platform?.env?.DB;
		if (!db) return fail(500, { error: 'Database unavailable' });

		const form = await request.formData();
		const value = form.get('useCase');
		// The column carries no CHECK constraint on purpose (see the migration), so
		// this is the boundary that keeps junk out of it.
		if (!isUseCase(value)) return fail(400, { error: 'Unknown option' });

		const now = Date.now();
		try {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const kysely = new Kysely<any>({ dialect: new D1Dialect({ database: db }) });
			await kysely
				.insertInto('profile')
				.values({
					user_id: locals.user.id,
					plan: 'free',
					polar_subscription_id: null,
					polar_customer_id: null,
					quota_period_end: null,
					ops_limit: 25,
					use_case: value,
					created_at: now,
					updated_at: now
				})
				.onConflict((oc) =>
					oc.column('user_id').doUpdateSet({ use_case: value, updated_at: now })
				)
				.execute();
		} catch (e) {
			console.error('[dashboard] setUseCase failed:', e);
			return fail(500, { error: 'Could not save your answer' });
		}

		// D1 is the record, Resend the mirror, and the write above owns the truth:
		// this runs after it and never fails the action, so a Resend outage costs a
		// stale property rather than the answer itself.
		await syncContactFromProfile(db, platform?.env?.RESEND_API_KEY, locals.user.id);

		return { success: true, useCase: value };
	},

	// Marketing email preference. Note the inverted polarity against setAiOptin:
	// the AI consent is opt-IN (default off, because sending images to a third
	// party needs affirmative consent), while this is opt-OUT (default on, under
	// PECR reg 22 soft opt-in, which grants a right to refuse rather than
	// requiring consent up front). Same upsert reasoning as above: free users may
	// have no profile row, and an existing row must only have the one column
	// touched so a paid user's plan and limits are never disturbed.
	setMarketingOptOut: async ({ request, locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });

		const db = platform?.env?.DB;
		if (!db) return fail(500, { error: 'Database unavailable' });

		const form = await request.formData();
		const optOut = form.get('opt_out') === '1' ? 1 : 0;
		const now = Date.now();

		try {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const kysely = new Kysely<any>({ dialect: new D1Dialect({ database: db }) });
			await kysely
				.insertInto('profile')
				.values({
					user_id: locals.user.id,
					plan: 'free',
					polar_subscription_id: null,
					polar_customer_id: null,
					quota_period_end: null,
					ops_limit: 25,
					marketing_opt_out: optOut,
					created_at: now,
					updated_at: now
				})
				.onConflict((oc) =>
					oc.column('user_id').doUpdateSet({
						marketing_opt_out: optOut,
						updated_at: now
					})
				)
				.execute();
		} catch (e) {
			console.error('[dashboard] setMarketingOptOut failed:', e);
			return fail(500, { error: 'Could not save your preference' });
		}

		// Call back anything already scheduled before the toggle was flipped: the
		// flag above only gates what we send from now on.
		if (optOut === 1)
			await cancelPendingMarketing(db, platform?.env?.RESEND_API_KEY, locals.user.id);

		// Mirror onto the Resend contact so a broadcast honours the toggle that
		// was just flipped here. Deliberately after the D1 write and not part of
		// its try: D1 is the source of truth and already gates our own sending,
		// so a Resend failure logs and leaves the mirror to the next change.
		await mirrorMarketingConsent(db, platform?.env?.RESEND_API_KEY, locals.user.id, optOut === 1);

		return { success: true, optOut };
	},

	// Save (create or update) the bucket connection. The plaintext secret passes
	// through this worker in memory on its way to the tokens worker, which owns
	// the encryption key — it is never written to D1 from here and never logged.
	// A blank secret on an update means "keep the existing one", so editing a
	// prefix does not force the user to re-enter their key.
	saveBucket: async ({ request, locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });
		if (!(await assertStoragePlan(platform, locals.user.id))) {
			return fail(403, { error: 'Bucket connections are available on Seller and Pro.' });
		}

		const form = await request.formData();
		const payload = {
			label: String(form.get('label') ?? ''),
			provider: String(form.get('provider') ?? ''),
			endpoint: String(form.get('endpoint') ?? ''),
			region: String(form.get('region') ?? ''),
			bucket: String(form.get('bucket') ?? ''),
			prefix: String(form.get('prefix') ?? ''),
			forcePathStyle: form.get('forcePathStyle') === 'on',
			accessKeyId: String(form.get('accessKeyId') ?? ''),
			secretAccessKey: String(form.get('secretAccessKey') ?? '')
		};

		try {
			const res = await callWorker(platform, `/user/${locals.user.id}/bucket`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const { data, raw } = await workerJson(res);
			if (!res.ok) {
				console.error('[dashboard] saveBucket rejected:', res.status, raw ?? data);
				return fail(res.status === 400 ? 400 : 502, { error: workerError(res, data, raw) });
			}
			return { bucket: data as unknown as BucketConnection };
		} catch (e) {
			console.error('[dashboard] saveBucket failed:', e);
			return fail(502, { error: 'Could not reach the storage service. Try again.' });
		}
	},

	// Re-run the probes against the stored credentials.
	verifyBucket: async ({ locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });
		if (!(await assertStoragePlan(platform, locals.user.id))) {
			return fail(403, { error: 'Bucket connections are available on Seller and Pro.' });
		}

		try {
			const res = await callWorker(platform, `/user/${locals.user.id}/bucket/verify`, {
				method: 'POST'
			});
			const { data, raw } = await workerJson(res);
			if (!res.ok) {
				console.error('[dashboard] verifyBucket rejected:', res.status, raw ?? data);
				return fail(502, { error: workerError(res, data, raw) });
			}
			return { bucket: data as unknown as BucketConnection };
		} catch (e) {
			console.error('[dashboard] verifyBucket failed:', e);
			return fail(502, { error: 'Could not reach the storage service. Try again.' });
		}
	},

	// Disconnect. No plan check: a downgraded user must always be able to
	// remove credentials we hold for them.
	disconnectBucket: async ({ locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });
		try {
			await callWorker(platform, `/user/${locals.user.id}/bucket`, { method: 'DELETE' });
		} catch (e) {
			console.error('[dashboard] disconnectBucket failed:', e);
			return fail(502, { error: 'Could not disconnect. Try again.' });
		}
		return { bucket: { connected: false } as BucketConnection };
	},

	// Re-run the probes against the stored grant. Unlike the bucket's Test, this
	// also silently refreshes the access token, so it doubles as a check that the
	// user has not revoked Mochify in their Google account settings.
	verifyDrive: async ({ locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });
		if (!(await assertStoragePlan(platform, locals.user.id))) {
			return fail(403, { error: 'Google Drive is available on Seller and Pro.' });
		}

		try {
			const res = await callWorker(platform, `/user/${locals.user.id}/drive/verify`, {
				method: 'POST'
			});
			const { data, raw } = await workerJson(res);
			if (!res.ok) {
				console.error('[dashboard] verifyDrive rejected:', res.status, raw ?? data);
				return fail(502, {
					error: (data as { error?: string }).error ?? 'Could not test the connection.'
				});
			}
			return { drive: data as unknown as DriveConnection };
		} catch (e) {
			console.error('[dashboard] verifyDrive failed:', e);
			return fail(502, { error: 'Could not test the connection. Try again.' });
		}
	},

	// Ungated on purpose, exactly like disconnectBucket: someone who downgrades
	// must always be able to revoke our access to their Drive. The worker revokes
	// the grant at Google before dropping the row.
	disconnectDrive: async ({ locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });
		try {
			await callWorker(platform, `/user/${locals.user.id}/drive`, { method: 'DELETE' });
		} catch (e) {
			console.error('[dashboard] disconnectDrive failed:', e);
			return fail(502, { error: 'Could not disconnect. Try again.' });
		}
		return { drive: { connected: false } as DriveConnection };
	},

	// Soft delete with a 14-day grace period. The user row (and its email) is
	// kept so re-registering with the same address can't reset usage limits;
	// logging in again within the window cancels the deletion (see the session
	// databaseHook in $lib/auth.ts). The daily cron in mochify-worker purges
	// rows once deleted_at is older than 14 days.
	deleteAccount: async ({ locals, platform }) => {
		if (!locals.user) return fail(401, { error: 'Not authenticated' });

		const db = platform?.env?.DB;
		if (!db) return fail(500, { error: 'Database unavailable' });

		// Billing stops at the moment of the delete click, not at purge time.
		// If it cannot be stopped for someone who has subscribed, nothing is
		// deleted: they would be left paying with no account to cancel from.
		const billing = await db
			.prepare(
				'SELECT polar_customer_id, polar_subscription_id FROM profile WHERE user_id = ? LIMIT 1'
			)
			.bind(locals.user.id)
			.first<{ polar_customer_id: string | null; polar_subscription_id: string | null }>();
		try {
			await cancelSubscriptions(
				createPolarClient(),
				locals.user.id,
				billing?.polar_customer_id ?? null
			);
		} catch (e) {
			console.error('[dashboard] cancelling subscriptions on delete failed:', e);
			if (billing?.polar_subscription_id)
				return fail(502, {
					error:
						"We couldn't cancel your subscription, so your account has not been deleted. Please try again in a few minutes, or email hello@mochify.app."
				});
		}

		// Storage credentials die now, not in 14 days. The rest of the account
		// is recoverable by signing back in; live keys to someone else's bucket
		// are not something to hold on to for a deactivated account. The purge
		// cron re-runs these deletes in case the calls below fail.
		//
		// The Drive delete matters more than the bucket one, not less: deleting
		// our copy of an access key makes it unusable to us, but an OAuth grant
		// keeps existing in the user's Google account until it is revoked. That
		// DELETE revokes before it drops the row.
		await Promise.all([
			callWorker(platform, `/user/${locals.user.id}/bucket`, { method: 'DELETE' }).catch((e) =>
				console.error('[dashboard] bucket credential wipe on delete failed:', e)
			),
			callWorker(platform, `/user/${locals.user.id}/drive`, { method: 'DELETE' }).catch((e) =>
				console.error('[dashboard] drive credential wipe on delete failed:', e)
			),
			// Every API key, on every client. Deleting the sessions below signs
			// the browser out; the CLI and the extension hold keys instead, and
			// those kept working for the 14 days until the purge. Signing back
			// in restores the account, not the keys: each client signs in again.
			callWorker(platform, `/user/${locals.user.id}/apikey`, { method: 'DELETE' }).catch((e) =>
				console.error('[dashboard] API key revoke on delete failed:', e)
			)
		]);

		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const kysely = new Kysely<any>({ dialect: new D1Dialect({ database: db }) });
		await kysely
			.updateTable('user')
			.set({ deleted_at: Date.now() })
			.where('id', '=', locals.user.id)
			.execute();
		// The hard delete revoked sessions via cascade; the soft delete must do
		// it explicitly so the user is signed out everywhere.
		const sessions = await kysely
			.deleteFrom('session')
			.where('userId', '=', locals.user.id)
			.returning('token')
			.execute();

		// Reminders already scheduled with Resend go out on their own clock, so
		// they are called back here. Before the contact is removed, because that
		// triggers a contact.deleted webhook which would try the same cancels.
		await cancelPendingMarketing(db, platform?.env?.RESEND_API_KEY, locals.user.id);

		// Drop them from the Resend contact list now, not at purge time. The
		// account survives 14 days so usage limits can't be reset by re-signup,
		// but that is no reason to leave the address sitting in a third party's
		// marketing list after someone asked to be deleted. Signing back in
		// during the grace window re-adds it (see the session hook in auth.ts).
		await removeContact(platform?.env?.RESEND_API_KEY, locals.user.email);

		// And their KV copies, on every device.
		const kv = platform?.env?.USAGE_KV;
		if (kv)
			await purgeSessions(
				kv,
				sessions.map((r) => r.token as string)
			);

		throw redirect(303, '/?deleted=true');
	}
};
