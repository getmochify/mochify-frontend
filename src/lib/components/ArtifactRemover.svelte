<script lang="ts">
	// One damaged image in, a cleaned one out, through /v1/squish. `upscale=clean`
	// keeps the size, `upscale=1` keeps the 2x result; same model for both.
	import { onDestroy } from 'svelte';
	import { env } from '$env/dynamic/public';
	import { getSessionToken, getPlan } from '$lib/user';
	import { posthog } from '$lib/analytics';
	import DayPassButton from '$lib/components/DayPassButton.svelte';
	import CompareSlider from '$lib/components/CompareSlider.svelte';
	import { dayPassEnabled } from '$lib/dayPass';
	import { formatPrice, USD_PRICES } from '$lib/currency';
	import { clientQuery } from '$lib/apiClient';
	import { withRetry } from '$lib/uploadRetry';
	import { uploadErrorMessage } from '$lib/uploadError';
	import { saveFile } from '$lib/saveFile';
	import LazyMochi, { loadMochi } from '$lib/components/mochi/LazyMochi.svelte';
	import type { MochiPose } from '$lib/components/mochi/pose';

	const API_URL = env.PUBLIC_API_URL || 'https://api.mochify.app';
	// Core's cap (Upscale.h kMaxPixels), the same on every plan.
	const MAX_PIXELS = 2_100_000;
	const TYPES: Record<string, string> = {
		jpg: 'image/jpeg',
		jpeg: 'image/jpeg',
		jfif: 'image/jpeg',
		png: 'image/png',
		webp: 'image/webp',
		avif: 'image/avif'
	};

	const modes = [
		{ id: 'clean', label: 'Clean only', hint: 'Keeps the original size', value: 'clean' },
		{ id: 'enlarge', label: 'Clean + 2x enlarge', hint: 'Twice the width and height', value: '1' }
	] as const;
	const formats = [
		{ id: 'jpg', label: 'JPG', hint: 'High quality' },
		{ id: 'png', label: 'PNG', hint: 'Lossless' },
		{ id: 'webp', label: 'WebP', hint: 'High quality' }
	] as const;
	let mode: (typeof modes)[number]['id'] = $state('clean');
	let format: (typeof formats)[number]['id'] = $state('jpg');

	type Source = {
		file: File;
		type: string;
		url: string;
		width: number;
		height: number;
		transparent: boolean;
	};
	type Done = {
		blob: Blob;
		url: string;
		before: string;
		name: string;
		from: { width: number; height: number; bytes: number };
		width: number;
		height: number;
		format: string;
	};
	let source: Source | null = $state(null);
	let done: Done | null = $state(null);

	let isDragging = $state(false);
	let isProcessing = $state(false);
	let phase: 'uploading' | 'processing' = $state('uploading');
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

	const fmtBytes = (n: number) =>
		n < 1024 * 1024
			? `${Math.max(1, Math.round(n / 1024))} KB`
			: `${(n / (1024 * 1024)).toFixed(1)} MB`;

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
		if (source) URL.revokeObjectURL(source.url);
		source = null;
	}
	onDestroy(() => {
		reading++;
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
		const files = Array.from(list);
		const typeOf = (f: File) =>
			Object.values(TYPES).includes(f.type)
				? f.type
				: TYPES[f.name.split('.').pop()?.toLowerCase() ?? ''];
		const file = files.find(typeOf);
		if (!file) {
			fail('Please add a JPG, PNG, WebP or AVIF image.', 'sheepish');
			return;
		}
		const url = URL.createObjectURL(file);
		let img: HTMLImageElement;
		try {
			img = await loadImage(url);
		} catch {
			URL.revokeObjectURL(url);
			if (mine === reading)
				fail("Your browser couldn't open this image. It may be damaged or incomplete.", 'dizzy');
			return;
		}
		// Replaced, or the page left, while this one was loading.
		if (mine !== reading) {
			URL.revokeObjectURL(url);
			return;
		}
		const { naturalWidth: width, naturalHeight: height } = img;
		if (width * height > MAX_PIXELS) {
			URL.revokeObjectURL(url);
			fail(
				`This image is ${width} x ${height}, and this tool takes images up to about 2 megapixels, such as 1600 x 1300. If only part of it is damaged, crop to that part and try again.`,
				'sheepish'
			);
			posthog.capture('artifact_remover_limit_shown', { width, height });
			return;
		}
		clearAll();
		const transparent = typeOf(file) !== 'image/jpeg' && hasTransparency(img);
		source = { file, type: typeOf(file), url, width, height, transparent };
		if (transparent && format === 'jpg') format = 'png';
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
		clearMessages();
		const chosen = modes.find((m) => m.id === mode)!;
		const type = format;
		const started = performance.now();
		const track = { mode: chosen.id, format: type, width: src.width, height: src.height };

		try {
			const jwt = await getSessionToken();
			const query = new URLSearchParams({ type, upscale: chosen.value, stripExif: '1' });
			// Encoded lightly, so the save does not put artifacts back.
			if (type !== 'png') query.set('quality', '95');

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
							if (status < 200 || status >= 300) {
								(xhr.response as Blob).text().then(refuse, () => refuse(''));
								return;
							}
							// Never pass off an untouched image as a cleaned one.
							const said = xhr.getResponseHeader('X-Mochify-Upscale');
							if (said !== (chosen.id === 'clean' ? 'clean' : '2x')) {
								reject(
									Object.assign(
										new Error("We couldn't clean this image. Please try again later."),
										{
											status
										}
									)
								);
								return;
							}
							resolve(xhr.response as Blob);
						};
						xhr.onerror = () =>
							reject(
								Object.assign(new Error('Lost connection. Please try again.'), { retryable: true })
							);
						xhr.send(src.file);
					}),
				'artifact_remover'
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
			done = {
				blob,
				url,
				before: src.url,
				name: `${src.file.name.replace(/\.[^.]+$/, '')}_clean${chosen.id === 'enlarge' ? '_2x' : ''}.${type}`,
				from: { width: src.width, height: src.height, bytes: src.file.size },
				width: out.naturalWidth,
				height: out.naturalHeight,
				format: type.toUpperCase()
			};
			posthog.capture('artifact_remover_completed', {
				...track,
				original_bytes: src.file.size,
				output_bytes: blob.size,
				ms: Math.round(performance.now() - started),
				plan: await getPlan()
			});
		} catch (e) {
			const status = (e as { status?: number })?.status ?? 0;
			if (status === 429) {
				fail(
					(await getSessionToken())
						? "You've used this month's allowance. A bigger plan or a Day Pass gets you going again."
						: "You've used your free runs for this month. A free account gives you 25 a month.",
					'sheepish'
				);
				// A subscriber out of allowance is not the Day Pass's buyer.
				if ((await getPlan()) === 'free') void showOffer();
			} else {
				fail(e instanceof Error ? e.message : 'Something went wrong. Please try again.', 'dizzy');
			}
			posthog.capture('artifact_remover_failed', { ...track, status });
		} finally {
			isProcessing = false;
		}
	}

	async function download() {
		if (!done) return;
		const about = done;
		const how = await saveFile(done.blob, done.name);
		if (how === 'cancelled' || how === 'tap-again') return;
		posthog.capture('artifact_remover_downloaded', {
			format: about.format.toLowerCase(),
			method: how
		});
	}

	const optionClass = (on: boolean) =>
		`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-mochi-pink sm:flex-col sm:justify-center sm:gap-0 sm:text-center ${on ? 'border-mochi-pink bg-mochi-blush' : 'border-pink-100 hover:border-mochi-pink'}`;
</script>

<div class="rounded-3xl border border-pink-50 bg-white p-6 shadow-sm sm:p-8">
	<label
		class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 text-center transition-colors focus-within:border-mochi-pink {source
			? 'py-6'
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
		<span class="font-black text-cocoa-ink">
			{source ? 'Drop another image, or click to choose' : 'Drop an image here, or click to choose'}
		</span>
		<span class="text-xs text-cocoa-milk">
			JPG, PNG, WebP or AVIF, up to about 2 megapixels · processed in memory, never stored
		</span>
		<input
			bind:this={inputEl}
			type="file"
			accept=".jpg,.jpeg,.jfif,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif"
			class="sr-only"
			disabled={isProcessing}
			onchange={onInputChange}
		/>
	</label>

	{#if source}
		<div
			class="mt-5 flex items-center gap-3 rounded-xl border border-pink-50 bg-mochi-bg px-4 py-2.5"
		>
			<img
				src={source.url}
				alt=""
				class="h-12 w-12 shrink-0 rounded border border-pink-50 object-cover"
			/>
			<div class="min-w-0 flex-1">
				<p class="truncate text-sm font-semibold text-cocoa-ink">{source.file.name}</p>
				<p class="text-xs text-cocoa-milk">
					{source.width} x {source.height} · {fmtBytes(source.file.size)}
				</p>
			</div>
			<button
				type="button"
				onclick={() => {
					clearAll();
					clearMessages();
				}}
				disabled={isProcessing}
				class="shrink-0 p-1 text-cocoa-milk/60 transition-colors hover:text-red-500 disabled:opacity-40"
				aria-label="Remove {source.file.name}"
			>
				<svg
					aria-hidden="true"
					class="h-4 w-4"
					fill="none"
					stroke="currentColor"
					viewBox="0 0 24 24"
					stroke-width="2.5"
				>
					<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
				</svg>
			</button>
		</div>

		<fieldset class="mt-6" disabled={isProcessing}>
			<legend class="mb-2 text-xs font-black tracking-widest text-cocoa-milk uppercase">
				What to do
			</legend>
			<div class="grid gap-2 sm:grid-cols-2">
				{#each modes as m (m.id)}
					<label class={optionClass(mode === m.id)}>
						<input
							type="radio"
							name="artifact-mode"
							value={m.id}
							checked={mode === m.id}
							onchange={() => (mode = m.id)}
							class="sr-only"
						/>
						<span class="text-sm font-black text-cocoa-ink">{m.label}</span>
						<span class="text-xs text-cocoa-milk">
							{m.id === 'clean' ? m.hint : `${source.width * 2} x ${source.height * 2}`}
						</span>
					</label>
				{/each}
			</div>
		</fieldset>
		<fieldset class="mt-5" disabled={isProcessing}>
			<legend class="mb-2 text-xs font-black tracking-widest text-cocoa-milk uppercase">
				Save as
			</legend>
			<div class="grid gap-2 sm:grid-cols-3">
				{#each formats as f (f.id)}
					<label class={optionClass(format === f.id)}>
						<input
							type="radio"
							name="artifact-format"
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
			{#if source.transparent && format === 'jpg'}
				<p class="mt-3 text-xs text-cocoa-deep/70">
					This image has transparent areas, and a JPG turns them white. PNG and WebP keep them.
				</p>
			{/if}
		</fieldset>

		<button
			type="button"
			onclick={run}
			disabled={isProcessing}
			class="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-mochi-pink px-6 py-3.5 font-black text-white shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-mochi-pink-deep hover:shadow-pink-300/50 disabled:opacity-60 disabled:hover:translate-y-0"
		>
			{#if isProcessing}
				<LazyMochi pose="squish" size={28} />
				<span>
					{phase === 'uploading' ? `Uploading… ${uploadPercent}%` : 'Cleaning up the image…'}
				</span>
			{:else}
				Clean up image
			{/if}
		</button>
	{/if}

	<div aria-live="polite">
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
			<p class="mt-5 text-sm font-bold text-cocoa-ink">
				{done.from.width} x {done.from.height}, {fmtBytes(done.from.bytes)}
				<span class="text-cocoa-milk" aria-label="to">→</span>
				<span class="text-mochi-pink">
					{done.width} x {done.height}, {fmtBytes(done.blob.size)}
					{done.format}
				</span>
			</p>
		{/if}
	</div>
	{#if done}
		<div class="mt-3">
			{#key done.url}
				<CompareSlider
					before={done.before}
					after={done.url}
					width={done.width}
					height={done.height}
					afterLabel="Cleaned"
				/>
			{/key}
			<button
				type="button"
				onclick={download}
				class="mt-4 inline-flex w-full items-center justify-center rounded-2xl bg-matcha-green px-6 py-3.5 font-black text-[#2E5C31] shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-matcha-dark"
			>
				Download {done.format}
			</button>
		</div>
	{/if}
	{#if offer}
		<div class="mt-3 flex flex-col items-start gap-1">
			<DayPassButton
				prewarm
				trigger="artifact_remover_quota"
				source="artifact_remover_tool"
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
