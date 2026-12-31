import { FOLLOWUP_DELAY_HOURS, cancelScheduledEmail } from '$lib/server/emails/scheduled';

// Marketing email already handed to Resend with a future send time. The
// opt-out flag only gates what we send from now on, so anything scheduled
// before the opt-out has to be called back separately.
//
// Everything here swallows its own errors: an unsubscribe, an account deletion
// and a Day Pass grant all have to succeed whatever Resend is doing. A failed
// cancel keeps the stored id and is logged.

// A little past the send time, so an email about to go is still tried. Older
// rows also hold an id (nothing clears it when the email sends normally), and
// asking Resend to cancel those would be a wasted call.
const FOLLOWUP_WINDOW_MS = (FOLLOWUP_DELAY_HOURS + 1) * 60 * 60 * 1000;

/**
 * Cancel the second abandoned cart email, leaving the row open: the code in
 * the first email still works, and `converted_at` stays NULL.
 */
export async function cancelCartFollowups(
	db: D1Database,
	resendKey: string | undefined,
	userId: string
): Promise<void> {
	try {
		const { results } = await db
			.prepare(
				`SELECT id, followup_email_id FROM abandoned_checkout
				 WHERE user_id = ? AND created_at > ? AND followup_email_id IS NOT NULL`
			)
			.bind(userId, Date.now() - FOLLOWUP_WINDOW_MS)
			.all<{ id: string; followup_email_id: string }>();
		for (const row of results) {
			if (!(await cancelScheduledEmail(resendKey, row.followup_email_id))) continue;
			await db
				.prepare('UPDATE abandoned_checkout SET followup_email_id = NULL WHERE id = ?')
				.bind(row.id)
				.run();
		}
	} catch (e) {
		console.error('[pending-emails] cart follow-up cancel failed for user', userId, e);
	}
}

async function cancelDayPassUpsell(
	db: D1Database,
	resendKey: string | undefined,
	userId: string
): Promise<void> {
	try {
		const { results } = await db
			.prepare(
				`SELECT email, email_id FROM day_pass_upsell
				 WHERE user_id = ? AND email_id IS NOT NULL AND send_at > ?`
			)
			.bind(userId, Date.now())
			.all<{ email: string; email_id: string }>();
		for (const row of results) {
			if (!(await cancelScheduledEmail(resendKey, row.email_id))) continue;
			await db
				.prepare('UPDATE day_pass_upsell SET email_id = NULL WHERE email = ?')
				.bind(row.email)
				.run();
		}
	} catch (e) {
		console.error('[pending-emails] upsell cancel failed for user', userId, e);
	}
}

/**
 * Call back every marketing email still waiting to go to this user. For an
 * opt-out or an account deletion, after the D1 write that records it. One at a
 * time, because Resend rate-limits by the second.
 */
export async function cancelPendingMarketing(
	db: D1Database,
	resendKey: string | undefined,
	userId: string
): Promise<void> {
	await cancelCartFollowups(db, resendKey, userId);
	await cancelDayPassUpsell(db, resendKey, userId);
}
