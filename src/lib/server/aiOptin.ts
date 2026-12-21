import { Kysely } from 'kysely';
import { D1Dialect } from 'kysely-d1';

/**
 * Store the account's third-party AI consent (profile.ai_thirdparty_optin).
 *
 * This is what lets a photo go to the image model: the tokens worker reads it
 * on every such request, before charging, and mochify-core will not send the
 * photo without its yes. Written from the dashboard switch and from the prompt
 * in /flow, so both mean the same thing.
 *
 * Upserts because free users may not have a profile row yet: a new row seeds
 * free defaults, an existing row only has its consent columns touched so a paid
 * user's plan and limits are never disturbed. Throws when the write fails.
 */
export async function saveAiOptin(db: D1Database, userId: string, optin: boolean): Promise<void> {
	const value = optin ? 1 : 0;
	const now = Date.now();
	const at = new Date(now).toISOString();
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const kysely = new Kysely<any>({ dialect: new D1Dialect({ database: db }) });
	await kysely
		.insertInto('profile')
		.values({
			user_id: userId,
			plan: 'free',
			polar_subscription_id: null,
			polar_customer_id: null,
			quota_period_end: null,
			ops_limit: 25,
			ai_thirdparty_optin: value,
			ai_thirdparty_optin_at: at,
			created_at: now,
			updated_at: now
		})
		.onConflict((oc) =>
			oc.column('user_id').doUpdateSet({
				ai_thirdparty_optin: value,
				ai_thirdparty_optin_at: at,
				updated_at: now
			})
		)
		.execute();
}
