<!--
  "Need to X as well?" nudge on the solution pages: one example Magic Flow
  prompt that goes past what the page's fixed tool does, linking to /flow with
  that prompt already in the compose bar (/flow reads ?prompt=).

  It used to link to /auth/register, which /flow does not need: over 60 days to
  2026-12-10 hif-to-jpg sent 29 people there and 1 signed up. Each prompt must be
  something the image parser actually handles, and must not undercut the page
  (no server-side suggestion on a page that promises files stay on the device).
-->
<script lang="ts">
	import { page } from '$app/state';
	import { posthog } from '$lib/analytics';

	let {
		heading,
		prompt,
		class: klass = 'mt-20 mb-20'
	}: {
		heading: string;
		/** Example request, shown in quotes and pre-filled on /flow. */
		prompt: string;
		class?: string;
	} = $props();

	const href = $derived(`/flow?prompt=${encodeURIComponent(prompt)}`);

	function track() {
		posthog.capture('flow_cta_clicked', { page: page.url.pathname, prompt });
	}
</script>

<section class="mx-auto max-w-2xl {klass}">
	<div class="liquid-glass flex flex-col items-center gap-5 rounded-[2rem] px-7 py-6 sm:flex-row">
		<div
			class="callout-badge flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFD6E5] to-mochi-pink/20"
		>
			<svg
				aria-hidden="true"
				class="h-6 w-6 text-mochi-pink"
				fill="none"
				stroke="currentColor"
				viewBox="0 0 24 24"
				stroke-width="2"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z"
				/>
			</svg>
		</div>
		<div class="flex-1 text-center sm:text-left">
			<p class="text-base leading-snug font-black text-cocoa-ink">{heading}</p>
			<p class="mt-1 text-sm leading-relaxed text-cocoa-deep/70">
				In the Mochify web app you can type a request such as <span
					class="font-semibold text-cocoa-deep">"{prompt}"</span
				> and Magic Flow does the rest.
			</p>
		</div>
		<a
			{href}
			onclick={track}
			class="flex-shrink-0 rounded-2xl bg-mochi-pink px-5 py-2.5 text-sm font-black whitespace-nowrap text-white shadow-sm transition-all hover:bg-mochi-pink-hot hover:shadow-md active:scale-95"
		>
			Try it free
		</a>
	</div>
</section>

<style>
	.liquid-glass {
		background: linear-gradient(135deg, rgba(255, 255, 255, 0.4) 0%, rgba(255, 255, 255, 0.1) 100%);
		backdrop-filter: blur(24px);
		-webkit-backdrop-filter: blur(24px);
		border: 1px solid rgba(255, 255, 255, 0.4);
		box-shadow:
			0 8px 32px 0 rgba(240, 98, 146, 0.15),
			inset 0 1px 0 0 rgba(255, 255, 255, 0.6),
			inset 0 -1px 0 0 rgba(255, 255, 255, 0.1);
	}

	/* Dark-mode trial: white glass turns to grey haze on a dark page, so the
	   callout takes the step cards' warm surface and a rose hairline. */
	:global(html[data-theme='dark'] .theme-root) .liquid-glass {
		background: linear-gradient(135deg, #2a1e22, #211a1c);
		border-color: rgba(244, 114, 155, 0.25);
		box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.25);
	}
	:global(html[data-theme='dark'] .theme-root) .callout-badge {
		background-image: none;
		background-color: rgba(244, 114, 155, 0.14);
	}
</style>
