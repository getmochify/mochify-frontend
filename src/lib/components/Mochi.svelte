<script lang="ts">
	// A mochi that breathes, blinks, watches the pointer and squishes when
	// tapped or held. Plain SVG + CSS: no animation library, nothing loaded
	// until the page that uses it is. Built for the 404 page, where it is
	// "lost", so it glances around when left alone and now and then wonders
	// aloud ("?").
	//
	// Motion lives on the outer `.body-svg` element rather than a `<g>` inside
	// it so the browser composites it instead of re-running MochiBody's blur
	// filters every frame. The floor shadow is a CSS radial gradient sibling,
	// and the "?" + seasonal props sit in an overlay SVG so they stay clear of
	// the squash.

	import type { MochiTheme } from '$lib/seasonal';
	import MochiBody from '$lib/components/mochi/MochiBody.svelte';

	let { class: className = '', theme = 'default' }: { class?: string; theme?: MochiTheme } =
		$props();

	const uid = $props.id();
	let svgEl: SVGSVGElement | undefined = $state();
	// Eye offset in SVG units, clamped so the pupils stay on the face.
	let look = $state({ x: 0, y: 0 });
	let pressing = $state(false);
	let squishMode: 'none' | 'tap' | 'release' | 'flat' = $state('none');
	let squishes = $state(0);
	let said = $state('');
	let pressedViaPointer = false;

	const LINES: Record<MochiTheme, string[]> = {
		default: [
			'Hey!',
			'That tickles',
			"I'm lost too",
			'Still not the page',
			'Squishier than a JPEG',
			"OK, I'm flat now"
		],
		diwali: [
			'Happy Diwali!',
			'Careful, the diyas!',
			"I'm lost, but festive",
			'Still not the page',
			'Brighter than a JPEG',
			"OK, I'm flat now"
		]
	};

	// One diya either side of the base, drawn over the body so a squish
	// spreads behind them rather than knocking them over.
	const DIYAS = [4, 196];
	// Gold twinkles around the head, kept clear of the "?" at (150, 40).
	const SPARKLES = [
		{ x: 38, y: 34, s: 1, d: 0 },
		{ x: 182, y: 78, s: 0.8, d: 1.1 },
		{ x: 16, y: 92, s: 0.7, d: 2.2 },
		{ x: 108, y: 22, s: 0.6, d: 1.6 }
	];

	const MAX_LOOK = 6;

	const isSquishFace = $derived(pressing || squishMode !== 'none');
	const hideHuh = $derived(Boolean(said) || pressing || squishMode !== 'none');

	$effect(() => {
		const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
		let idleTimer: ReturnType<typeof setTimeout> | undefined;
		let wanderTimer: ReturnType<typeof setInterval> | undefined;
		let rafId: number | undefined;

		// Left alone, it looks around: the lost-mochi read, and it keeps the
		// face alive on touch screens, where there is no pointer to follow.
		const wander = () => {
			look = {
				x: (Math.random() * 2 - 1) * MAX_LOOK,
				y: (Math.random() * 2 - 1) * (MAX_LOOK / 2)
			};
		};
		const startWander = () => {
			if (!wanderTimer) wanderTimer = setInterval(wander, 1600);
		};
		const stopTracking = () => {
			window.removeEventListener('pointermove', onMove);
			clearTimeout(idleTimer);
			clearInterval(wanderTimer);
			if (rafId !== undefined) cancelAnimationFrame(rafId);
			wanderTimer = undefined;
			rafId = undefined;
		};

		let pendingEvent: PointerEvent | null = null;
		const flushMove = () => {
			rafId = undefined;
			const e = pendingEvent;
			pendingEvent = null;
			if (!e || !svgEl) return;
			clearInterval(wanderTimer);
			wanderTimer = undefined;
			const r = svgEl.getBoundingClientRect();
			const dx = e.clientX - (r.left + r.width / 2);
			const dy = e.clientY - (r.top + r.height / 2);
			const dist = Math.hypot(dx, dy) || 1;
			// Eases toward the full offset over ~300px, so a pointer resting
			// near the mochi doesn't pin its eyes to the edge.
			const reach = Math.min(dist / 300, 1) * MAX_LOOK;
			look = { x: (dx / dist) * reach, y: (dy / dist) * reach * 0.6 };
			clearTimeout(idleTimer);
			idleTimer = setTimeout(startWander, 2500);
		};

		const onMove = (e: PointerEvent) => {
			pendingEvent = e;
			if (rafId === undefined) rafId = requestAnimationFrame(flushMove);
		};

		const syncMotion = () => {
			stopTracking();
			if (mq.matches) {
				// Keep eyes still under reduced motion rather than teleporting.
				look = { x: 0, y: 0 };
				return;
			}
			startWander();
			window.addEventListener('pointermove', onMove, { passive: true });
		};

		syncMotion();
		mq.addEventListener('change', syncMotion);
		return () => {
			mq.removeEventListener('change', syncMotion);
			stopTracking();
		};
	});

	let squishTimer: ReturnType<typeof setTimeout>;
	let sayTimer: ReturnType<typeof setTimeout>;

	function onPointerDown(e: PointerEvent) {
		if (e.button !== 0) return;
		pressedViaPointer = true;
		squishMode = 'none';
		clearTimeout(squishTimer);
		pressing = true;
	}

	function releasePress() {
		pressing = false;
	}

	function squish() {
		const fromPress = pressedViaPointer;
		pressedViaPointer = false;
		pressing = false;

		const lines = LINES[theme];
		const idx = squishes % lines.length;
		const isFlatLine = idx === lines.length - 1;
		const nextMode = isFlatLine ? 'flat' : fromPress ? 'release' : 'tap';
		const duration = isFlatLine ? 1450 : fromPress ? 520 : 650;

		// Restart keyframes on a rapid second tap by dropping the class for a frame.
		squishMode = 'none';
		requestAnimationFrame(() => (squishMode = nextMode));
		clearTimeout(squishTimer);
		squishTimer = setTimeout(() => (squishMode = 'none'), duration);

		said = lines[idx];
		squishes += 1;
		clearTimeout(sayTimer);
		sayTimer = setTimeout(() => (said = ''), isFlatLine ? 2200 : 1800);
	}
</script>

<div class="mochi relative inline-block select-none {className}">
	{#if said}
		{#key squishes}
			<span class="bubble" role="status">{said}</span>
		{/key}
	{/if}

	<button
		type="button"
		onpointerdown={onPointerDown}
		onpointerup={releasePress}
		onpointercancel={releasePress}
		onpointerleave={releasePress}
		onclick={squish}
		aria-label="Squish the mochi"
		class="mochi-btn relative block w-full cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mochi-pink"
	>
		<!-- Floor shadow tracks the body horizontally without an SVG blur filter. -->
		<span
			class={[
				'shadow',
				pressing && 'pressing',
				squishMode === 'tap' && 'squish',
				squishMode === 'release' && 'release',
				squishMode === 'flat' && 'flat'
			]}
			aria-hidden="true"
		></span>

		<!-- overflow visible: the squish spreads the body to ~135% of its width,
		     past the viewBox edges, and an SVG clips to its viewport by default. -->
		<svg
			bind:this={svgEl}
			viewBox="0 0 200 180"
			overflow="visible"
			class={[
				'body-svg relative block h-auto w-full overflow-visible',
				pressing && 'pressing',
				squishMode === 'tap' && 'squish',
				squishMode === 'release' && 'release',
				squishMode === 'flat' && 'flat'
			]}
			aria-hidden="true"
		>
			<!-- Body, shading, sheen and blush: shared with every pose. -->
			<MochiBody {uid} blushShift={{ x: look.x * 0.2, y: look.y * 0.2 }} />

			{#if isSquishFace}
				<!-- >< eyes while held or squished -->
				<g stroke="#4A2C2C" stroke-width="4" stroke-linecap="round" fill="none">
					<path d="M70 102 L80 109 L70 116" />
					<path d="M130 102 L120 109 L130 116" />
				</g>
				<ellipse cx="100" cy="128" rx="6" ry="7" fill="#4A2C2C" />
			{:else}
				<g class="eyes" style="transform: translate({look.x}px, {look.y}px)">
					<g class="blink">
						<ellipse cx="76" cy="108" rx="7" ry="9" fill="#4A2C2C" />
						<ellipse cx="124" cy="108" rx="7" ry="9" fill="#4A2C2C" />
						<circle cx="73.5" cy="104.5" r="2.4" fill="#FFFFFF" />
						<circle cx="121.5" cy="104.5" r="2.4" fill="#FFFFFF" />
					</g>
				</g>
				<path
					class="mouth"
					style="transform: translate({look.x * 0.35}px, {look.y * 0.35}px)"
					d="M93 125 Q100 131 107 125"
					stroke="#4A2C2C"
					stroke-width="3.2"
					stroke-linecap="round"
					fill="none"
				/>
			{/if}
		</svg>

		<!-- Overlay SVG for "?" and seasonal props so they never stretch with the body. -->
		<svg
			viewBox="0 0 200 180"
			overflow="visible"
			class="pointer-events-none absolute inset-0 block h-auto w-full overflow-visible"
			aria-hidden="true"
		>
			<text
				class={['huh', hideHuh && 'hidden-huh']}
				x="150"
				y="40"
				font-size="26"
				font-weight="900"
				font-family="'Outfit Variable', Outfit, sans-serif"
				fill="#F06292"
			>
				?
			</text>

			{#if theme === 'diwali'}
				<defs>
					<radialGradient id="{uid}-diya-glow" cx="50%" cy="50%" r="50%">
						<stop offset="0%" stop-color="#FFD54F" stop-opacity="0.55" />
						<stop offset="100%" stop-color="#FFD54F" stop-opacity="0" />
					</radialGradient>
				</defs>
				{#each SPARKLES as sp (sp.x)}
					<path
						class="sparkle"
						style="animation-delay: {sp.d}s"
						transform="translate({sp.x} {sp.y}) scale({sp.s})"
						d="M0 -8 Q1.2 -1.2 8 0 Q1.2 1.2 0 8 Q-1.2 1.2 -8 0 Q-1.2 -1.2 0 -8 Z"
						fill="#FFC107"
					/>
				{/each}
				{#each DIYAS as x, i (x)}
					<g transform="translate({x} 160)">
						<circle cx="0" cy="-14" r="20" fill="url(#{uid}-diya-glow)" />
						<!-- Clay bowl with a painted rim and dots. -->
						<path d="M-15 -2 Q0 -5 15 -2 Q12 10 0 10 Q-12 10 -15 -2 Z" fill="#C1652F" />
						<ellipse cx="0" cy="-2" rx="15" ry="3" fill="#E08A4A" />
						<circle cx="-7" cy="4" r="1.4" fill="#FFD54F" />
						<circle cx="0" cy="5.5" r="1.4" fill="#FFD54F" />
						<circle cx="7" cy="4" r="1.4" fill="#FFD54F" />
						<g class="flame" style="animation-delay: {i * 0.37}s">
							<path d="M0 -3 C-6 -9 -3 -17 0 -25 C3 -17 6 -9 0 -3 Z" fill="#FFA000" />
							<path d="M0 -4 C-3 -8 -1.5 -12 0 -16 C1.5 -12 3 -8 0 -4 Z" fill="#FFF3C4" />
						</g>
					</g>
				{/each}
			{/if}
		</svg>
	</button>
</div>

<style>
	.body-svg {
		transform-origin: 50% 92%;
		animation: breathe 3.2s ease-in-out infinite;
		transition: transform 0.14s ease-out;
	}
	/* Subtle hover perk-up telegraphs that the mochi is squishable. */
	@media (hover: hover) {
		.mochi-btn:hover .body-svg:not(.pressing):not(.squish):not(.release):not(.flat) {
			animation: hover-perk 2.6s ease-in-out infinite;
		}
		.mochi-btn:hover .body-svg :global(.blush ellipse) {
			opacity: 0.78;
		}
	}
	.body-svg.pressing {
		animation: none;
		transform: scale(1.24, 0.7);
	}
	.body-svg.squish {
		animation: squish 0.65s ease-out;
	}
	.body-svg.release {
		animation: squish-release 0.52s ease-out;
	}
	.body-svg.flat {
		animation: squish-flat 1.45s ease-out;
	}

	.shadow {
		position: absolute;
		left: 10%;
		right: 10%;
		bottom: 3.5%;
		height: 11%;
		border-radius: 50%;
		pointer-events: none;
		background: radial-gradient(closest-side, rgba(201, 132, 155, 0.32), rgba(201, 132, 155, 0));
		transform-origin: 50% 50%;
		animation: shadow 3.2s ease-in-out infinite;
		transition: transform 0.14s ease-out;
	}
	.shadow.pressing {
		animation: none;
		transform: scaleX(1.24);
	}
	.shadow.squish {
		animation: shadow-squish 0.65s ease-out;
	}
	.shadow.release {
		animation: shadow-release 0.52s ease-out;
	}
	.shadow.flat {
		animation: shadow-flat 1.45s ease-out;
	}

	.eyes,
	.mouth,
	.body-svg :global(.blush) {
		transition: transform 0.35s cubic-bezier(0.3, 1.3, 0.5, 1);
	}
	.body-svg :global(.blush ellipse) {
		transition: opacity 0.2s ease-out;
	}
	.blink {
		transform-box: fill-box;
		transform-origin: 50% 50%;
		animation: blink 4.6s infinite;
	}
	.flame {
		transform-box: fill-box;
		transform-origin: 50% 100%;
		animation: flicker 1.4s ease-in-out infinite;
	}
	.sparkle {
		transform-box: fill-box;
		transform-origin: 50% 50%;
		opacity: 0;
		animation: twinkle 3.3s ease-in-out infinite;
	}
	.huh {
		opacity: 0;
		animation: huh 7s ease-out infinite;
		animation-delay: 2s;
	}
	.huh.hidden-huh {
		animation: none;
		opacity: 0;
	}

	.bubble {
		position: absolute;
		bottom: calc(100% - 14px);
		left: 50%;
		z-index: 10;
		transform: translateX(-50%);
		white-space: nowrap;
		border-radius: 1rem;
		border: 1px solid #fce4ec;
		background: #fff;
		padding: 0.35rem 0.85rem;
		font-size: 0.8rem;
		font-weight: 800;
		color: #be185d;
		box-shadow: 0 4px 14px rgba(240, 98, 146, 0.15);
		animation: pop 0.28s cubic-bezier(0.3, 1.45, 0.5, 1);
	}
	.bubble::after {
		content: '';
		position: absolute;
		left: 50%;
		top: calc(100% - 5px);
		width: 10px;
		height: 10px;
		transform: translateX(-50%) rotate(45deg);
		border-right: 1px solid #fce4ec;
		border-bottom: 1px solid #fce4ec;
		background: #fff;
	}

	/* On the dark card a pink shadow reads as a smear (as in MochiArt). */
	:global(html[data-theme='dark'] .theme-root) .shadow {
		background: radial-gradient(closest-side, rgba(0, 0, 0, 0.48), rgba(0, 0, 0, 0));
	}

	/* The bubble is white on white in light mode; on the dark card it takes the
	   card's colour so it reads as the same surface. */
	:global(html[data-theme='dark'] .theme-root) .bubble {
		border-color: rgba(240, 98, 146, 0.25);
		background: #2a2124;
		color: #f48fb1;
		box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
	}
	:global(html[data-theme='dark'] .theme-root) .bubble::after {
		border-right-color: rgba(240, 98, 146, 0.25);
		border-bottom-color: rgba(240, 98, 146, 0.25);
		background: #2a2124;
	}

	@keyframes breathe {
		0%,
		100% {
			transform: scale(1, 1);
		}
		50% {
			transform: scale(1.03, 0.97);
		}
	}
	@keyframes hover-perk {
		0%,
		100% {
			transform: scale(1.02, 1.02);
		}
		50% {
			transform: scale(1.05, 0.985);
		}
	}
	@keyframes shadow {
		0%,
		100% {
			transform: scaleX(1);
		}
		50% {
			transform: scaleX(1.04);
		}
	}
	/* Tracks the body's squish keyframes horizontally. */
	@keyframes shadow-squish {
		0% {
			transform: scaleX(1);
			animation-timing-function: ease-out;
		}
		24% {
			transform: scaleX(1.3);
			animation-timing-function: ease-in-out;
		}
		56% {
			transform: scaleX(0.9);
			animation-timing-function: ease-in-out;
		}
		80% {
			transform: scaleX(1.04);
			animation-timing-function: ease-in-out;
		}
		100% {
			transform: scaleX(1);
		}
	}
	@keyframes shadow-release {
		0% {
			transform: scaleX(1.24);
			animation-timing-function: ease-out;
		}
		42% {
			transform: scaleX(0.9);
			animation-timing-function: ease-in-out;
		}
		74% {
			transform: scaleX(1.05);
			animation-timing-function: ease-in-out;
		}
		100% {
			transform: scaleX(1);
		}
	}
	@keyframes shadow-flat {
		0% {
			transform: scaleX(1.22);
			animation-timing-function: ease-out;
		}
		16%,
		56% {
			transform: scaleX(1.36);
			animation-timing-function: ease-in-out;
		}
		84% {
			transform: scaleX(0.97);
			animation-timing-function: ease-in-out;
		}
		100% {
			transform: scaleX(1);
		}
	}
	@keyframes squish {
		0% {
			transform: scale(1, 1);
			animation-timing-function: ease-out;
		}
		24% {
			transform: scale(1.3, 0.65);
			animation-timing-function: ease-in-out;
		}
		56% {
			transform: scale(0.9, 1.12);
			animation-timing-function: ease-in-out;
		}
		80% {
			transform: scale(1.04, 0.96);
			animation-timing-function: ease-in-out;
		}
		100% {
			transform: scale(1, 1);
		}
	}
	/* Rebound starting from the pointer-held compressed pose, so there is no snap. */
	@keyframes squish-release {
		0% {
			transform: scale(1.24, 0.7);
			animation-timing-function: ease-out;
		}
		42% {
			transform: scale(0.9, 1.12);
			animation-timing-function: ease-in-out;
		}
		74% {
			transform: scale(1.05, 0.95);
			animation-timing-function: ease-in-out;
		}
		100% {
			transform: scale(1, 1);
		}
	}
	/* Line 6 ("OK, I'm flat now"): pancake briefly, then puff back up. */
	@keyframes squish-flat {
		0% {
			transform: scale(1.22, 0.72);
			animation-timing-function: ease-out;
		}
		16%,
		56% {
			transform: scale(1.36, 0.52);
			animation-timing-function: ease-in-out;
		}
		84% {
			transform: scale(0.97, 1.05);
			animation-timing-function: ease-in-out;
		}
		100% {
			transform: scale(1, 1);
		}
	}
	@keyframes flicker {
		0%,
		100% {
			transform: scale(1, 1) rotate(0deg);
		}
		30% {
			transform: scale(0.92, 1.08) rotate(-3deg);
		}
		60% {
			transform: scale(1.05, 0.94) rotate(2deg);
		}
	}
	@keyframes twinkle {
		0%,
		100% {
			opacity: 0;
			transform: scale(0.4);
		}
		50% {
			opacity: 1;
			transform: scale(1);
		}
	}
	@keyframes blink {
		0%,
		92%,
		100% {
			transform: scaleY(1);
		}
		95% {
			transform: scaleY(0.1);
		}
	}
	@keyframes huh {
		0%,
		70% {
			opacity: 0;
			transform: translateY(6px);
		}
		76%,
		90% {
			opacity: 1;
			transform: translateY(0);
		}
		100% {
			opacity: 0;
			transform: translateY(-6px);
		}
	}
	@keyframes pop {
		from {
			transform: translateX(-50%) scale(0.6);
			opacity: 0;
		}
		to {
			transform: translateX(-50%) scale(1);
			opacity: 1;
		}
	}

	/* Still: no breathing, blinking or squash. A tap still changes the face and
	   the bubble still speaks, so the interaction isn't lost. */
	@media (prefers-reduced-motion: reduce) {
		.body-svg,
		.body-svg.squish,
		.body-svg.release,
		.body-svg.flat,
		.mochi-btn:hover .body-svg,
		.shadow,
		.shadow.squish,
		.shadow.release,
		.shadow.flat,
		.blink,
		.huh,
		.bubble,
		.flame {
			animation: none;
		}
		.body-svg.pressing,
		.shadow.pressing {
			transform: none;
		}
		/* Still sparkles, rather than none: they start invisible. */
		.sparkle {
			animation: none;
			opacity: 0.8;
		}
		.body-svg,
		.shadow,
		.eyes,
		.mouth,
		.body-svg :global(.blush),
		.body-svg :global(.blush ellipse) {
			transition: none;
		}
	}
</style>
