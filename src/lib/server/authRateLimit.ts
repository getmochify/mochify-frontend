/**
 * Limits on the password and email endpoints under /api/auth.
 *
 * Better Auth's own limiter counts in one isolate's memory, so it resets
 * whenever Cloudflare starts another. These counts are shared: the
 * AUTH_RATE_LIMIT binding per address and per account, and a KV counter for how
 * many emails one address can be sent in an hour.
 *
 * Every check fails open. A limiter outage must not lock everyone out.
 */
const SIGN_IN = '/sign-in/email';
/** Each of these can send an email to whatever address the request names. */
const SENDS_EMAIL = new Set([
	'/sign-up/email',
	'/request-password-reset',
	'/send-verification-email'
]);

const EMAILS_PER_HOUR = 5;
const HOUR_SECONDS = 60 * 60;

export interface AuthLimitEnv {
	AUTH_RATE_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
	USAGE_KV?: KVNamespace;
}

/** An IPv6 customer holds a whole /64, so those are counted together. */
export function clientNetwork(ip: string): string {
	if (!ip.includes(':') || ip.includes('.')) return ip;
	const [head, tail] = ip.toLowerCase().split('::');
	const left = head ? head.split(':') : [];
	const right = tail ? tail.split(':') : [];
	const groups =
		tail === undefined
			? left
			: [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
	return groups
		.slice(0, 4)
		.map((g) => g.replace(/^0+(?=.)/, ''))
		.join(':');
}

async function sha256Hex(input: string): Promise<string> {
	const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
	return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function tooMany(retryAfter: number, message: string): Response {
	// `message` is what the sign-in, register and reset forms show.
	return new Response(JSON.stringify({ code: 'TOO_MANY_REQUESTS', message }), {
		status: 429,
		headers: {
			'content-type': 'application/json',
			'cache-control': 'no-store',
			'retry-after': String(retryAfter)
		}
	});
}

/** A 429 to send instead of handling the request, or null to carry on. */
export async function limitAuthRequest(
	request: Request,
	pathname: string,
	env: AuthLimitEnv
): Promise<Response | null> {
	if (request.method !== 'POST') return null;
	const path = pathname
		.replace(/\/{2,}/g, '/')
		.replace(/^\/api\/auth/, '')
		.replace(/\/$/, '');
	const sendsEmail = SENDS_EMAIL.has(path);
	if (path !== SIGN_IN && !sendsEmail) return null;

	try {
		const body = (await request
			.clone()
			.json()
			.catch(() => null)) as { email?: unknown } | null;
		const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
		const account = email ? await sha256Hex(email) : null;
		const network = clientNetwork(request.headers.get('cf-connecting-ip') ?? 'unknown');

		if (env.AUTH_RATE_LIMIT) {
			// Per account as well, so guesses at one password spread over many
			// addresses are still counted together.
			const keys = [`ip:${path}:${network}`, ...(account ? [`email:${path}:${account}`] : [])];
			const results = await Promise.all(keys.map((key) => env.AUTH_RATE_LIMIT!.limit({ key })));
			if (results.some((r) => !r.success))
				return tooMany(60, 'Too many attempts. Please wait a minute and try again.');
		}

		if (sendsEmail && account && env.USAGE_KV) {
			const hour = Math.floor(Date.now() / 1000 / HOUR_SECONDS);
			const key = `authmail:${account}:${hour}`;
			const sent = Number(await env.USAGE_KV.get(key)) || 0;
			if (sent >= EMAILS_PER_HOUR)
				return tooMany(
					HOUR_SECONDS,
					'Too many emails requested for this address. Check your spam folder, or try again in an hour.'
				);
			await env.USAGE_KV.put(key, String(sent + 1), { expirationTtl: HOUR_SECONDS });
		}
	} catch (e) {
		console.error('[auth] rate limit check failed:', e);
	}
	return null;
}
