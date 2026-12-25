import type { Handle, HandleServerError } from '@sveltejs/kit';
import { localeForPath } from '$lib/i18n/locales';
import { ogImageFor, ogAltFor, ogSizeFor } from '$lib/og/cards.js';
import { building } from '$app/environment';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { createAuth } from '$lib/auth';
import { getPostHogClient } from '$lib/server/posthog';
import { limitAuthRequest } from '$lib/server/authRateLimit';
import { purgeSessionCookie, readSessionCache, writeSessionCache } from '$lib/server/sessionCache';
import { DEVICE_COOKIE, deviceIdFromCookies } from '$lib/server/deviceAccounts';

// Prerendered routes (/, /docs, etc.) are served as static assets and never hit this
// hook, so the root _headers file duplicates this Link value — keep the two in sync.
const DISCOVERY_LINK_HEADER = [
	'<https://mochify.app/sitemap.xml>; rel="sitemap"',
	'<https://mochify.app/.well-known/api-catalog>; rel="api-catalog"',
	'<https://mochify.app/.well-known/ai-catalog.json>; rel="ai-catalog"',
	'<https://mochify.app/docs>; rel="service-doc"'
].join(', ');

/**
 * SvelteKit ships this page's `modulepreload`/stylesheet/font hints in the `Link`
 * header on server-rendered routes (it only inlines them as `<link>` tags when
 * prerendering). `set()` here would drop every one of them, leaving SSR routes
 * — /contact, /pricing, /auth/* — with no resource hints at all: the browser
 * discovers start.js → app.js → the route chunk only by executing the inline
 * bootstrap, so they load as a cold serial waterfall. Safari fails that first
 * cold route fetch often enough that `handleError` in hooks.client.ts treated it
 * as a stale chunk and reloaded the page. Append, never set.
 */
function setSecurityHeaders(response: Response): Response {
	response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	response.headers.append('Link', DISCOVERY_LINK_HEADER);
	return response;
}

type Auth = ReturnType<typeof createAuth>;
let _auth: Auth | undefined;

function getAuth(db: D1Database, resendKey: string | undefined, kv?: KVNamespace): Auth {
	if (!_auth) _auth = createAuth(db, resendKey, kv);
	return _auth;
}

/**
 * `<html lang>` is baked into app.html, so a localised route has to rewrite it
 * on the way out. The prefix-to-tag mapping lives in $lib/i18n/locales with the
 * rest of the language table, so `/pt-br/` correctly declares `pt-BR` rather
 * than the lower-case prefix, and adding a language does not mean remembering
 * this file. `lang` is also what the Japanese font stack keys off in layout.css,
 * so a route gets its typography from the same place.
 *
 * Spanish is declared without a region: one page serves Spain and Latin America
 * (Spanish handoff A1), so `es-ES` would claim more than the copy does. The
 * parser's number hint is a separate question and comes from the visitor rather
 * than the URL; see $lib/localeHint.
 *
 * This wraps `resolve` once rather than repeating the option at each call site,
 * so both the no-database early return (which is also the prerender path, since
 * `handle` does run at build time) and the svelteKitHandler return get it.
 */
function langFor(pathname: string): string {
	return localeForPath(pathname).code;
}

/**
 * `og:title` and `twitter:title` are the `<title>` text, character for character,
 * on every page. When the two differed, Google treated them as two candidate
 * titles and sometimes showed the og one (or the H1) instead of the title we
 * wrote: a 2026-10-07 retitle was never displayed because its og:title still
 * carried the old question (content-ops handoff 2026-10-27-og-title-parity).
 *
 * Written here rather than per page so the pair cannot drift again: pages set
 * only `<title>` and never author an og/twitter title of their own. The tags go
 * just before `</head>`, outside the comment markers Svelte hydrates
 * `<svelte:head>` by, so the client never sees nodes it did not render. A chunk
 * without a `<title>` (or without `</head>`, i.e. not the head chunk) passes
 * through untouched.
 */
const TITLE_RE = /<title[^>]*>([\s\S]*?)<\/title>/;

function escapeAttr(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

/**
 * Inject social-card meta tags (`og:title`, `twitter:title`, `og:image*`,
 * `twitter:image`) server-side before `</head>`, outside Svelte's hydration
 * comment markers. Putting the OG image lookup here instead of `+layout.svelte`
 * keeps the ~19 kB `src/lib/og/cards.js` route manifest out of the client JS
 * bundle on every page while still emitting identical tags for crawlers on both
 * prerendered and SSR routes.
 */
function injectSocialMeta(html: string, pathname: string): string {
	const close = html.indexOf('</head>');
	if (close === -1) return html;

	let tags = '';
	const match = TITLE_RE.exec(html);
	if (match) {
		// Already entity-escaped as title text; an attribute also needs its quotes
		// escaped (a title can carry rel="preload").
		const content = match[1].trim().replace(/"/g, '&quot;');
		if (content) {
			tags +=
				`<meta property="og:title" content="${content}">` +
				`<meta name="twitter:title" content="${content}">`;
		}
	}

	const ogImage = escapeAttr(ogImageFor(pathname));
	const ogAlt = escapeAttr(ogAltFor(pathname));
	const ogSize = ogSizeFor(pathname);
	tags +=
		`<meta property="og:image" content="${ogImage}">` +
		`<meta property="og:image:width" content="${ogSize.width}">` +
		`<meta property="og:image:height" content="${ogSize.height}">` +
		`<meta property="og:image:type" content="image/png">` +
		`<meta property="og:image:alt" content="${ogAlt}">` +
		`<meta name="twitter:image" content="${ogImage}">`;

	return html.slice(0, close) + tags + html.slice(close);
}

export const handle: Handle = async ({ event, resolve: baseResolve }) => {
	const lang = langFor(event.url.pathname);
	const pathname = event.url.pathname;
	const resolve: typeof baseResolve = (ev, opts) =>
		baseResolve(ev, {
			...opts,
			transformPageChunk: ({ html }) => injectSocialMeta(html.replace('%lang%', lang), pathname)
		});

	let db: D1Database | undefined;
	try {
		db = event.platform?.env?.DB;
	} catch {
		db = undefined;
	}

	if (!db) {
		// Prerendering or local dev without platform bindings — skip auth.
		event.locals.user = null;
		event.locals.session = null;
		return setSecurityHeaders(await resolve(event));
	}

	if (event.url.pathname.startsWith('/api/auth/')) {
		const limited = await limitAuthRequest(
			event.request,
			event.url.pathname,
			event.platform?.env ?? {}
		);
		if (limited) return setSecurityHeaders(limited);
	}

	const auth = getAuth(db, event.platform?.env?.RESEND_API_KEY, event.platform?.env?.USAGE_KV);

	const cookieHeader = event.request.headers.get('cookie') ?? '';

	// The browser id behind "one free allowance per browser" (deviceAccounts.ts).
	// Set here because the auth hooks only read it: by the time someone signs
	// up they have loaded a dynamic page or called /api/usage, both of which
	// pass through this handle. Prerendered pages never reach the worker, so
	// they are never served with a Set-Cookie that could spoil their caching.
	if (!deviceIdFromCookies(cookieHeader)) {
		event.cookies.set(DEVICE_COOKIE, crypto.randomUUID(), {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			maxAge: 400 * 24 * 60 * 60
		});
	}
	const tokenMatch = cookieHeader.match(/better-auth\.session_token=([^;]+)/);
	const sessionToken = tokenMatch?.[1];
	const kv = event.platform?.env?.USAGE_KV;

	// better-auth's SvelteKit adapter (svelteKitHandler, invoked below) routes any
	// `/api/auth/*` request straight to `auth.handler(request)` and returns that
	// Response without ever calling `resolve(event)`. That means `event.locals`,
	// populated further down for `load` functions, is never consulted for auth-API
	// requests — so narrowing the `isAuthRoute` exclusion below would NOT get
	// GET /api/auth/get-session onto the KV fast path; it would just populate an
	// `event.locals` nobody reads while `auth.handler()` still runs its own,
	// separate D1-backed session lookup for the response body. Confirmed by
	// reading node_modules/better-auth/dist/integrations/svelte-kit.mjs
	// (`svelteKitHandler`) and dist/api/routes/session.mjs (`getSession()`, which
	// always hits `ctx.context.internalAdapter.findSession` because this app
	// doesn't enable better-auth's own `session.cookieCache`).
	//
	// So get-session gets its own short-circuit instead: on a KV cache hit for
	// this exact route, answer directly from the cache and skip `svelteKitHandler`
	// (and therefore `auth.handler()` and D1) entirely. `auth.api.getSession()`
	// and the HTTP `/get-session` route both dispatch to the identical endpoint
	// definition (see getEndpoints() in dist/api/index.mjs), so the object already
	// cached below under `sc:<token>` is byte-identical, once JSON-serialized, to
	// what a live response body would contain — safe to replay verbatim.
	//
	// Only ever short-circuits on a HIT. On a miss, fall through to the ordinary
	// `isAuthRoute` bypass and let `auth.handler()` do the authoritative lookup —
	// duplicating that lookup here just to warm the cache would reintroduce a
	// second D1 query on every miss. In practice the cache is already warm almost
	// always: the SSR render of whatever page triggered this client-side call
	// populates the same `sc:<token>` entry moments earlier via the fast path below.
	//
	// Staleness/invalidation: identical tradeoff to every other KV-cached page.
	// Sign-out purges its own entry (below). A session revoked from another
	// device (or via better-auth's own revoke-session/revoke-other-sessions, which only touch D1) can still read as
	// valid here for up to the 5-minute TTL. The paths where that matters purge
	// it first: deleteAccount (dashboard/+page.server.ts), and a
	// password reset or change, which also end every other session
	// (purgeSessionCache in $lib/auth.ts).
	const isGetSessionRoute =
		event.request.method === 'GET' && event.url.pathname === '/api/auth/get-session';
	if (sessionToken && kv && isGetSessionRoute) {
		try {
			const cached = await readSessionCache(kv, sessionToken);
			if (cached) {
				return setSecurityHeaders(
					new Response(JSON.stringify(cached), {
						headers: {
							'content-type': 'application/json',
							'cache-control': 'no-store',
							pragma: 'no-cache'
						}
					})
				);
			}
		} catch {
			/* ignore cache errors, fall through to the authoritative path */
		}
	}

	let session = null;
	const isAuthRoute = event.url.pathname.startsWith('/api/auth/');
	// Not on /api/auth/*: svelteKitHandler answers those from auth.handler()
	// without reading event.locals (see above), so a lookup here was a D1
	// round trip whose result nothing used, on the OAuth callback among others.
	if (sessionToken && !isAuthRoute) {
		// KV fast path — skip D1 for cached sessions.
		if (kv) {
			try {
				const cached = await readSessionCache<NonNullable<typeof session>>(kv, sessionToken);
				if (cached) session = cached;
			} catch {
				/* ignore cache errors */
			}
		}

		if (!session) {
			try {
				session = await auth.api.getSession({ headers: event.request.headers });
				if (session && kv) {
					await writeSessionCache(kv, sessionToken, session);
				}
			} catch (e) {
				console.error('[auth] getSession failed:', e);
			}
		}
	}
	event.locals.user = session?.user ?? null;
	event.locals.session = session?.session ?? null;

	const response = await svelteKitHandler({ event, resolve, auth, building });
	// A copy of the cookie would otherwise keep working until the entry lapsed.
	if (sessionToken && kv && event.url.pathname === '/api/auth/sign-out')
		await purgeSessionCookie(kv, sessionToken);
	return setSecurityHeaders(response);
};

export const handleError: HandleServerError = async ({ error, event, status, message }) => {
	// SvelteKit routes unmatched paths (404) and wrong methods (405) through here too.
	// On the live site those are almost entirely bot probes (/wp-login.php, /.env, ...),
	// not failures, and they were flooding PostHog with context-free server_error events.
	if (status === 404 || status === 405) return { message, status };

	try {
		const posthog = getPostHogClient();
		posthog.capture({
			distinctId: 'server',
			event: 'server_error',
			properties: {
				error: error instanceof Error ? error.message : String(error),
				stack: error instanceof Error ? error.stack : undefined,
				status,
				message,
				$current_url: event.url.href,
				method: event.request.method,
				user_agent: event.request.headers.get('user-agent')
			}
		});
		await posthog.flush();
	} catch {
		/* ignore posthog errors */
	}

	return { message, status };
};
