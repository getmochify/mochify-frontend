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
	const OPEN_SMILE = 'M89 122 Q100 124 111 122 Q109 137 100 137 Q91 137 89 122 Z';
	const SPARKLE = 'M0 -8 Q1.2 -1.2 8 0 Q1.2 1.2 0 8 Q-1.2 1.2 -8 0 Q-1.2 -1.2 0 -8 Z';
	const SPARKLES = [
		{ x: 28, y: 44, s: 1.1, d: 0, c: '#FFC107' },
		{ x: 178, y: 40, s: 0.9, d: 0.5, c: '#F06292' },
		{ x: 190, y: 108, s: 0.7, d: 1, c: '#FFC107' },
		{ x: 8, y: 104, s: 0.7, d: 1.4, c: '#F06292' },
		{ x: 104, y: 18, s: 0.8, d: 0.8, c: '#FFC107' }
	];
	// A spiral from the centre outwards, for dizzy eyes.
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
	<svg
		viewBox="0 40 200 140"
		width={w}
		height={h}
		overflow="visible"
		class="block overflow-visible"
	>
		<ellipse
			class="shadow"
			cx="100"
			cy="167"
			rx="78"
			ry="8"
			fill="#C9849B"
			opacity="0.25"
			filter={lite ? undefined : `url(#${uid}-b5)`}
		/>

		<MochiBody {uid} {lite} />

		<g stroke={INK} stroke-linecap="round" fill="none">
			{#if pose === 'idle' || pose === 'squish'}
				<g stroke="none">
					<ellipse cx="76" cy="108" rx="7" ry="9" fill={INK} />
					<ellipse cx="124" cy="108" rx="7" ry="9" fill={INK} />
					<circle cx="78.5" cy="104.5" r="2.4" fill="#FFFFFF" />
					<circle cx="126.5" cy="104.5" r="2.4" fill="#FFFFFF" />
				</g>
				{#if pose === 'idle'}
					<path d="M93 125 Q100 131 107 125" stroke-width="3.2" />
				{:else}
					<!-- Concentrating: a small round "o" while it works. -->
					<ellipse cx="100" cy="128" rx="4" ry="4.5" fill={INK} stroke="none" />
				{/if}
			{:else if pose === 'done' || pose === 'celebrate'}
				{#each HAPPY_EYES as d (d)}<path {d} stroke-width="4.2" />{/each}
				<path d={OPEN_SMILE} fill={INK} stroke="none" />
				<path
					d="M95 132 Q100 129 105 132 Q103 135.5 100 135.5 Q97 135.5 95 132 Z"
					fill="#F48FB1"
					stroke="none"
				/>
			{:else if pose === 'sheepish'}
				<!-- Eyes slide off to one side: caught out, not upset. -->
				<g stroke="none">
					<ellipse cx="70" cy="107" rx="6.5" ry="8.5" fill={INK} />
					<ellipse cx="118" cy="107" rx="6.5" ry="8.5" fill={INK} />
					<circle cx="67.5" cy="103.5" r="2.2" fill="#FFFFFF" />
					<circle cx="115.5" cy="103.5" r="2.2" fill="#FFFFFF" />
				</g>
				<path d="M91 127 Q95.5 123.5 100 127 Q104.5 130.5 109 127" stroke-width="3" />
			{:else if pose === 'dizzy'}
				<path d={spiral(76, 107)} stroke-width="3.4" />
				<path d={spiral(124, 107)} stroke-width="3.4" />
				<path d="M88 131 Q94 126 100 131 Q106 136 112 131" stroke-width="3" />
			{/if}
		</g>

		{#if pose === 'sheepish'}
			<g class="drop">
				<path
					d="M160 70 C164 77 167 81 167 85 A7 7 0 0 1 153 85 C153 81 156 77 160 70 Z"
					fill="#9ED8F5"
				/>
				<ellipse cx="157.5" cy="84" rx="1.6" ry="2.6" fill="#FFFFFF" opacity="0.9" />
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
	.pose-idle svg {
		animation: breathe 3.2s ease-in-out infinite;
	}
	.pose-squish svg {
		animation: squish 1.1s ease-in-out infinite;
	}
	.pose-done svg,
	.pose-celebrate svg {
		animation: bounce 0.7s cubic-bezier(0.3, 1.6, 0.5, 1) both;
	}
	.pose-dizzy svg {
		animation: wobble 2.4s ease-in-out infinite;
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
		fill: #000;
		opacity: 0.4;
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
	@keyframes squish {
		0%,
		100% {
			transform: scale(1, 1);
		}
		40% {
			transform: scale(1.1, 0.88);
		}
		70% {
			transform: scale(0.96, 1.05);
		}
	}
	@keyframes bounce {
		0% {
			transform: scale(1.18, 0.8);
		}
		45% {
			transform: scale(0.92, 1.1) translateY(-6%);
		}
		75% {
			transform: scale(1.04, 0.97);
		}
		100% {
			transform: scale(1, 1);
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
		.pose-idle svg,
		.pose-squish svg,
		.pose-done svg,
		.pose-celebrate svg,
		.pose-dizzy svg,
		.drop,
		.sparkle {
			animation: none;
		}
	}
</style>
