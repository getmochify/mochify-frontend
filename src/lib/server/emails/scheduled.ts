import { Resend } from 'resend';

// Cancelling mail that Resend is holding for us. In a module of its own, with
// no imports from the rest of the email code, because both the templates and
// the unsubscribe helpers need it and the templates import the latter.

/**
 * Hours after the abandoned checkout that the second email lands. Scheduled at
 * send time via Resend rather than swept by a cron: adapter-cloudflare emits a
 * fetch-only worker, so a cron would mean standing up a second worker.
 */
export const FOLLOWUP_DELAY_HOURS = 48;

const RETRY_DELAY_MS = 1000;

/** Worth another go: rate limited, locked by another request, down, or never reached. */
function isTransient(error: { statusCode: number | null; name: string }): boolean {
	return (
		error.statusCode === null ||
		error.statusCode === 409 ||
		error.statusCode === 429 ||
		error.statusCode >= 500 ||
		error.name === 'rate_limit_exceeded'
	);
}

/**
 * Cancel a scheduled email. True means it is settled and the stored id can be
 * cleared: Resend cancelled it, or confirms there is nothing left to cancel.
 * False means it may still go out, so the caller keeps the id.
 *
 * The SDK resolves with `{ data, error }` on an HTTP error and on a network
 * failure; it does not throw. Treating "did not throw" as success is what used
 * to clear the id after a rate limit and let the email go out anyway.
 *
 * Retried once, because most callers have no second attempt behind them: an
 * unsubscribe happens once, where a subscription webhook is delivered two or
 * three times. Never throws.
 */
export async function cancelScheduledEmail(
	resendKey: string | undefined,
	emailId: string
): Promise<boolean> {
	if (!resendKey) return false;
	try {
		const resend = new Resend(resendKey);
		let { error } = await resend.emails.cancel(emailId);
		if (error && isTransient(error)) {
			await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
			({ error } = await resend.emails.cancel(emailId));
		}
		if (!error) return true;

		if (!isTransient(error)) {
			// Refused. Resend does not document what it answers for an email that
			// has already gone or was already cancelled, so ask for its status
			// rather than reading meaning into the error text.
			const { data, error: readError } = await resend.emails.get(emailId);
			if (data && data.last_event !== 'scheduled') return true;
			if (readError?.name === 'not_found') return true;
		}
		console.error('[scheduled-email] cancel failed:', emailId, error);
		return false;
	} catch (e) {
		console.error('[scheduled-email] cancel threw:', emailId, e);
		return false;
	}
}
