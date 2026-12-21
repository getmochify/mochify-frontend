import { json } from '@sveltejs/kit';
import { saveAiOptin } from '$lib/server/aiOptin';
import type { RequestHandler } from './$types';

/**
 * "Allow" on the prompt /flow shows before a photo first goes to the image
 * model. Turns on the same setting as the dashboard switch; turning it off
 * lives there.
 *
 * JSON only: a page on another site can post a form with this user's cookie,
 * but not JSON without a CORS preflight, which this does not answer.
 */
export const POST: RequestHandler = async ({ request, locals, platform }) => {
	if (!locals.user) return json({ error: 'not_signed_in' }, { status: 401 });
	if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
		return json({ error: 'json_only' }, { status: 415 });
	const body = (await request.json().catch(() => null)) as { optin?: unknown } | null;
	if (body?.optin !== true) return json({ error: 'invalid' }, { status: 400 });

	const db = platform?.env?.DB;
	if (!db) return json({ error: 'unavailable' }, { status: 503 });
	try {
		await saveAiOptin(db, locals.user.id, true);
	} catch (e) {
		console.error('[ai-optin] save failed:', e);
		return json({ error: 'save_failed' }, { status: 500 });
	}
	return json({ optin: true });
};
