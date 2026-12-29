<script lang="ts">
	// One-tap Google signup for the upload limit cards, so a visitor who hits a
	// limit isn't sent to the register page just to click Google there.
	//
	// Two rules shape it:
	// - Files are kept. With files on the page, Google runs in a new tab (the
	//   register page starts it on `google=1`), exactly like the plain signup
	//   links, so leaving for Google never drops a queue.
	// - The marketing refusal is still offered at collection (PECR soft opt-in),
	//   as on the register page. It rides through Google as OAuth state and is
	//   saved by the user-create hook in $lib/auth.
	//
	// Compact (the default) is for cards where signup is the second offer, after
	// a Day Pass: `heading` names the offer in plain text, and the button stays
	// quieter than the pass. `emailHref` replaces the card's old signup link with
	// "or use email" beside the button, so the offer appears once. `block` is the
	// full-width version for the limit modal, where signup leads.
	import { authClient } from '$lib/auth-client';
	import { posthog } from '$lib/analytics';

	let {
		next,
		newTab = false,
		trigger,
		source,
		block = false,
		centered = false,
		heading,
		emailHref,
		onEmailClick
	}: {
		/** Where the new account lands: the page the visitor is converting on. */
		next: string;
		/** True when leaving this tab would drop files. */
		newTab?: boolean;
		trigger: string;
		source?: string;
		/** Full-width, for the limit modal. */
		block?: boolean;
		/** Centers the compact version, for a card whose main button is full width. */
		centered?: boolean;
		/** The offer, in plain text above the button. */
		heading?: string;
		/** The register page, shown as "or use email" beside the button. */
		emailHref?: string;
		/** The card's own analytics for the email route. */
		onEmailClick?: () => void;
	} = $props();

	let optOut = $state(false);
	let pending = $state(false);

	async function start() {
		if (pending) return;
		posthog.capture('signup_cta_clicked', {
			trigger,
			...(source ? { source } : {}),
			method: 'google_inline'
		});
		if (newTab) {
			const optout = optOut ? '&optout=1' : '';
			window.open(`/auth/register?next=${encodeURIComponent(next)}&google=1${optout}`, '_blank');
			return;
		}
		pending = true;
		try {
			const res = await authClient.signIn.social({
				provider: 'google',
				callbackURL: next,
				additionalData: { marketingOptOut: optOut }
			});
			// On success the browser is already leaving for Google.
			if (res?.error) pending = false;
		} catch {
			pending = false;
		}
	}

	function onPageShow(e: PageTransitionEvent) {
		if (e.persisted) pending = false;
	}
</script>

<svelte:window onpageshow={onPageShow} />

<div class="flex flex-col gap-1.5 {block ? 'w-full' : centered
		? 'items-center'
		: 'items-start py-0.5'}">
	{#if heading}
		<p class="text-xs font-bold text-cocoa-deep">{heading}</p>
	{/if}
	<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 {block ? 'w-full' : centered ? 'justify-center' : ''}">
		<button
			type="button"
			onclick={start}
			disabled={pending}
			aria-busy={pending}
			class="flex cursor-pointer items-center justify-center gap-2 border bg-white text-cocoa-ink transition-all disabled:cursor-wait disabled:opacity-70 {block
				? 'w-full rounded-2xl border-[#D1D5DB] py-3 text-sm font-bold shadow-sm hover:border-[#9CA3AF] hover:shadow-md'
				: 'rounded-full border-cocoa-milk/20 px-3 py-1 text-xs font-bold hover:border-cocoa-milk/40'}"
		>
			<svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"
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
			{pending
				? 'Redirecting to Google…'
				: block
					? 'Sign up free with Google'
					: 'Continue with Google'}
		</button>
		{#if emailHref}
			<a
				href={emailHref}
				target={newTab ? '_blank' : undefined}
				onclick={() => onEmailClick?.()}
				class="text-xs font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
			>
				or use email
			</a>
		{/if}
	</div>
	<!-- Custom box, as on the register page: the native one shows as a bright
	     system square in dark mode. The input stays a real (sr-only) checkbox. -->
	<label
		class="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-cocoa-milk/70 {block
			? 'justify-center'
			: ''}"
	>
		<input type="checkbox" bind:checked={optOut} class="peer sr-only" />
		<span
			aria-hidden="true"
			class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[5px] border transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-mochi-pink/40 {optOut
				? 'border-transparent bg-mochi-pink'
				: 'border-cocoa-milk/30'}"
		>
			<svg
				class="h-2 w-2 text-white transition-transform duration-150 {optOut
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
		Don't email me offers or product news
	</label>
</div>
