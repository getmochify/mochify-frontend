<script lang="ts">
	import { authClient } from '$lib/auth-client';
	import { USE_CASES } from '$lib/useCases';
	import Navigation from '$lib/components/Navigation.svelte';
	import { posthog } from '$lib/analytics';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { authHref } from '$lib/authHref';

	let { data } = $props();

	let email = $state('');
	let password = $state('');
	let loading = $state(false);
	let error = $state('');
	let success = $state(false);

	// Where the visitor was headed before signup bounced them here, and which
	// plan that implies. Both come from the load, which validates them.
	const next = $derived(data?.next ?? '/dashboard');
	const intent = $derived(data?.plan ?? null);
	// Unticked by default, and ticking it refuses. Deliberately the opposite
	// polarity to the AI consent card: PECR soft opt-in permits marketing to
	// someone who has started a purchase, provided refusal is offered here at
	// collection as well as in every message. See docs/abandoned-cart-new50.md.
	let marketingOptOut = $state(false);

	// The sign-in POST is a round trip to the worker (placed next to D1, far
	// from most visitors) before the browser leaves for the provider, up to a
	// second with nothing on screen. Show it, and stop repeat clicks from each
	// starting their own OAuth state.
	let socialPending = $state<'google' | 'microsoft' | null>(null);

	async function startSocial(provider: 'google' | 'microsoft') {
		if (socialPending) return;
		socialPending = provider;
		error = '';
		try {
			// The refusal rides through the provider as OAuth state: the
			// callback has no request body for the create hook to read it from.
			const res = await authClient.signIn.social({
				provider,
				callbackURL: next,
				additionalData: { marketingOptOut }
			});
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

	// The inline Google button on the upload limit cards opens this page in a
	// new tab (so the files stay in the old one) with `google=1`, and the
	// refusal its checkbox collected as `optout=1`. Carry on straight to Google.
	onMount(() => {
		const q = page.url.searchParams;
		if (q.get('google') !== '1') return;
		marketingOptOut = q.get('optout') === '1';
		void startSocial('google');
	});

	// The four `d` strings, named once. Every panel draws from the same set, so
	// inlining them per entry would mean three copies of each path.
	const ICON = {
		image:
			'M3 16.5l4.5-4.5a2 2 0 012.8 0l3.2 3.2m0 0l2.2-2.2a2 2 0 012.8 0L21 15.5M4 4h16a1 1 0 011 1v14a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1zm5.5 4.5h.01',
		spark:
			'M12 3l1.9 4.4L18.5 9l-4.6 1.6L12 15l-1.9-4.4L5.5 9l4.6-1.6L12 3zm6 10l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1zM6 14l.7 1.6 1.6.7-1.6.7L6 18.6l-.7-1.6-1.6-.7 1.6-.7L6 14z',
		sliders: 'M4 6h10m4 0h2M4 12h2m4 0h10M4 18h10m4 0h2M14 4v4M8 10v4M14 16v4',
		badge:
			'M9 12.5l2 2 4-4.5M12 3l2.4 1.8 3 .1.9 2.8 2.4 1.8-.9 2.9.9 2.9-2.4 1.8-.9 2.8-3 .1L12 22l-2.4-1.8-3-.1-.9-2.8L3.3 15.5l.9-2.9-.9-2.9 2.4-1.8.9-2.8 3-.1L12 3z'
	};

	// One panel per signup intent. Someone who clicked "Get Seller" on /pricing
	// should not arrive here reading "100% Free Forever": that is a downsell at
	// the exact moment they had decided to pay. Feature copy mirrors the matching
	// card on /pricing so the two pages cannot drift into contradicting values.
	const PLAN_PANELS = {
		free: {
			heading: 'What you get with a Free Account:',
			subtitle: 'Unlock higher limits and advanced features, 100% free forever.',
			footnote: 'Free account • No credit card required • Resets monthly',
			benefits: [
				{
					title: '25 Images / Month',
					desc: 'Convert or compress files up to 20MB each.',
					tone: 'pink',
					highlight: true,
					path: ICON.image
				},
				{
					title: 'Advanced Formats',
					desc: 'Access to AVIF, WebP, JPEG XL, and Jpegli.',
					tone: 'amber',
					highlight: false,
					path: ICON.spark
				},
				{
					title: 'EXIF Control',
					desc: 'Strip metadata and apply custom settings.',
					tone: 'pink',
					highlight: false,
					path: ICON.sliders
				},
				{
					title: '100% Free Forever',
					desc: 'No credit card required, resets monthly.',
					tone: 'amber',
					highlight: false,
					path: ICON.badge
				}
			]
		},
		seller: {
			heading: 'What you get with Seller:',
			subtitle: 'One step before checkout. Your account comes first.',
			footnote: 'Verify your email and we take you straight to checkout',
			benefits: [
				{
					title: '300 Images / Month',
					desc: 'Twelve times the free allowance.',
					tone: 'pink',
					highlight: true,
					path: ICON.image
				},
				{
					title: '75MB Files, 25 Per Batch',
					desc: 'Drop a whole folder in at once.',
					tone: 'amber',
					highlight: false,
					path: ICON.sliders
				},
				{
					title: 'Background Removal & PDF',
					desc: 'Plus everything on the free plan.',
					tone: 'pink',
					highlight: false,
					path: ICON.spark
				},
				{
					title: 'Priority Processing',
					desc: 'Your jobs skip the standard queue.',
					tone: 'amber',
					highlight: false,
					path: ICON.badge
				}
			]
		},
		pro: {
			heading: 'What you get with Pro:',
			subtitle: 'One step before checkout. Your account comes first.',
			footnote: 'Verify your email and we take you straight to checkout',
			benefits: [
				{
					title: '1,200 Images / Month',
					desc: 'Four times the volume of Seller for three times the price.',
					tone: 'pink',
					highlight: true,
					path: ICON.image
				},
				{
					title: 'Everything In Seller',
					desc: '75MB files, 25 per batch, background removal.',
					tone: 'amber',
					highlight: false,
					path: ICON.sliders
				},
				{
					title: 'Top Priority Queue',
					desc: 'The front of the line, ahead of Seller.',
					tone: 'pink',
					highlight: false,
					path: ICON.spark
				},
				{
					title: 'Priority Email Support',
					desc: 'Answered ahead of the general queue.',
					tone: 'amber',
					highlight: false,
					path: ICON.badge
				}
			]
		}
	};

	const panel = $derived(
		intent === 'seller' ? PLAN_PANELS.seller : intent === 'pro' ? PLAN_PANELS.pro : PLAN_PANELS.free
	);
	let useCase = $state('');

	const planName = $derived(intent === 'seller' ? 'Seller' : intent === 'pro' ? 'Pro' : null);

	async function handleRegister(e: Event) {
		e.preventDefault();
		loading = true;
		error = '';

		const { error: err } = await authClient.signUp.email({
			email,
			password,
			name: email.split('@')[0] ?? email,
			// The verification link comes back here. With autoSignInAfterVerification
			// on, a buyer who clicked "Get Seller" is signed in and dropped straight
			// into checkout instead of landing on the dashboard and having to find
			// the pricing page again. Via /auth/verified, which forwards a signed-in
			// visitor to `next` and explains every other outcome.
			callbackURL: `/auth/verified?next=${encodeURIComponent(next)}`,
			// Rides along in the request body rather than as a top-level argument,
			// because the client only types the fields Better Auth knows about and
			// this one is deliberately not a declared additionalField: it belongs on
			// `profile`, not on `user`. The client merges fetchOptions.body into the
			// request body (client/proxy.mjs), and the user-create hook in
			// src/lib/auth.ts reads it back off ctx.body.
			// `useCase` only when they picked something: an empty string would be
			// refused by setUseCase anyway, but not sending it keeps the skip case
			// from creating a profile row or a PostHog property at all.
			fetchOptions: { body: { marketingOptOut, ...(useCase ? { useCase } : {}) } }
		});

		if (err) {
			error = err.message ?? 'Registration failed';
			loading = false;
		} else {
			// `user_signed_up` is captured server-side in the user-create database
			// hook (src/lib/auth.ts) so OAuth and magic-link signups are counted too.
			// Don't capture it here as well or email signups would double-count.
			posthog.identify(email, { email });
			success = true;
		}
	}
</script>

<svelte:window onpageshow={onPageShow} />

<svelte:head>
	<title>Create account — Mochify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="theme-root relative flex min-h-screen flex-col">
	<Navigation themeToggle showGetStarted={false} />

	<main class="relative z-10 flex flex-grow items-start justify-center px-4 pt-16 pb-12 lg:pt-12">
		<div
			class="grid w-full max-w-sm items-center gap-10 {success
				? ''
				: 'lg:max-w-4xl lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-14'}"
		>
			{#if !success}
				<aside class="order-2 lg:order-1">
					<div
						class="rounded-3xl border border-white/80 bg-gradient-to-br from-[#FFF4F8] to-[#FFFAF2] p-7 shadow-[0_8px_32px_rgba(240,98,146,0.08)] sm:p-8"
					>
						<h2 class="mb-7 text-lg font-extrabold tracking-tight text-cocoa-ink">
							{panel.heading}
						</h2>

						<!-- -mx-3 cancels each row's px-3 so text lines up with the heading, while the
						     highlighted row's pill still bleeds toward the card edge. -->
						<ul class="-mx-3 flex flex-col gap-2">
							{#each panel.benefits as benefit (benefit.title)}
								<li
									class="flex items-start gap-4 rounded-2xl px-3 py-3 {benefit.highlight
										? 'bg-white/80 shadow-[0_2px_10px_rgba(240,98,146,0.08)] ring-1 ring-mochi-pink/20'
										: ''}"
								>
									<div
										class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl {benefit.tone ===
										'pink'
											? 'bg-[#FDE7EF] text-mochi-pink'
											: 'bg-[#FDF0DC] text-[#D9922F]'}"
									>
										<svg
											class="h-5 w-5"
											fill="none"
											stroke="currentColor"
											viewBox="0 0 24 24"
											stroke-width="2"
											aria-hidden="true"
										>
											<path stroke-linecap="round" stroke-linejoin="round" d={benefit.path} />
										</svg>
									</div>
									<div class="pt-0.5">
										<p
											class="text-sm font-black {benefit.highlight
												? 'text-mochi-pink'
												: 'text-cocoa-ink'}"
										>
											{benefit.title}
										</p>
										<p class="mt-0.5 text-sm text-cocoa-milk/70">{benefit.desc}</p>
									</div>
								</li>
							{/each}
						</ul>
					</div>
				</aside>
			{/if}

			<div class="order-1 w-full lg:order-2">
				<div class="mb-8 text-center">
					<!-- After submit the account is not usable yet, so the heading says
					     what to do next rather than still selling the signup. -->
					<h1 class="mb-1 text-3xl font-black tracking-tight text-cocoa-ink">
						{success ? 'Check your email' : 'Create account'}
					</h1>
					{#if !success}
						<p class="text-sm text-cocoa-milk/70">
							{panel.subtitle}
						</p>
					{/if}
				</div>

				<div
					class="rounded-3xl border border-white/80 bg-white/60 p-8 shadow-[0_8px_32px_rgba(240,98,146,0.1)] backdrop-blur-sm"
				>
					{#if success}
						<div class="py-4 text-center">
							<div
								class="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-mochi-rose"
							>
								<!-- An envelope, not a tick: nothing is finished until the
								     link is opened, and a tick read as "you're done". -->
								<svg
									class="h-7 w-7 text-mochi-pink"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
									stroke-width="2"
									aria-hidden="true"
								>
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
									/>
								</svg>
							</div>
							<p class="text-sm text-cocoa-milk/80">
								We sent a link to <strong class="break-all text-cocoa-deep">{email}</strong>. Open
								it to finish setting up your account{planName
									? ` and we'll take you straight to ${planName} checkout`
									: ''}.
							</p>
							<p
								class="mt-4 rounded-2xl bg-mochi-blush px-4 py-3 text-xs leading-relaxed text-cocoa-milk/80"
							>
								Not there after a minute? Check your spam or promotions folder. The link works for
								24 hours.
							</p>
							<button
								type="button"
								onclick={() => {
									success = false;
									password = '';
								}}
								class="mt-4 cursor-pointer text-sm font-bold text-mochi-pink hover:underline"
							>
								Wrong address? Start again
							</button>
						</div>
					{:else}
						{#if error}
							<div
								class="mb-5 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
							>
								{error}
							</div>
						{/if}

						<button
							type="button"
							disabled={socialPending !== null}
							aria-busy={socialPending === 'google'}
							onclick={handleGoogle}
							class="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-[#D1D5DB] bg-white py-3 text-sm font-bold text-cocoa-ink shadow-sm transition-all hover:border-[#9CA3AF] hover:shadow-md disabled:cursor-wait disabled:opacity-70"
						>
							<svg class="h-4 w-4" viewBox="0 0 24 24"
								><path
									fill="#4285F4"
									d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
								/><path
									fill="#34A853"
									d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
								/><path
									fill="#FBBC05"
									d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
								/><path
									fill="#EA4335"
									d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
								/></svg
							>
							{socialPending === 'google' ? 'Redirecting to Google…' : 'Continue with Google'}
						</button>

						{#if data?.microsoft}
							<button
								type="button"
								disabled={socialPending !== null}
								aria-busy={socialPending === 'microsoft'}
								onclick={handleMicrosoft}
								class="mt-3 flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-[#D1D5DB] bg-white py-3 text-sm font-bold text-cocoa-ink shadow-sm transition-all hover:border-[#9CA3AF] hover:shadow-md disabled:cursor-wait disabled:opacity-70"
							>
								<svg class="h-4 w-4" viewBox="0 0 21 21" aria-hidden="true"
									><path fill="#F25022" d="M1 1h9v9H1z" /><path
										fill="#7FBA00"
										d="M11 1h9v9h-9z"
									/><path fill="#00A4EF" d="M1 11h9v9H1z" /><path
										fill="#FFB900"
										d="M11 11h9v9h-9z"
									/></svg
								>
								{socialPending === 'microsoft'
									? 'Redirecting to Microsoft…'
									: 'Continue with Microsoft'}
							</button>
						{/if}

						<!-- Between the provider buttons and the email form, outside the form,
						     so the refusal is offered at collection for Google too (PECR soft
						     opt-in), not only for email.
						     Custom box rather than `accent-*`: the native control keeps its square
						     corners and system tick, which reads as an OS widget in a card where
						     everything else is rounded and soft. The input stays in the DOM as an
						     sr-only peer, so it is still a real checkbox for keyboard and screen
						     reader users and still drives the focus ring. -->
						<label
							class="group flex cursor-pointer items-start gap-3 px-1 py-2 text-left"
						>
							<input type="checkbox" bind:checked={marketingOptOut} class="peer sr-only" />
							<span
								aria-hidden="true"
								class="mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[7px] border transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-mochi-pink/40 {marketingOptOut
									? 'deep-tile border-transparent'
									: 'border-cocoa-milk/45 group-hover:border-mochi-pink'}"
							>
								<svg
									class="h-2.5 w-2.5 text-white transition-transform duration-150 {marketingOptOut
										? 'scale-100'
										: 'scale-0'}"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="4"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<path d="M5 13l4 4L19 7" />
								</svg>
							</span>
							<span class="text-xs leading-relaxed font-medium text-cocoa-milk">
								Don't email me offers or product news.
								<span class="block text-cocoa-milk/75">
									Account and security emails are sent either way. You can change this any time in
									your dashboard.
								</span>
							</span>
						</label>

						<div class="my-1 flex items-center gap-3">
							<div class="h-px flex-1 bg-cocoa-milk/10"></div>
							<span class="text-xs font-medium text-cocoa-milk/40">or</span>
							<div class="h-px flex-1 bg-cocoa-milk/10"></div>
						</div>

						<form onsubmit={handleRegister} class="flex flex-col gap-4">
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
								<label
									for="password"
									class="text-xs font-bold tracking-wide text-cocoa-deep uppercase">Password</label
								>
								<input
									id="password"
									type="password"
									bind:value={password}
									required
									minlength={8}
									autocomplete="new-password"
									placeholder="Min. 8 characters"
									class="w-full rounded-2xl border border-cocoa-milk/15 bg-white/80 px-4 py-3 text-sm font-medium text-cocoa-ink placeholder-cocoa-milk/30 transition-all focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/30 focus:outline-none"
								/>
							</div>

							<!-- Optional, and explicitly labelled so. It sits on the page that
							     converts, so it must never read as another thing to fill in before
							     an account exists: no `required`, and an empty value is simply not
							     sent. One answer rather than several, because the options are
							     exclusive by design and Resend properties are scalar (see
							     $lib/useCases). -->
							<div class="flex flex-col gap-1.5">
								<label
									for="use-case"
									class="text-xs font-bold tracking-wide text-cocoa-deep uppercase"
									>What will you mainly use Mochify for? <span
										class="font-medium normal-case opacity-60">(optional)</span
									></label
								>
								<select
									id="use-case"
									bind:value={useCase}
									class="w-full cursor-pointer rounded-2xl border border-cocoa-milk/15 bg-white/80 px-4 py-3 text-sm font-medium text-cocoa-ink transition-all focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/30 focus:outline-none"
								>
									<option value="">Prefer not to say</option>
									{#each USE_CASES as option (option.slug)}
										<option value={option.slug}>{option.label}</option>
									{/each}
								</select>
							</div>

							<button
								type="submit"
								disabled={loading}
								class="mt-2 w-full rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink py-3 text-sm font-black tracking-wide text-white shadow-[0_4px_16px_rgba(240,98,146,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(240,98,146,0.5)] disabled:transform-none disabled:cursor-not-allowed disabled:opacity-60"
							>
								{loading ? 'Creating account…' : 'Create account'}
							</button>

							<p class="-mt-1 text-center text-xs font-medium text-cocoa-milk/50">
								{panel.footnote}
							</p>
						</form>
					{/if}
				</div>

				{#if !success}
					<p class="mt-6 text-center text-sm text-cocoa-milk/60">
						Already have an account?
						<a
							href={authHref('/auth/login', next)}
							class="font-bold text-mochi-pink hover:underline">Sign in</a
						>
					</p>
				{/if}
			</div>
		</div>
	</main>
</div>
