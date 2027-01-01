<script lang="ts">
	// One picture in, one 16:9 YouTube thumbnail out. The visitor moves the picture
	// behind a fixed frame here; core does the crop, resize and encode from the
	// original file in one /v1/squish call, so a JPG is never compressed twice.
	import { onDestroy } from 'svelte';
	import { env } from '$env/dynamic/public';
	import {
		getSessionToken,
		getPlan,
		invalidatePlanCache,
		resolveRemaining,
		type UsageResponse
	} from '$lib/user';
	import { posthog } from '$lib/analytics';
	import DayPassButton from '$lib/components/DayPassButton.svelte';
	import { dayPassEnabled, showPaidNotice, type DayPassPaidHandler } from '$lib/dayPass';
	import { formatPrice, USD_PRICES } from '$lib/currency';
	import { clientQuery } from '$lib/apiClient';
	import { withRetry } from '$lib/uploadRetry';
	import { uploadErrorMessage } from '$lib/uploadError';
	import { saveFile } from '$lib/saveFile';
	import LazyMochi, { loadMochi } from '$lib/components/mochi/LazyMochi.svelte';
	import type { MochiPose } from '$lib/components/mochi/pose';

	const API_URL = env.PUBLIC_API_URL || 'https://api.mochify.app';
	const WORKER_URL = env.PUBLIC_WORKER_URL || 'https://id.mochify.app';
	// Core's caps: PlanLimits.h for file size, Upscale.h for enlarging.
	const FREE_MAX_BYTES = 20 * 1024 * 1024;
	const PAID_MAX_BYTES = 75 * 1024 * 1024;
	const UPSCALE_MAX_PIXELS = 2_100_000;
	// YouTube's minimum width. Zooming stops here rather than offering less.
	const MIN_WIDTH = 640;
	const TWO_MB = 2_000_000;

	const TYPES: Record<string, string> = {
		jpg: 'image/jpeg',
		jpeg: 'image/jpeg',
		jfif: 'image/jpeg',
		png: 'image/png',
		webp: 'image/webp',
		avif: 'image/avif',
		heic: 'image/heic',
		heif: 'image/heif',
		hif: 'image/heif'
	};
	const sizes = [
		{ width: 3840, height: 2160, hint: '4K, recommended by YouTube' },
		{ width: 1920, height: 1080, hint: 'Full HD' },
		{ width: 1280, height: 720, hint: 'The older standard size' }
	] as const;
	const formats = [
		{ id: 'jpg', label: 'JPG', hint: 'Best for photos' },
		{ id: 'png', label: 'PNG', hint: 'Best for graphics and text' }
	] as const;

	let size = $state.raw<(typeof sizes)[number]>(sizes[0]);
	let format: (typeof formats)[number]['id'] = $state('jpg');
	let under2mb = $state(false);
	let enlarge = $state(false);
	let showTimestamp = $state(true);

	type Source = {
		file: File;
		type: string;
		/** Null when this browser cannot show the file (HEIC outside Safari). */
		url: string | null;
		width: number;
		height: number;
		transparent: boolean;
	};
	type Done = {
		blob: Blob;
		url: string;
		name: string;
		width: number;
		height: number;
		format: string;
		missed2mb: boolean;
	};
	let source = $state.raw<Source | null>(null);
	let done = $state.raw<Done | null>(null);

	// ---- Crop --------------------------------------------------------------
	// Center of the crop as a fraction of the picture, and how far in it is.
	let zoom = $state(1);
	let cx = $state(0.5);
	let cy = $state(0.5);

	const baseWidth = $derived(source ? Math.min(source.width, (source.height * 16) / 9) : 0);
	const maxZoom = $derived(Math.max(1, Math.min(8, baseWidth / MIN_WIDTH)));

	// The crop in source pixels. Always whole 16 x 9 blocks: core fits the crop
	// inside the target, so a crop one pixel off the ratio comes out at 3839 or
	// 1279 wide instead of the size on the button.
	const rect = $derived.by(() => {
		if (!source) return { x: 0, y: 0, w: 16, h: 9 };
		const n = Math.max(1, Math.floor(baseWidth / zoom / 16 + 1e-6));
		const w = n * 16;
		const h = n * 9;
		const place = (center: number, total: number, part: number) =>
			Math.min(total - part, Math.max(0, Math.round(center * total - part / 2)));
		return { x: place(cx, source.width, w), y: place(cy, source.height, h), w, h };
	});

	function moveTo(x: number, y: number) {
		if (!source) return;
		const halfW = rect.w / source.width / 2;
		const halfH = rect.h / source.height / 2;
		cx = Math.min(1 - halfW, Math.max(halfW, x));
		cy = Math.min(1 - halfH, Math.max(halfH, y));
	}

	function zoomTo(value: number) {
		zoom = Math.min(maxZoom, Math.max(1, value));
		moveTo(cx, cy);
	}

	let frameEl: HTMLDivElement | null = $state(null);
	const pointers = new Map<number, { x: number; y: number }>();

	const spread = () => {
		const [a, b] = [...pointers.values()];
		return Math.hypot(a.x - b.x, a.y - b.y);
	};

	function onPointerDown(e: PointerEvent) {
		if (isProcessing || (e.pointerType === 'mouse' && e.button !== 0)) return;
		frameEl?.setPointerCapture(e.pointerId);
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
	}

	function onPointerMove(e: PointerEvent) {
		const last = pointers.get(e.pointerId);
		if (!last || !source || !frameEl || isProcessing) return;
		const before = pointers.size === 2 ? spread() : 0;
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (before > 0) zoomTo((zoom * spread()) / before);
		// Each of two fingers carries half of the movement.
		const perPixel = rect.w / frameEl.clientWidth / pointers.size;
		moveTo(
			cx - ((e.clientX - last.x) * perPixel) / source.width,
			cy - ((e.clientY - last.y) * perPixel) / source.height
		);
	}

	function onPointerEnd(e: PointerEvent) {
		pointers.delete(e.pointerId);
	}

	function onFrameKey(e: KeyboardEvent) {
		if (!source || isProcessing) return;
		const step = (e.shiftKey ? 0.1 : 0.02) * rect.w;
		const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
		const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
		if (dx || dy) moveTo(cx + dx / source.width, cy + dy / source.height);
		else if (e.key === '+' || e.key === '=') zoomTo(zoom * 1.1);
		else if (e.key === '-') zoomTo(zoom / 1.1);
		else return;
		e.preventDefault();
	}

	// ---- What comes out ----------------------------------------------------
	const tooSmall = $derived(!!source?.url && rect.w < size.width);
	const canEnlarge = $derived(tooSmall && rect.w * rect.h <= UPSCALE_MAX_PIXELS);
	const enlarging = $derived(canEnlarge && enlarge);
	const enlargedWidth = $derived(Math.min(size.width, rect.w * 2));
	const outWidth = $derived(
		!source?.url || !tooSmall ? size.width : enlarging ? enlargedWidth : rect.w
	);
	const dims = (w: number) => `${w} x ${(w * 9) / 16}`;

	// ---- State -------------------------------------------------------------
	let isDragging = $state(false);
	let isProcessing = $state(false);
	let phase: 'checking' | 'uploading' | 'processing' = $state('checking');
	let uploadPercent = $state(0);
	let errorMessage = $state('');
	let errorPose: MochiPose | null = $state(null);
	let inputEl: HTMLInputElement | null = $state(null);
	let reading = 0;

	let offer = $state(false);
	let isGuest = $state(true);
	let localPrices = $state<{ currency: string; prices: Record<string, number> } | null>(null);
	let pricesRequested = false;
	const dayPassPrice = $derived(
		formatPrice(localPrices?.prices?.dayPass ?? USD_PRICES.dayPass, localPrices?.currency ?? 'usd')
	);

	async function showOffer() {
		if (!dayPassEnabled()) return;
		isGuest = !(await getSessionToken());
		offer = true;
		if (pricesRequested) return;
		pricesRequested = true;
		try {
			const res = await fetch('/api/prices');
			if (!res.ok) return;
			const body = (await res.json()) as { pricing: typeof localPrices };
			if (body.pricing) localPrices = body.pricing;
		} catch {
			/* stay on USD */
		}
	}

	/** Uploads left, or null when the check fails: the server then has the say. */
	async function uploadsLeft(jwt: string | null): Promise<number | null> {
		try {
			const res = await fetch(`${WORKER_URL}/v1/usage`, {
				headers: jwt ? { Authorization: `Bearer ${jwt}` } : {},
				signal: AbortSignal.timeout(4000)
			});
			return res.ok ? resolveRemaining((await res.json()) as UsageResponse, !jwt) : null;
		} catch {
			return null;
		}
	}

	async function showLimit(jwt: string | null) {
		fail(
			jwt
				? "You've used this month's allowance. A bigger plan or a Day Pass gets you going again."
				: "You've used your free uploads for this month. A free account gives you 25 a month.",
			'sheepish'
		);
		afterPayment = run;
		// A subscriber out of allowance is not the Day Pass's buyer.
		if ((await getPlan()) === 'free') void showOffer();
	}

	// What the limit stopped, picked up again once a Day Pass is paid for. The
	// webhook grants the pass a few seconds after the payment, so wait for it.
	let afterPayment: (() => unknown) | null = null;
	let activating = $state(false);
	let left = false;

	const onPaid: DayPassPaidHandler = async (url, activation, paid, pass) => {
		if (!paid || activation !== 'signed_in') {
			showPaidNotice(url, activation, paid, pass);
			return;
		}
		clearMessages();
		activating = true;
		const resume = afterPayment;
		let ready = false;
		for (let tries = 0; tries < 10 && !ready && !left; tries++) {
			if (tries > 0) await new Promise((r) => setTimeout(r, 3000));
			invalidatePlanCache();
			const [plan, remaining] = await Promise.all([getPlan(), getSessionToken().then(uploadsLeft)]);
			ready = plan !== 'free' && remaining !== null && remaining > 0;
		}
		activating = false;
		if (left) return;
		if (ready && resume) resume();
		else showPaidNotice(url, activation, paid, pass);
	};

	// Decimal, like the 2 MB switch and YouTube's own limits.
	const fmtBytes = (n: number) =>
		n < 1_000_000 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1_000_000).toFixed(1)} MB`;

	function clearMessages() {
		errorMessage = '';
		errorPose = null;
		offer = false;
	}

	function fail(message: string, pose: MochiPose) {
		errorMessage = message;
		errorPose = pose;
	}

	function clearDone() {
		if (done) URL.revokeObjectURL(done.url);
		done = null;
	}

	function clearAll() {
		clearDone();
		if (source?.url) URL.revokeObjectURL(source.url);
		source = null;
		pointers.clear();
	}
	onDestroy(() => {
		reading++;
		left = true;
		clearAll();
	});

	const loadImage = (url: string) =>
		new Promise<HTMLImageElement>((resolve, reject) => {
			const img = new Image();
			img.onload = () => resolve(img);
			img.onerror = () => reject(new Error('unreadable'));
			img.src = url;
		});

	// Small copy, any see-through pixel. JPG would turn those white.
	function hasTransparency(img: HTMLImageElement): boolean {
		try {
			const c = document.createElement('canvas');
			c.width = c.height = 128;
			const ctx = c.getContext('2d', { willReadFrequently: true });
			if (!ctx) return false;
			ctx.drawImage(img, 0, 0, 128, 128);
			const px = ctx.getImageData(0, 0, 128, 128).data;
			for (let i = 3; i < px.length; i += 4) if (px[i] < 250) return true;
		} catch {
			/* treat as opaque */
		}
		return false;
	}

	async function addFile(list: FileList | File[]) {
		if (isProcessing) return;
		clearMessages();
		const mine = ++reading;
		const typeOf = (f: File) =>
			Object.values(TYPES).includes(f.type)
				? f.type
				: TYPES[f.name.split('.').pop()?.toLowerCase() ?? ''];
		const file = Array.from(list).find(typeOf);
		if (!file) {
			fail('Please add a JPG, PNG, WebP, AVIF or HEIC image.', 'sheepish');
			return;
		}
		if (file.size > PAID_MAX_BYTES) {
			fail('This image is over 75MB, which is the most we can take.', 'sheepish');
			return;
		}
		if (file.size > FREE_MAX_BYTES && (await getPlan()) === 'free') {
			if (mine !== reading) return;
			fail(
				`This image is ${fmtBytes(file.size)}. Free uploads go up to 20MB; a Day Pass or a paid plan takes 75MB.`,
				'sheepish'
			);
			afterPayment = () => addFile([file]);
			void showOffer();
			return;
		}

		const type = typeOf(file);
		const url = URL.createObjectURL(file);
		let img: HTMLImageElement | null = null;
		try {
			img = await loadImage(url);
		} catch {
			URL.revokeObjectURL(url);
		}
		// Replaced, or the page left, while this one was loading.
		if (mine !== reading) {
			if (img) URL.revokeObjectURL(url);
			return;
		}
		if (!img) {
			// Chrome and Firefox cannot show HEIC. Core can still read it and choose
			// the crop, so the file is taken without a preview.
			if (type === 'image/heic' || type === 'image/heif') {
				clearAll();
				source = { file, type, url: null, width: 0, height: 0, transparent: false };
				void loadMochi();
			} else {
				fail("Your browser couldn't open this image. It may be damaged or incomplete.", 'dizzy');
			}
			return;
		}
		const { naturalWidth: width, naturalHeight: height } = img;
		if (width < MIN_WIDTH / 2 || height < 180) {
			URL.revokeObjectURL(url);
			fail(
				`This image is ${width} x ${height}. YouTube needs a thumbnail at least 640 pixels wide, so please use a larger one.`,
				'sheepish'
			);
			return;
		}
		clearAll();
		const transparent =
			type === 'image/png' || type === 'image/webp' ? hasTransparency(img) : false;
		source = { file, type, url, width, height, transparent };
		zoom = 1;
		cx = 0.5;
		cy = 0.5;
		void loadMochi();
	}

	function onInputChange() {
		if (!inputEl?.files?.length) return;
		const selected = Array.from(inputEl.files);
		inputEl.value = '';
		void addFile(selected);
	}

	async function run() {
		const src = source;
		if (!src || isProcessing) return;
		isProcessing = true;
		phase = 'checking';
		clearMessages();
		const type = format;
		const capped = under2mb;
		const started = performance.now();
		const query = new URLSearchParams({
			type,
			width: String(size.width),
			height: String(size.height),
			stripExif: '1'
		});
		if (src.url) {
			const { x, y, w, h } = rect;
			query.set(
				'region',
				[x / src.width, y / src.height, w / src.width, h / src.height]
					.map((f) => f.toFixed(8))
					.join(',')
			);
			if (enlarging) query.set('upscale', '1');
		} else {
			query.set('crop', '1');
		}
		if (type === 'jpg') query.set('quality', '90');
		if (capped) {
			query.set('targetBytes', String(TWO_MB));
			// Lower the quality to fit, never the dimensions they picked.
			query.set('targetLever', 'quality');
		}
		const track = {
			format: type,
			target_width: size.width,
			under_2mb: capped,
			enlarged: enlarging,
			auto_crop: !src.url,
			zoomed: zoom > 1
		};

		try {
			const jwt = await getSessionToken();
			// Asked first, so nobody waits for an upload that is going to be refused.
			if ((await uploadsLeft(jwt)) === 0) {
				await showLimit(jwt);
				posthog.capture('thumbnail_resizer_failed', { ...track, status: 429, before_upload: true });
				return;
			}
			const blob = await withRetry(
				() =>
					new Promise<Blob>((resolve, reject) => {
						phase = 'uploading';
						uploadPercent = 0;
						const xhr = new XMLHttpRequest();
						xhr.open('POST', `${API_URL}/v1/squish?${query}&${clientQuery('tool_page')}`);
						xhr.setRequestHeader('Content-Type', src.type);
						if (jwt) xhr.setRequestHeader('Authorization', `Bearer ${jwt}`);
						xhr.responseType = 'blob';
						xhr.upload.onprogress = (e) => {
							uploadPercent = Math.min(Math.round((e.loaded / src.file.size) * 100), 100);
						};
						xhr.upload.onload = () => (phase = 'processing');
						xhr.onload = () => {
							const status = xhr.status;
							if (status >= 200 && status < 300) {
								resolve(xhr.response as Blob);
								return;
							}
							const refuse = (text: string) =>
								reject(
									Object.assign(
										new Error(
											uploadErrorMessage(
												status,
												text,
												xhr.getResponseHeader('X-Mochify-Reject') ?? undefined
											).message
										),
										{ status }
									)
								);
							(xhr.response as Blob).text().then(refuse, () => refuse(''));
						};
						xhr.onerror = () =>
							reject(
								Object.assign(new Error('Lost connection. Please try again.'), { retryable: true })
							);
						xhr.send(src.file);
					}),
				'thumbnail_resizer'
			);

			const url = URL.createObjectURL(blob);
			let out: HTMLImageElement;
			try {
				out = await loadImage(url);
			} catch {
				URL.revokeObjectURL(url);
				throw new Error('Something went wrong with the result. Please try again.');
			}
			// Left the page, or removed the image, while it was running.
			if (source !== src) {
				URL.revokeObjectURL(url);
				return;
			}
			clearDone();
			const { naturalWidth: width, naturalHeight: height } = out;
			done = {
				blob,
				url,
				name: `${src.file.name.replace(/\.[^.]+$/, '')}_thumbnail_${width}x${height}.${type}`,
				width,
				height,
				format: type.toUpperCase(),
				missed2mb: capped && blob.size > TWO_MB
			};
			posthog.capture('thumbnail_resizer_completed', {
				...track,
				output_width: width,
				output_height: height,
				original_bytes: src.file.size,
				output_bytes: blob.size,
				ms: Math.round(performance.now() - started),
				plan: await getPlan()
			});
		} catch (e) {
			const status = (e as { status?: number })?.status ?? 0;
			if (status === 429) {
				await showLimit(await getSessionToken());
			} else {
				fail(e instanceof Error ? e.message : 'Something went wrong. Please try again.', 'dizzy');
			}
			posthog.capture('thumbnail_resizer_failed', { ...track, status });
		} finally {
			isProcessing = false;
		}
	}

	async function download() {
		if (!done) return;
		const about = done;
		const how = await saveFile(done.blob, done.name);
		if (how === 'cancelled' || how === 'tap-again') return;
		posthog.capture('thumbnail_resizer_downloaded', {
			format: about.format.toLowerCase(),
			output_width: about.width,
			method: how
		});
	}

	const optionClass = (on: boolean) =>
		`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-mochi-pink sm:flex-col sm:justify-center sm:gap-0 sm:text-center ${on ? 'border-mochi-pink bg-mochi-blush' : 'border-pink-100 hover:border-mochi-pink'}`;
	const legendClass = 'mb-2 text-xs font-black tracking-widest text-cocoa-milk uppercase';
	const checkClass = 'mt-0.5 h-4 w-4 rounded border-pink-200 text-mochi-pink focus:ring-mochi-pink';
</script>

<div class="rounded-3xl border border-pink-50 bg-white p-6 shadow-sm sm:p-8">
	<label
		class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 text-center transition-colors focus-within:border-mochi-pink {source
			? 'py-4'
			: 'py-10'} {isDragging
			? 'border-mochi-pink bg-mochi-blush'
			: 'border-pink-200 hover:border-mochi-pink hover:bg-mochi-petal'}"
		ondragover={(e) => {
			e.preventDefault();
			isDragging = true;
		}}
		ondragleave={() => (isDragging = false)}
		ondrop={(e) => {
			e.preventDefault();
			isDragging = false;
			if (e.dataTransfer?.files?.length) void addFile(e.dataTransfer.files);
		}}
	>
		{#if !source}
			<span class="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-mochi-strawberry">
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
						d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
					/>
				</svg>
			</span>
		{/if}
		<span class="font-black text-cocoa-ink">
			{source ? 'Drop another image, or click to choose' : 'Drop an image here, or click to choose'}
		</span>
		{#if !source}
			<span class="text-xs text-cocoa-milk">
				JPG, PNG, WebP, AVIF or HEIC, up to 20MB · processed in memory, never stored
			</span>
		{/if}
		<input
			bind:this={inputEl}
			type="file"
			accept=".jpg,.jpeg,.jfif,.png,.webp,.avif,.heic,.heif,.hif,image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
			class="sr-only"
			disabled={isProcessing}
			onchange={onInputChange}
		/>
	</label>

	{#if source}
		{#if source.url}
			<!-- The frame is the crop: the picture is sized and placed in percent of it,
			     so nothing has to be measured or redone when the page changes width. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<div
				bind:this={frameEl}
				role="application"
				tabindex="0"
				aria-label="Thumbnail crop. Drag to move the picture, or use the arrow keys. Plus and minus zoom."
				class="@container relative mt-5 aspect-video w-full touch-none overflow-hidden rounded-xl bg-cocoa-night select-none focus-visible:ring-2 focus-visible:ring-mochi-pink focus-visible:ring-offset-2 focus-visible:outline-none {isProcessing
					? 'cursor-wait'
					: 'cursor-grab active:cursor-grabbing'}"
				onpointerdown={onPointerDown}
				onpointermove={onPointerMove}
				onpointerup={onPointerEnd}
				onpointercancel={onPointerEnd}
				onkeydown={onFrameKey}
			>
				<img
					src={source.url}
					alt=""
					draggable="false"
					class="pointer-events-none absolute max-w-none"
					style="width:{(source.width / rect.w) * 100}%;height:{(source.height / rect.h) *
						100}%;left:{(-rect.x / rect.w) * 100}%;top:{(-rect.y / rect.h) * 100}%"
				/>
				{#if showTimestamp}
					<div
						aria-hidden="true"
						class="pointer-events-none absolute right-0 bottom-0 flex h-[16%] w-[20%] items-end justify-end rounded-tl-lg border-t-2 border-l-2 border-dashed border-white/90 bg-mochi-pink/25 p-[2cqw]"
					>
						<span
							class="rounded-[0.8cqw] bg-black/80 px-[1.1cqw] py-[0.3cqw] text-[3.2cqw] leading-tight font-bold text-white"
						>
							12:34
						</span>
					</div>
				{/if}
			</div>

			<div class="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
				{#if maxZoom > 1.01}
					<label class="flex min-w-48 flex-1 items-center gap-3 text-sm font-bold text-cocoa-ink">
						Zoom
						<input
							type="range"
							min="1"
							max={maxZoom}
							step="0.01"
							value={zoom}
							oninput={(e) => zoomTo(Number(e.currentTarget.value))}
							disabled={isProcessing}
							class="h-2 w-full cursor-pointer appearance-none rounded-full bg-pink-100 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-mochi-pink [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-mochi-pink"
						/>
					</label>
				{/if}
				<label class="flex cursor-pointer items-start gap-2 text-sm font-bold text-cocoa-ink">
					<input type="checkbox" bind:checked={showTimestamp} class={checkClass} />
					Show YouTube's timestamp area
				</label>
			</div>
			<p class="mt-2 text-xs text-cocoa-milk">
				Drag the picture to choose what shows. The timestamp is only a guide and is never saved in
				your thumbnail.
			</p>
		{:else}
			<div class="mt-5 rounded-xl border border-pink-50 bg-mochi-bg px-4 py-3">
				<p class="truncate text-sm font-semibold text-cocoa-ink">{source.file.name}</p>
				<p class="mt-1 text-xs leading-relaxed text-cocoa-deep">
					This browser can't show HEIC photos, so there is no crop preview. We'll crop to 16:9
					around the face or main subject for you. To place the crop yourself, open this page in
					Safari or add a JPG.
				</p>
			</div>
		{/if}

		<fieldset class="mt-6" disabled={isProcessing}>
			<legend class={legendClass}>Size</legend>
			<div class="grid gap-2 sm:grid-cols-3">
				{#each sizes as s (s.width)}
					<label class={optionClass(size === s)}>
						<input
							type="radio"
							name="thumbnail-size"
							value={s.width}
							checked={size === s}
							onchange={() => (size = s)}
							class="sr-only"
						/>
						<span class="text-sm font-black text-cocoa-ink">{s.width} x {s.height}</span>
						<span class="text-xs text-cocoa-milk">{s.hint}</span>
					</label>
				{/each}
			</div>
			{#if tooSmall}
				<div class="mt-3 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3">
					<p class="text-xs font-bold text-cocoa-deep">
						This crop is {dims(rect.w)}, smaller than {size.width} x {size.height}.
						{#if outWidth < MIN_WIDTH}
							YouTube needs at least {MIN_WIDTH} pixels across, so enlarge it or use a larger image.
						{:else if !canEnlarge}
							You'll get it at {dims(rect.w)}, which YouTube accepts.
						{/if}
					</p>
					{#if canEnlarge}
						<label
							class="mt-2 flex cursor-pointer items-start gap-2 text-xs font-medium text-cocoa-deep"
						>
							<input type="checkbox" bind:checked={enlarge} class={checkClass} />
							<span>
								Enlarge it to {dims(enlargedWidth)} with our upscaling model. Takes a few seconds longer.
								Leave this off to keep {dims(rect.w)}.
							</span>
						</label>
					{/if}
				</div>
			{/if}
		</fieldset>

		<fieldset class="mt-5" disabled={isProcessing}>
			<legend class={legendClass}>Save as</legend>
			<div class="grid gap-2 sm:grid-cols-2">
				{#each formats as f (f.id)}
					<label class={optionClass(format === f.id)}>
						<input
							type="radio"
							name="thumbnail-format"
							value={f.id}
							checked={format === f.id}
							onchange={() => (format = f.id)}
							class="sr-only"
						/>
						<span class="text-sm font-black text-cocoa-ink">{f.label}</span>
						<span class="text-xs text-cocoa-milk">{f.hint}</span>
					</label>
				{/each}
			</div>
			<label class="mt-3 flex cursor-pointer items-start gap-2 text-sm font-medium text-cocoa-deep">
				<input type="checkbox" bind:checked={under2mb} class={checkClass} />
				<span>
					Keep it under 2MB
					<span class="block text-xs text-cocoa-milk">
						Only for tools that still use YouTube's old limit. YouTube now takes up to 50MB.
					</span>
				</span>
			</label>
			{#if source.transparent && format === 'jpg'}
				<p class="mt-3 text-xs text-cocoa-deep/70">
					This image has transparent areas, and a JPG turns them white. PNG keeps them.
				</p>
			{/if}
		</fieldset>

		<button
			type="button"
			onclick={run}
			disabled={isProcessing || activating}
			class="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-mochi-pink px-6 py-3.5 font-black text-white shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-mochi-pink-deep hover:shadow-pink-300/50 disabled:opacity-60 disabled:hover:translate-y-0"
		>
			{#if isProcessing}
				<LazyMochi pose="squish" size={28} />
				<span>
					{phase === 'checking'
						? 'Getting ready…'
						: phase === 'uploading'
							? `Uploading… ${uploadPercent}%`
							: 'Making your thumbnail…'}
				</span>
			{:else}
				Make {source.url ? dims(outWidth) : '16:9'} thumbnail
			{/if}
		</button>
		<p class="mt-2 text-center text-xs text-cocoa-milk">
			Moving the crop is free. Each thumbnail you make uses one upload.
		</p>
	{/if}

	<div aria-live="polite">
		{#if activating}
			<p class="mt-4 rounded-2xl bg-mochi-blush px-4 py-3 text-xs font-bold text-cocoa-deep">
				Payment received. Turning on your Day Pass, then we'll carry on where you left off…
			</p>
		{/if}
		{#if errorMessage}
			<div
				class="mt-4 flex items-start gap-2 rounded-2xl border border-red-100 bg-red-50 px-4 py-3"
			>
				{#if errorPose}
					<LazyMochi pose={errorPose} size={28} class="-my-0.5" />
				{/if}
				<p class="text-xs font-bold text-red-700">{errorMessage}</p>
			</div>
		{/if}
		{#if done}
			<p class="mt-6 text-sm font-bold text-cocoa-ink">
				Your thumbnail:
				<span class="text-mochi-pink">
					{done.width} x {done.height}, {fmtBytes(done.blob.size)}
					{done.format}
				</span>
			</p>
			{#if done.missed2mb}
				<p class="mt-1 text-xs font-medium text-cocoa-deep">
					We couldn't get this one under 2MB at that size. Try JPG or a smaller size.
				</p>
			{/if}
		{/if}
	</div>
	{#if done}
		<img
			src={done.url}
			alt="Your finished thumbnail"
			width={done.width}
			height={done.height}
			class="mt-3 h-auto w-full rounded-xl border border-pink-50"
		/>
		<button
			type="button"
			onclick={download}
			class="mt-4 inline-flex w-full items-center justify-center rounded-2xl bg-matcha-green px-6 py-3.5 font-black text-[#2E5C31] shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-matcha-dark"
		>
			Download {done.format}
		</button>
	{/if}
	{#if offer}
		<div class="mt-3 flex flex-col items-start gap-1">
			<DayPassButton
				prewarm
				{onPaid}
				trigger="thumbnail_resizer_quota"
				source="thumbnail_resizer_tool"
				class="rounded-full bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-3.5 py-1.5 text-xs font-black text-white shadow-[0_2px_8px_rgba(240,98,146,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(240,98,146,0.5)]"
			>
				Get a Day Pass ({dayPassPrice})
			</DayPassButton>
			<p class="text-xs font-medium text-cocoa-deep/70">
				{isGuest ? 'No signup needed. ' : ''}More images for 24 hours. No subscription.
			</p>
		</div>
	{/if}
</div>
