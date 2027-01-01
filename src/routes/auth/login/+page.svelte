<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { authClient } from '$lib/auth-client';
	import Navigation from '$lib/components/Navigation.svelte';
	import { posthog } from '$lib/analytics';
	import { resetUserCaches } from '$lib/user';
	import { authHref } from '$lib/authHref';

	let { data } = $props();

	let email = $state('');
	let password = $state('');
	let loading = $state(false);
	let error = $state('');
	let errorCode = $state('');

	const next = $derived(data?.next ?? '/dashboard');
	// Set by reset-password/+page.svelte on a successful reset. resetPassword
	// never creates a session, so redirecting here (rather than /dashboard)
	// and saying so is what actually gets an unverified user to the message
	// that fixes their account, instead of a silent bounce.
	const justReset = $derived(page.url.searchParams.get('reset') === 'success');

	// The sign-in POST is a round trip to the worker before the browser leaves
	// for the provider, up to a second with nothing on screen. Show it, and
	// stop repeat clicks from each starting their own OAuth state.
	let socialPending = $state<'google' | 'microsoft' | null>(null);

	async function startSocial(provider: 'google' | 'microsoft') {
		if (socialPending) return;
		socialPending = provider;
		error = '';
		try {
			const res = await authClient.signIn.social({ provider, callbackURL: next });
			// On success the browser is already navigating away; keep the state.
			if (res?.error) {
				socialPending = null;
				error = res.error.message ?? 'Could not reach the sign-in provider. Please try again.';
			}
		} catch {
			socialPending = null;
			error = 'Could not reach the sign-in provider. Please try again.';
		}
	}

	const handleGoogle = () => startSocial('google');
	const handleMicrosoft = () => startSocial('microsoft');

	// Back from the provider via the back button restores this page from
	// bfcache with the buttons still disabled.
	function onPageShow(e: PageTransitionEvent) {
		if (e.persisted) socialPending = null;
	}

	async function handleLogin(e: Event) {
		e.preventDefault();
		loading = true;
		error = '';
		errorCode = '';

		// callbackURL only matters when the account is unverified: it is where
		// the fresh link that sendOnSignIn mails out comes back to. Without it
		// that link landed on `/`, dropping the visitor's `next`.
		const { error: err } = await authClient.signIn.email({
			email,
			password,
			callbackURL: `/auth/verified?next=${encodeURIComponent(next)}`
		});

		if (err) {
			// EMAIL_NOT_VERIFIED: auth.ts sets emailVerification.sendOnSignIn,
			// so this exact failed attempt just triggered a fresh verification
			// email server-side. Say that explicitly, or a user who missed
			// their original signup email sees the same dead-end message
			// again and reaches for "Forgot password" instead, which cannot
			// fix an unverified account.
			errorCode = err.code ?? '';
			error =
				err.code === 'EMAIL_NOT_VERIFIED'
					? "We've sent a new verification link to your email — check your inbox to finish setting up your account."
					: (err.message ?? 'Sign in failed');
			loading = false;
		} else {
			posthog.identify(email, { email });
			posthog.capture('user_logged_in', { method: 'email' });
			if (next.startsWith('/api/')) {
				// Server endpoints (e.g. /api/checkout) aren't client routes — goto would 404.
				window.location.href = next;
				return;
			}
			// The plan/bucket/drive caches in $lib/user are module-scoped, so
			// they survive this SPA transition and invalidateAll does not
			// touch them. Anything seeded while signed out (plan 'free') would
			// otherwise stick for its 5-minute TTL and hold the new session on
			// free-tier limits.
			resetUserCaches();
			// One navigation that reloads every load, rather than invalidateAll()
			// then goto(): the separate invalidate re-ran this page's own load,
			// which now only redirects a signed-in visitor, and in Safari its
			// __data.json fetch intermittently failed as "Load failed" outside any
			// navigation, so handleError reported it instead of recovering.
			goto(next, { invalidateAll: true });
		}
	}
</script>

<svelte:window onpageshow={onPageShow} />

<svelte:head>
	<title>Sign in | Mochify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="theme-root relative flex min-h-screen flex-col">
	<Navigation themeToggle showSignIn={false} />

	<main class="relative z-10 flex flex-grow items-start justify-center px-4 pt-16 pb-12">
		<div class="w-full max-w-sm">
			<div class="mb-8 text-center">
				<h1 class="mb-1 text-3xl font-black tracking-tight text-cocoa-ink">Welcome back</h1>
				<p class="text-sm text-cocoa-milk/70">Sign in to your Mochify account</p>
			</div>

			<div
				class="rounded-3xl border border-white/80 bg-white/60 p-8 shadow-[0_8px_32px_rgba(240,98,146,0.1)] backdrop-blur-sm"
			>
				{#if justReset && !error}
					<div
						class="mb-5 rounded-2xl border border-matcha-leaf/30 bg-matcha-green/20 px-4 py-3 text-sm font-medium text-[#2E5C31]"
					>
						Password updated — sign in below.
					</div>
				{/if}
				{#if error}
					<div
						class="mb-5 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
					>
						<p>{error}</p>
						{#if errorCode === 'EMAIL_NOT_VERIFIED'}
							<!-- The one nav gap flagged for signed-out users stuck here: no
							     Contact link is reachable without knowing to scroll to the
							     footer. Surfacing it right at the point of confusion covers
							     that better than adding a permanent nav item would. -->
							<p class="mt-1.5 text-red-700/70">
								Still stuck?
								<a href="/contact" class="font-bold underline hover:text-red-800">Contact us</a>.
							</p>
						{/if}
					</div>
				{/if}

				<button
					type="button"
					disabled={socialPending !== null}
					aria-busy={socialPending === 'google'}
					onclick={handleGoogle}
					class="w-full flex items-center justify-center gap-2.5 py-3 rounded-2xl border border-[#D1D5DB] bg-white text-cocoa-ink text-sm font-bold shadow-sm hover:border-[#9CA3AF] hover:shadow-md transition-all cursor-pointer disabled:cursor-wait disabled:opacity-70"
				>
					<svg class="w-4 h-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
					{socialPending === 'google' ? 'Redirecting to Google…' : 'Continue with Google'}
				</button>

				{#if data?.microsoft}
					<button
						type="button"
						disabled={socialPending !== null}
						aria-busy={socialPending === 'microsoft'}
						onclick={handleMicrosoft}
						class="mt-3 w-full flex items-center justify-center gap-2.5 py-3 rounded-2xl border border-[#D1D5DB] bg-white text-cocoa-ink text-sm font-bold shadow-sm hover:border-[#9CA3AF] hover:shadow-md transition-all cursor-pointer disabled:cursor-wait disabled:opacity-70"
					>
						<svg class="w-4 h-4" viewBox="0 0 21 21" aria-hidden="true"><path fill="#F25022" d="M1 1h9v9H1z"/><path fill="#7FBA00" d="M11 1h9v9h-9z"/><path fill="#00A4EF" d="M1 11h9v9H1z"/><path fill="#FFB900" d="M11 11h9v9h-9z"/></svg>
						{socialPending === 'microsoft' ? 'Redirecting to Microsoft…' : 'Continue with Microsoft'}
					</button>
				{/if}

				<div class="flex items-center gap-3 my-1">
					<div class="flex-1 h-px bg-cocoa-milk/10"></div>
					<span class="text-xs text-cocoa-milk/40 font-medium">or</span>
					<div class="flex-1 h-px bg-cocoa-milk/10"></div>
				</div>

				<form onsubmit={handleLogin} class="flex flex-col gap-4">
					<div class="flex flex-col gap-1.5">
						<label for="email" class="text-xs font-bold tracking-wide text-cocoa-deep uppercase"
							>Email</label
						>
						<input
							id="email"
							type="email"
							bind:value={email}
							required
							autocomplete="email"
							placeholder="you@example.com"
							class="w-full rounded-2xl border border-cocoa-milk/15 bg-white/80 px-4 py-3 text-sm font-medium text-cocoa-ink placeholder-cocoa-milk/30 transition-all focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/30 focus:outline-none"
						/>
					</div>

					<div class="flex flex-col gap-1.5">
						<div class="flex items-center justify-between">
							<label for="password" class="text-xs font-bold tracking-wide text-cocoa-deep uppercase"
								>Password</label
							>
							<a
								href="/auth/forgot-password"
								class="text-xs font-semibold text-mochi-pink hover:underline">Forgot password?</a
							>
						</div>
						<input
							id="password"
							type="password"
							bind:value={password}
							required
							autocomplete="current-password"
							placeholder="••••••••"
							class="w-full rounded-2xl border border-cocoa-milk/15 bg-white/80 px-4 py-3 text-sm font-medium text-cocoa-ink placeholder-cocoa-milk/30 transition-all focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/30 focus:outline-none"
						/>
					</div>

					<button
						type="submit"
						disabled={loading}
						class="mt-2 w-full rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink py-3 text-sm font-black tracking-wide text-white shadow-[0_4px_16px_rgba(240,98,146,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(240,98,146,0.5)] disabled:transform-none disabled:cursor-not-allowed disabled:opacity-60"
					>
						{loading ? 'Signing in…' : 'Sign in'}
					</button>
				</form>
			</div>

			<p class="mt-6 text-center text-sm text-cocoa-milk/60">
				No account?
				<a
						href={authHref('/auth/register', next)}
						class="font-bold text-mochi-pink hover:underline">Create one</a
					>
			</p>
		</div>
	</main>
</div>
