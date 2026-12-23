/**
 * The five-minute KV copy of a signed-in session (see hooks.server.ts).
 *
 * Keyed by the bare session token, which is what D1 stores, so a session can be
 * purged knowing only its row. The browser's cookie is `<token>.<signature>`,
 * and the whole value is kept in the entry and compared on read: a cache hit
 * skips Better Auth's own signature check, so a token without its signature
 * must not be answered from here.
 */
const TTL_SECONDS = 300;

interface Entry<T> {
	cookie: string;
	session: T;
}

function keyFor(token: string): string {
	return `sc:${token}`;
}

/** The token part of a session cookie value, as it arrives (URL-encoded). */
function tokenOf(cookie: string): string | null {
	try {
		const value = decodeURIComponent(cookie);
		const dot = value.indexOf('.');
		return dot > 0 ? value.slice(0, dot) : null;
	} catch {
		return null;
	}
}

export async function readSessionCache<T>(kv: KVNamespace, cookie: string): Promise<T | null> {
	const token = tokenOf(cookie);
	if (!token) return null;
	const entry = await kv.get<Entry<T>>(keyFor(token), 'json').catch(() => null);
	return entry?.cookie === cookie ? entry.session : null;
}

export async function writeSessionCache(
	kv: KVNamespace,
	cookie: string,
	session: unknown
): Promise<void> {
	const token = tokenOf(cookie);
	if (!token) return;
	await kv
		.put(keyFor(token), JSON.stringify({ cookie, session }), { expirationTtl: TTL_SECONDS })
		.catch(() => {});
}

/**
 * Drop sessions by their D1 token. KV lets other locations keep serving a value
 * they have already read for up to a minute, so this shortens a revoked
 * session's life to about that, not to zero.
 */
export async function purgeSessions(kv: KVNamespace, tokens: string[]): Promise<void> {
	await Promise.all(tokens.map((token) => kv.delete(keyFor(token)).catch(() => {})));
}

export async function purgeSessionCookie(kv: KVNamespace, cookie: string): Promise<void> {
	const token = tokenOf(cookie);
	if (token) await purgeSessions(kv, [token]);
}
