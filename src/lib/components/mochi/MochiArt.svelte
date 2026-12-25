<script lang="ts">
	// The mascot, one pose at a time. Static and decorative: for the interactive
	// 404 mochi (pointer-following eyes, tap to squish) see Mochi.svelte, which
	// draws the same body.
	//
	// Motion is CSS keyframes on the <svg> element's own transform, never on the
	// filtered groups inside it: a transform on the outer box is composited,
	// while one inside the SVG re-runs the blur filters every frame. Only the
	// sparkles and the sweat drop animate inside, and neither is filtered.
	//
	// The box is a fixed width x MOCHI_RATIO width, so nothing around it shifts while it
	// loads (see LazyMochi) or moves; overflow is visible so squash and sparkles
	// can spill past it without being clipped or taking up space.

	import MochiBody from './MochiBody.svelte';
	import { MOCHI_RATIO, mochiWidth, type MochiPose, type MochiSize } from './pose';

	let {
		pose = 'idle',
		size = 'md',
		label,
		class: className = ''
	}: {
		pose?: MochiPose;
		size?: MochiSize;
		/** Only when the mascot itself carries meaning; otherwise it is aria-hidden. */
		label?: string;
		class?: string;
	} = $props();

	const uid = $props.id();
	const w = $derived(mochiWidth(size));
	const h = $derived(Math.round(w * MOCHI_RATIO));
	const lite = $derived(w < 64);

	const INK = '#4A2C2C';
	// Closed, happy eyes (^ ^), shared by done and celebrate.
	const HAPPY_EYES = ['M67 111 Q76 99 85 111', 'M115 111 Q124 99 133 111'];
	// Crisp cross eyes (x x) for dizzy at small sizes (`lite`), where a 4-arc
	// spiral smears into a dark dot.
	const CROSS_EYES = [
		'M68 100 L84 116',
		'M84 100 L68 116',
		'M116 100 L132 116',
		'M132 100 L116 116'
	];
	const OPEN_SMILE = 'M89 122 Q100 124 111 122 Q109 137 100 137 Q91 137 89 122 Z';
	const SPARKLE = 'M0 -8 Q1.2 -1.2 8 0 Q1.2 1.2 0 8 Q-1.2 1.2 -8 0 Q-1.2 -1.2 0 -8 Z';
	const SPARKLES = [
		{ x: 28, y: 44, s: 1.1, d: 0, c: '#FFC107' },
		{ x: 178, y: 40, s: 0.9, d: 0.5, c: '#F06292' },
		{ x: 190, y: 108, s: 0.7, d: 1, c: '#FFC107' },
		{ x: 8, y: 104, s: 0.7, d: 1.4, c: '#F06292' },
		{ x: 104, y: 18, s: 0.8, d: 0.8, c: '#FFC107' }
	];
	// A spiral from the centre outwards, for full-size dizzy eyes.
	const spiral = (cx: number, cy: number) =>
		`M${cx} ${cy} a2.5 2.5 0 0 1 4 2.5 a5.5 5.5 0 0 1 -8.5 3 a8.5 8.5 0 0 1 -1.5 -12.5 a11 11 0 0 1 16.5 1.5`;
</script>

<span
	class="mochi-art pose-{pose} relative inline-block shrink-0 align-middle {className}"
	style="width:{w}px;height:{h}px"
	role={label ? 'img' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
>
	<!-- Separate floor shadow: stays grounded when the mochi bounces up or
	     wobbles, and uses a CSS radial gradient instead of an SVG blur filter. -->
	<span class="shadow" aria-hidden="true"></span>

	<svg
		viewBox="0 40 200 140"
		width={w}
		height={h}
		overflow="visible"
		class="relative block overflow-visible"
	>
		<MochiBody {uid} {lite} />

		<g stroke={INK} stroke-linecap="round" fill="none">
			{#if pose === 'idle' || pose === 'squish'}
				<g class={pose === 'idle' ? 'blink' : undefined} stroke="none">
					<ellipse
						cx="76"
						cy="108"
						rx={lite ? 8 : 7}
						ry={pose === 'squish' && lite ? 8.5 : lite ? 10 : 9}
						fill={INK}
					/>
					<ellipse
						cx="124"
						cy="108"
						rx={lite ? 8 : 7}
						ry={pose === 'squish' && lite ? 8.5 : lite ? 10 : 9}
						fill={INK}
					/>
					<circle cx="73.5" cy="104.5" r={lite ? 2.7 : 2.4} fill="#FFFFFF" />
					<circle cx="121.5" cy="104.5" r={lite ? 2.7 : 2.4} fill="#FFFFFF" />
				</g>
				{#if pose === 'idle'}
					<path d="M93 125 Q100 131 107 125" stroke-width={lite ? 4.6 : 3.2} />
				{:else}
					<!-- Concentrating: a round "o" while it works, slightly larger at
					     small sizes so squish reads clearly apart from idle. -->
					<ellipse
						cx="100"
						cy="128"
						rx={lite ? 6.2 : 4.5}
						ry={lite ? 6.8 : 5}
						fill={INK}
						stroke="none"
					/>
				{/if}
			{:else if pose === 'done' || pose === 'celebrate'}
				{#each HAPPY_EYES as d (d)}<path {d} stroke-width={lite ? 5.8 : 4.2} />{/each}
				<path d={OPEN_SMILE} fill={INK} stroke="none" />
				<path
					d="M95 132 Q100 129 105 132 Q103 135.5 100 135.5 Q97 135.5 95 132 Z"
					fill="#F48FB1"
					stroke="none"
				/>
			{:else if pose === 'sheepish'}
				<!-- Eyes slide off to one side: caught out, not upset. -->
				<g stroke="none">
					<ellipse cx="70" cy="107" rx={lite ? 7.5 : 6.5} ry={lite ? 9.5 : 8.5} fill={INK} />
					<ellipse cx="118" cy="107" rx={lite ? 7.5 : 6.5} ry={lite ? 9.5 : 8.5} fill={INK} />
					<circle cx="67.5" cy="103.5" r={lite ? 2.5 : 2.2} fill="#FFFFFF" />
					<circle cx="115.5" cy="103.5" r={lite ? 2.5 : 2.2} fill="#FFFFFF" />
				</g>
				<path d="M91 127 Q95.5 123.5 100 127 Q104.5 130.5 109 127" stroke-width={lite ? 4.8 : 3} />
			{:else if pose === 'dizzy'}
				{#if lite}
					{#each CROSS_EYES as d (d)}<path {d} stroke-width="6.5" />{/each}
				{:else}
					<path d={spiral(76, 107)} stroke-width="3.4" />
					<path d={spiral(124, 107)} stroke-width="3.4" />
				{/if}
				<path d="M88 131 Q94 126 100 131 Q106 136 112 131" stroke-width={lite ? 4.8 : 3} />
			{/if}
		</g>

		{#if pose === 'sheepish'}
			<g transform={lite ? 'translate(158 80) scale(1.22) translate(-158 -80)' : undefined}>
				<g class="drop">
					<path
						d="M160 70 C164 77 167 81 167 85 A7 7 0 0 1 153 85 C153 81 156 77 160 70 Z"
						fill="#9ED8F5"
					/>
					<ellipse cx="157.5" cy="84" rx="1.6" ry="2.6" fill="#FFFFFF" opacity="0.9" />
				</g>
			</g>
		{:else if pose === 'celebrate'}
			{#each SPARKLES as sp (sp.x)}
				<path
					class="sparkle"
					style="animation-delay:{sp.d}s"
					transform="translate({sp.x} {sp.y}) scale({sp.s})"
					d={SPARKLE}
					fill={sp.c}
				/>
			{/each}
		{/if}
	</svg>
</span>

<style>
	svg {
		transform-origin: 50% 90%;
	}
	.shadow {
		position: absolute;
		left: 8%;
		right: 8%;
		bottom: 1%;
		height: 15%;
		border-radius: 50%;
		pointer-events: none;
		background: radial-gradient(closest-side, rgba(201, 132, 155, 0.32), rgba(201, 132, 155, 0));
		transform-origin: 50% 50%;
	}
	.pose-idle svg {
		animation: breathe 3.2s ease-in-out infinite;
	}
	.pose-idle .shadow {
		animation: shadow-breathe 3.2s ease-in-out infinite;
	}
	.pose-squish svg {
		animation: squish 1.05s ease-in-out infinite;
	}
	.pose-squish .shadow {
		animation: shadow-squish 1.05s ease-in-out infinite;
	}
	/* Bounce in once, then settle into gentle breathing so the mascot stays alive. */
	.pose-done svg,
	.pose-celebrate svg {
		animation:
			bounce 0.7s ease-out both,
			breathe 3.2s ease-in-out 0.7s infinite;
	}
	.pose-done .shadow,
	.pose-celebrate .shadow {
		animation:
			shadow-bounce 0.7s ease-out both,
			shadow-breathe 3.2s ease-in-out 0.7s infinite;
	}
	.pose-sheepish svg {
		animation: hunch 3.6s ease-in-out infinite;
	}
	.pose-sheepish .shadow {
		animation: shadow-hunch 3.6s ease-in-out infinite;
	}
	.pose-dizzy svg {
		animation: wobble 2.4s ease-in-out infinite;
	}
	.blink {
		transform-box: fill-box;
		transform-origin: 50% 50%;
		animation: blink 4.8s infinite;
	}
	.drop {
		animation: drip 2.6s ease-in-out infinite;
	}
	.sparkle {
		transform-box: fill-box;
		transform-origin: 50% 50%;
		animation: twinkle 1.8s ease-in-out infinite;
	}

	/* On the dark card a pink shadow reads as a smear; a plain dark one sits. */
	:global(html[data-theme='dark'] .theme-root) .shadow {
		background: radial-gradient(closest-side, rgba(0, 0, 0, 0.48), rgba(0, 0, 0, 0));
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
	@keyframes shadow-breathe {
		0%,
		100% {
			transform: scaleX(1);
		}
		50% {
			transform: scaleX(1.04);
		}
	}
	@keyframes squish {
		0%,
		100% {
			transform: scale(1, 1);
		}
		40% {
			transform: scale(1.14, 0.84);
		}
		72% {
			transform: scale(0.93, 1.08);
		}
	}
	@keyframes shadow-squish {
		0%,
		100% {
			transform: scaleX(1);
		}
		40% {
			transform: scaleX(1.14);
		}
		72% {
			transform: scaleX(0.93);
		}
	}
	@keyframes bounce {
		0% {
			transform: scale(1.18, 0.8);
			animation-timing-function: ease-out;
		}
		42% {
			transform: scale(0.92, 1.1) translateY(-7%);
			animation-timing-function: ease-in-out;
		}
		74% {
			transform: scale(1.05, 0.96);
			animation-timing-function: ease-in-out;
		}
		100% {
			transform: scale(1, 1);
		}
	}
	@keyframes shadow-bounce {
		0% {
			transform: scaleX(1.16);
			opacity: 1;
			animation-timing-function: ease-out;
		}
		42% {
			transform: scaleX(0.82);
			opacity: 0.65;
			animation-timing-function: ease-in-out;
		}
		74% {
			transform: scaleX(1.05);
			opacity: 1;
			animation-timing-function: ease-in-out;
		}
		100% {
			transform: scaleX(1);
			opacity: 1;
		}
	}
	@keyframes hunch {
		0%,
		100% {
			transform: scale(1, 1);
		}
		50% {
			transform: scale(1.02, 0.975);
		}
	}
	@keyframes shadow-hunch {
		0%,
		100% {
			transform: scaleX(1);
		}
		50% {
			transform: scaleX(1.03);
		}
	}
	@keyframes wobble {
		0%,
		100% {
			transform: rotate(0deg);
		}
		25% {
			transform: rotate(-5deg);
		}
		75% {
			transform: rotate(5deg);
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
	@keyframes drip {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(4px);
		}
	}
	@keyframes twinkle {
		0%,
		100% {
			opacity: 0.25;
			transform: scale(0.6);
		}
		50% {
			opacity: 1;
			transform: scale(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		svg,
		.shadow,
		.pose-idle svg,
		.pose-idle .shadow,
		.pose-squish svg,
		.pose-squish .shadow,
		.pose-done svg,
		.pose-done .shadow,
		.pose-celebrate svg,
		.pose-celebrate .shadow,
		.pose-sheepish svg,
		.pose-sheepish .shadow,
		.pose-dizzy svg,
		.blink,
		.drop,
		.sparkle {
			animation: none;
		}
	}
</style>
