<script lang="ts">
	// Two versions of one picture in the same frame, split by a divider. `width`
	// and `height` are the after image's pixels; the before image is stretched to
	// match, so a 2x result lines up with its source. Fit drags the divider from
	// anywhere; zoomed in, dragging the picture moves it instead.
	let {
		before,
		after,
		width,
		height,
		beforeLabel = 'Before',
		afterLabel = 'After'
	}: {
		before: string;
		after: string;
		width: number;
		height: number;
		beforeLabel?: string;
		afterLabel?: string;
	} = $props();

	let frameW = $state(0);
	let split = $state(50);
	let picked = $state<'fit' | 1 | 2 | null>(null);
	// Where the picture's centre sits, in its own pixels; null is the middle.
	let centre = $state<{ x: number; y: number } | null>(null);
	let drag: { kind: 'split' | 'pan'; x: number; y: number; cx: number; cy: number } | null =
		$state(null);
	let frameEl: HTMLDivElement | null = $state(null);

	const frameH = $derived(
		Math.round(Math.min(Math.max((frameW * height) / width, 220), 520, frameW * 1.2))
	);
	const fitScale = $derived(Math.min(frameW / width, frameH / height, 1));
	// Shrunk to fit, a subtle change is invisible, so open at full size instead.
	const zoom = $derived(picked ?? (fitScale < 1 ? 1 : 'fit'));
	const scale = $derived(zoom === 'fit' ? fitScale : zoom);

	// Keep the picture covering the frame, or centred when it is smaller.
	const clampAxis = (c: number, size: number, frame: number) => {
		const half = frame / 2 / scale;
		return size <= half * 2 ? size / 2 : Math.min(Math.max(c, half), size - half);
	};
	const cx = $derived(clampAxis(centre?.x ?? width / 2, width, frameW));
	const cy = $derived(clampAxis(centre?.y ?? height / 2, height, frameH));
	const box = $derived(
		`width:${width * scale}px;height:${height * scale}px;left:${frameW / 2 - cx * scale}px;top:${frameH / 2 - cy * scale}px`
	);
	const canPan = $derived(
		zoom !== 'fit' && (width * scale > frameW + 1 || height * scale > frameH + 1)
	);

	function setSplit(clientX: number) {
		const r = frameEl?.getBoundingClientRect();
		if (r?.width) split = Math.min(Math.max(((clientX - r.left) / r.width) * 100, 0), 100);
	}

	function down(e: PointerEvent, kind: 'split' | 'pan') {
		if (e.button !== 0) return;
		e.stopPropagation();
		frameEl?.setPointerCapture(e.pointerId);
		drag = { kind, x: e.clientX, y: e.clientY, cx, cy };
		if (kind === 'split') setSplit(e.clientX);
	}

	function move(e: PointerEvent) {
		if (!drag) return;
		if (drag.kind === 'split') setSplit(e.clientX);
		else
			centre = {
				x: clampAxis(drag.cx - (e.clientX - drag.x) / scale, width, frameW),
				y: clampAxis(drag.cy - (e.clientY - drag.y) / scale, height, frameH)
			};
	}

	function onKey(e: KeyboardEvent) {
		const step = e.shiftKey ? 10 : 2;
		if (e.key === 'ArrowLeft') split = Math.max(split - step, 0);
		else if (e.key === 'ArrowRight') split = Math.min(split + step, 100);
		else if (e.key === 'Home') split = 0;
		else if (e.key === 'End') split = 100;
		else return;
		e.preventDefault();
	}
</script>

<div bind:clientWidth={frameW}>
	<div
		bind:this={frameEl}
		class="relative overflow-hidden rounded-2xl border border-pink-50 bg-mochi-bg select-none {canPan
			? 'cursor-grab touch-none active:cursor-grabbing'
			: 'cursor-ew-resize touch-pan-y'}"
		style="height:{frameH}px"
		onpointerdown={(e) => down(e, canPan ? 'pan' : 'split')}
		onpointermove={move}
		onpointerup={() => (drag = null)}
		onpointercancel={() => (drag = null)}
		role="presentation"
	>
		{#if frameW}
			<img
				src={before}
				alt={beforeLabel}
				draggable="false"
				class="absolute max-w-none"
				style={box}
			/>
			<div class="absolute inset-0 bg-mochi-bg" style="clip-path:inset(0 0 0 {split}%)">
				<img
					src={after}
					alt={afterLabel}
					draggable="false"
					class="absolute max-w-none"
					style={box}
				/>
			</div>
			<span
				class="pointer-events-none absolute top-3 left-3 rounded-lg bg-cocoa-night/75 px-2 py-1 text-xs font-bold text-white"
			>
				{beforeLabel}
			</span>
			<span
				class="pointer-events-none absolute top-3 right-3 rounded-lg bg-cocoa-night/75 px-2 py-1 text-xs font-bold text-white"
			>
				{afterLabel}
			</span>
			<div
				role="slider"
				tabindex="0"
				aria-label="Before and after divider"
				aria-valuemin="0"
				aria-valuemax="100"
				aria-valuenow={Math.round(split)}
				aria-valuetext="{Math.round(split)}% before"
				class="group absolute inset-y-0 -ml-5 w-10 cursor-ew-resize touch-none outline-none"
				style="left:{split}%"
				onpointerdown={(e) => down(e, 'split')}
				onkeydown={onKey}
			>
				<span class="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-mochi-pink"></span>
				<span
					class="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-mochi-pink text-white shadow-md group-focus-visible:ring-4 group-focus-visible:ring-mochi-pink/40"
				>
					<svg
						aria-hidden="true"
						class="h-4 w-4"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
						stroke-width="2.5"
					>
						<path stroke-linecap="round" stroke-linejoin="round" d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
					</svg>
				</span>
			</div>
		{/if}
	</div>
	<div class="mt-3 flex flex-wrap items-center gap-2">
		{#each [['fit', 'Fit'], [1, '100%'], [2, '200%']] as [value, label] (value)}
			<button
				type="button"
				aria-pressed={zoom === value}
				onclick={() => (picked = value as typeof zoom)}
				class="rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors {zoom === value
					? 'border-mochi-pink bg-mochi-blush text-cocoa-ink'
					: 'border-pink-100 text-cocoa-milk hover:border-mochi-pink'}"
			>
				{label}
			</button>
		{/each}
		<span class="text-xs text-cocoa-deep/70">
			{canPan
				? 'Drag the handle to compare, or the picture to look around.'
				: 'Drag to compare. Zoom in to see the edges.'}
		</span>
	</div>
</div>
