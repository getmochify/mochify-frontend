<script lang="ts" module>
	// Outlives client-side navigations, so the decoder is only compiled once.
	let jxlDecoderReady: Promise<unknown> | null = null;
</script>

<script lang="ts">
	// Original against compressed, for one photo and as many formats as you like.
	// It opens on a sample whose results are stored files, so looking around costs
	// nothing. A visitor's own photo goes through /v1/squish, one image off their
	// allowance per format; each result is kept, so going back to one is free.
	import { onDestroy, onMount } from 'svelte';
	import { page } from '$app/state';
	import { env } from '$env/dynamic/public';
	import jxlDecWasmUrl from '@jsquash/jxl/codec/dec/jxl_dec.wasm?url';
	import {
		FREE_PLAN_QUOTA,
		GUEST_QUOTA,
		getPlan,
		getSessionToken,
		resetUserCaches,
		resolveRemaining,
		type Plan,
		type UsageResponse
	} from '$lib/user';
	import { posthog } from '$lib/analytics';
	import CompareSlider from '$lib/components/CompareSlider.svelte';
	import DayPassButton from '$lib/components/DayPassButton.svelte';
	import GoogleSignupInline from '$lib/components/GoogleSignupInline.svelte';
	import { DAY_PASS_OPS, dayPassEnabled, dayPassNext } from '$lib/dayPass';
	import { formatPrice, USD_PRICES } from '$lib/currency';
	import { clientQuery } from '$lib/apiClient';
	import { withRetry } from '$lib/uploadRetry';
	import { uploadErrorMessage } from '$lib/uploadError';
	import { saveFile } from '$lib/saveFile';

	const API_URL = env.PUBLIC_API_URL || 'https://api.mochify.app';
	const WORKER_URL = env.PUBLIC_WORKER_URL || 'https://id.mochify.app';

	const formats = [
		{ id: 'jpg', label: 'JPG', detail: 'Universal' },
		{ id: 'webp', label: 'WebP', detail: 'Modern' },
		{ id: 'avif', label: 'AVIF', detail: 'Small files' },
		{ id: 'jxl', label: 'JXL', detail: 'Next-gen' }
	] as const;
	type Format = (typeof formats)[number]['id'];

	const TYPES: Record<string, string> = {
		jpg: 'image/jpeg',
		jpeg: 'image/jpeg',
		jfif: 'image/jpeg',
		png: 'image/png',
		webp: 'image/webp',
		avif: 'image/avif',
		jxl: 'image/jxl',
		heic: 'image/heic',
		heif: 'image/heif',
		hif: 'image/heif'
	};

	type Photo = {
		/** Null for the sample. */
		file: File | null;
		type: string;
		name: string;
		url: string;
		width: number;
		height: number;
		bytes: number;
	};
	type Result = {
		/** The real output. Null for the sample, which is not for downloading. */
		blob: Blob | null;
		/** What the slider shows: the output, or a decoded copy of a JXL. */
		url: string;
		width: number;
		height: number;
		bytes: number;
		decoded: boolean;
	};

	// Real Mochify output at default settings, 2026-12-27. Regenerate all four
	// from static/img/interior.jpg if the encoder defaults change.
	const SAMPLE: Photo = {
		file: null,
		type: 'image/jpeg',
		name: 'Sample photo',
		url: '/img/interior.jpg',
		width: 1200,
		height: 1803,
		bytes: 178525
	};
	const SAMPLE_BYTES: Record<Format, number> = {
		jpg: 171601,
		webp: 81136,
		avif: 105843,
		jxl: 107028
	};

	let photo: Photo = $state.raw(SAMPLE);
	let results: Record<string, Result> = $state.raw({});
	let format: Format = $state('webp');
	let smart = $state(false);

	const isSample = $derived(photo.file === null);
	const keyFor = (f: Format, s: boolean) => `${f}${s ? ':smart' : ''}`;
	const label = $derived(formats.find((f) => f.id === format)!.label);
	const result = $derived<Result | undefined>(results[keyFor(format, smart)]);
	const savedBytes = $derived(result ? photo.bytes - result.bytes : 0);
	const savedPercent = $derived(Math.round((savedBytes / photo.bytes) * 100));

	let isDragging = $state(false);
	let isProcessing = $state(false);
	let phase: 'uploading' | 'processing' = $state('uploading');
	let uploadPercent = $state(0);
	let errorMessage = $state('');
	let heicHelp = $state(false);
	let inputEl: HTMLInputElement | null = $state(null);
	let reading = 0;
	let destroyed = false;

	// ── Allowance ────────────────────────────────────────────────
	let isGuest = $state(true);
	let plan: Plan = $state('free');
	/** Null until known; the server's 429 decides either way. */
	let remaining: number | null = $state(null);
	const outOfImages = $derived(remaining === 0);
	const walled = $derived(!isSample && !result && !isProcessing && outOfImages);

	async function refreshUsage() {
		try {
			const jwt = await getSessionToken();
			isGuest = !jwt;
			const res = await fetch(`${WORKER_URL}/v1/usage`, {
				headers: jwt ? { Authorization: `Bearer ${jwt}` } : {}
			});
			if (!res.ok) return;
			const left = resolveRemaining((await res.json()) as UsageResponse, !jwt);
			remaining = Number.isFinite(left) ? Math.max(0, left) : null;
			plan = jwt ? await getPlan() : 'free';
		} catch {
			/* unknown: let the server decide */
		}
	}

	// Signing up opens a new tab and a pass can be bought in this one, so look
	// again when the visitor comes back rather than leaving the wall up.
	function onReturn() {
		if (!walled || document.visibilityState !== 'visible') return;
		void recheck();
	}
	function recheck() {
		resetUserCaches();
		return refreshUsage();
	}

	let localPrices = $state<{ currency: string; prices: Record<string, number> } | null>(null);
	const dayPassPrice = $derived(
		formatPrice(localPrices?.prices?.dayPass ?? USD_PRICES.dayPass, localPrices?.currency ?? 'usd')
	);
	async function loadPrices() {
		try {
			const res = await fetch('/api/prices');
			if (!res.ok) return;
			const body = (await res.json()) as { pricing: typeof localPrices };
			if (body.pricing) localPrices = body.pricing;
		} catch {
			/* stay on USD */
		}
	}

	let wallSeen = false;
	$effect(() => {
		if (!walled || wallSeen) return;
		wallSeen = true;
		posthog.capture('comparison_limit_shown', { plan: isGuest ? 'guest' : plan, format });
		void loadPrices();
	});

	const returnTo = $derived(dayPassNext(page.url));

	// ── Images ───────────────────────────────────────────────────
	const loadImage = (url: string) =>
		new Promise<{ width: number; height: number }>((resolve, reject) => {
			const img = new Image();
			img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
			img.onerror = () => reject(new Error('unreadable'));
			img.src = url;
		});

	async function decodeJxl(blob: Blob): Promise<string> {
		const { default: decode, init } = await import('@jsquash/jxl/decode');
		// The hashed asset URL, so Emscripten fetches the WASM itself.
		jxlDecoderReady ??= init({ locateFile: () => jxlDecWasmUrl }).catch((e: unknown) => {
			jxlDecoderReady = null;
			throw e;
		});
		await jxlDecoderReady;
		const data = await decode(await blob.arrayBuffer());
		const canvas = document.createElement('canvas');
		canvas.width = data.width;
		canvas.height = data.height;
		canvas.getContext('2d')!.putImageData(data, 0, 0);
		const png = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
		if (!png) throw new Error('decode failed');
		return URL.createObjectURL(png);
	}

	/** Something the slider can show. A JXL is decoded where the browser can't. */
	async function toResult(blob: Blob, f: Format): Promise<Result> {
		const url = URL.createObjectURL(blob);
		try {
			return { blob, url, ...(await loadImage(url)), bytes: blob.size, decoded: false };
		} catch {
			URL.revokeObjectURL(url);
		}
		if (f === 'jxl') {
			try {
				const png = await decodeJxl(blob);
				return { blob, url: png, ...(await loadImage(png)), bytes: blob.size, decoded: true };
			} catch {
				/* fall through */
			}
		}
		throw new Error(`Your browser can't show ${f.toUpperCase()} images, so there is no preview.`);
	}

	const revoke = (url: string) => {
		if (url.startsWith('blob:')) URL.revokeObjectURL(url);
	};
	function setPhoto(next: Photo) {
		for (const r of Object.values(results)) revoke(r.url);
		revoke(photo.url);
		results = {};
		photo = next;
		smart = false;
	}

	async function showSample(f: Format) {
		const key = keyFor(f, false);
		if (results[key]) return;
		const url = `/img/comparison/lobby.${f}`;
		let r: Result;
		try {
			r = { blob: null, url, ...(await loadImage(url)), bytes: SAMPLE_BYTES[f], decoded: false };
		} catch {
			try {
				const res = await fetch(url);
				if (!res.ok) throw new Error('missing');
				r = { ...(await toResult(await res.blob(), f)), blob: null };
			} catch {
				if (isSample && format === f)
					errorMessage = `Your browser can't show the ${f.toUpperCase()} sample. Try another format.`;
				return;
			}
		}
		// Their own photo arrived, or the page closed, while this was loading.
		if (destroyed || !isSample || results[key]) revoke(r.url);
		else results = { ...results, [key]: r };
	}

	function chooseFormat(f: Format) {
		if (f === format) return;
		format = f;
		errorMessage = '';
		if (!isSample) return;
		posthog.capture('comparison_sample_viewed', { format: f });
		void showSample(f);
	}

	function backToSample() {
		reading++;
		errorMessage = '';
		heicHelp = false;
		setPhoto(SAMPLE);
		void showSample(format);
	}

	const extOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? '';

	async function addFile(list: FileList | File[]) {
		if (isProcessing) return;
		const mine = ++reading;
		errorMessage = '';
		heicHelp = false;
		// By extension as well: many systems give HEIC and JXL no type at all.
		const typeOf = (f: File) =>
			Object.values(TYPES).includes(f.type) ? f.type : TYPES[extOf(f.name)];
		const file = Array.from(list).find(typeOf);
		if (!file) {
			errorMessage = 'Please choose a JPG, PNG, WebP, AVIF, JXL or HEIC photo.';
			return;
		}
		const type = typeOf(file);
		const url = URL.createObjectURL(file);
		let size: { width: number; height: number };
		try {
			size = await loadImage(url);
		} catch {
			URL.revokeObjectURL(url);
			if (mine !== reading) return;
			if (type === 'image/heic' || type === 'image/heif') heicHelp = true;
			else if (type === 'image/jxl')
				errorMessage =
					"Your browser can't show JXL files, so there is no original to compare with.";
			else errorMessage = "Your browser couldn't open this photo. It may be damaged or incomplete.";
			return;
		}
		if (mine !== reading || destroyed) {
			URL.revokeObjectURL(url);
			return;
		}
		setPhoto({ file, type, name: file.name, url, ...size, bytes: file.size });
		posthog.capture('comparison_photo_added', { type, bytes: file.size, remaining });
	}

	function onInputChange() {
		if (!inputEl?.files?.length) return;
		const selected = Array.from(inputEl.files);
		inputEl.value = '';
		void addFile(selected);
	}

	async function compare() {
		const src = photo;
		const file = src.file;
		if (!file || isProcessing || result) return;
		isProcessing = true;
		errorMessage = '';
		const f = format;
		const s = smart;
		const started = performance.now();
		const track = { format: f, smart: s, original_bytes: src.bytes };

		try {
			const jwt = await getSessionToken();
			const query = `type=${f}${s ? '&smartCompress=1' : ''}&${clientQuery('tool_page')}`;
			const blob = await withRetry(
				() =>
					new Promise<Blob>((resolve, reject) => {
						phase = 'uploading';
						uploadPercent = 0;
						const xhr = new XMLHttpRequest();
						xhr.open('POST', `${API_URL}/v1/squish?${query}`);
						xhr.setRequestHeader('Content-Type', src.type);
						if (jwt) xhr.setRequestHeader('Authorization', `Bearer ${jwt}`);
						xhr.responseType = 'blob';
						xhr.upload.onprogress = (e) => {
							uploadPercent = Math.min(Math.round((e.loaded / file.size) * 100), 100);
						};
						xhr.upload.onload = () => (phase = 'processing');
						xhr.onload = () => {
							const status = xhr.status;
							if (status >= 200 && status < 300) {
								resolve(xhr.response as Blob);
								return;
							}
							const refuse = (text: string) => {
								const reason = xhr.getResponseHeader('X-Mochify-Reject') ?? undefined;
								const { message } = uploadErrorMessage(status, text, reason);
								reject(Object.assign(new Error(message), { status }));
							};
							(xhr.response as Blob).text().then(refuse, () => refuse(''));
						};
						xhr.onerror = () =>
							reject(
								Object.assign(new Error('Lost connection. Please try again.'), { retryable: true })
							);
						xhr.send(file);
					}),
				'comparison'
			);
			// Charged from here on, whether or not the browser can show it.
			if (remaining !== null) remaining = Math.max(0, remaining - 1);

			const r = await toResult(blob, f);
			if (destroyed) {
				revoke(r.url);
				return;
			}
			results = { ...results, [keyFor(f, s)]: r };
			posthog.capture('comparison_completed', {
				...track,
				output_bytes: blob.size,
				ms: Math.round(performance.now() - started),
				plan: isGuest ? 'guest' : plan
			});
		} catch (e) {
			const status = (e as { status?: number })?.status ?? 0;
			if (status === 429) {
				// Not every 429 is an empty allowance, so ask before saying so.
				remaining = null;
				await recheck();
				if (remaining !== 0)
					errorMessage = 'Too many requests just now. Please wait a moment and try again.';
			} else {
				errorMessage = e instanceof Error ? e.message : 'Something went wrong. Please try again.';
			}
			posthog.capture('comparison_failed', { ...track, status });
		} finally {
			isProcessing = false;
		}
	}

	async function download() {
		if (!result?.blob) return;
		const about = { format, smart };
		const how = await saveFile(
			result.blob,
			`${photo.name.replace(/\.[^.]+$/, '')}_mochify.${format}`
		);
		if (how === 'cancelled' || how === 'tap-again') return;
		posthog.capture('comparison_downloaded', { ...about, method: how });
	}

	onMount(() => {
		void showSample(format);
		void refreshUsage();
	});
	onDestroy(() => {
		destroyed = true;
		reading++;
		for (const r of Object.values(results)) revoke(r.url);
		revoke(photo.url);
	});

	const fmtBytes = (n: number) =>
		n < 1024 * 1024
			? `${Math.max(1, Math.round(n / 1024))} KB`
			: `${(n / (1024 * 1024)).toFixed(1)} MB`;
	const images = (n: number) => `${n} image${n === 1 ? '' : 's'}`;

	const quiet =
		'rounded-2xl border border-[#FFE5EC] bg-mochi-blush px-6 py-3 font-semibold text-cocoa-deep transition-all hover:border-[#FFD6E0] hover:bg-mochi-strawberry active:scale-[0.98] disabled:opacity-50';
	const pink =
		'rounded-2xl bg-gradient-to-r from-mochi-pink to-[#E91E63] font-bold text-white shadow-md transition-all hover:from-[#E91E63] hover:to-[#C2185B] hover:shadow-lg active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60';
</script>

<svelte:window onfocus={onReturn} />
<svelte:document onvisibilitychange={onReturn} />

<div class="space-y-6">
	<label
		class="group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-[3px] border-dashed px-6 py-8 text-center transition-all duration-300 focus-within:border-mochi-pink {isDragging
			? 'border-mochi-pink bg-mochi-strawberry'
			: 'border-[#FFE5EC] bg-mochi-blush hover:border-[#FFD6E0]'}"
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
		<span class="text-lg font-semibold text-cocoa-deep">
			{isSample ? 'Try your own photo' : 'Compare another photo'}
		</span>
		<span class="mt-1 text-sm text-cocoa-milk">
			Drop it here or click to browse · JPG, PNG, WebP, AVIF, HEIC
		</span>
		<input
			bind:this={inputEl}
			type="file"
			accept="image/*,.heic,.heif,.hif,.jxl,.avif"
			class="sr-only"
			disabled={isProcessing}
			onchange={onInputChange}
		/>
	</label>

	<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
		<p class="min-w-0 truncate font-semibold text-cocoa-ink">
			{photo.name}
			<span class="font-medium text-cocoa-milk">
				· {photo.width} x {photo.height} · {fmtBytes(photo.bytes)}
			</span>
		</p>
		{#if isSample}
			<p class="text-cocoa-milk">
				Photo:
				<a
					href="https://unsplash.com/photos/modern-lounge-with-stone-fireplace-VCP-nypY4as"
					target="_blank"
					rel="noopener noreferrer"
					class="underline underline-offset-2 hover:text-mochi-pink"
				>
					Christian on Unsplash
				</a>. Trying the sample is free.
			</p>
		{:else}
			<button
				type="button"
				onclick={backToSample}
				disabled={isProcessing}
				class="text-cocoa-milk underline underline-offset-2 hover:text-mochi-pink disabled:opacity-50"
			>
				Back to the sample
			</button>
		{/if}
	</div>

	<div class="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
		<div class="flex flex-wrap gap-2" role="group" aria-label="Output format">
			{#each formats as f (f.id)}
				<button
					type="button"
					aria-pressed={format === f.id}
					disabled={isProcessing}
					onclick={() => chooseFormat(f.id)}
					class="rounded-xl border px-4 py-2 text-sm font-bold transition-all disabled:opacity-60 {format ===
					f.id
						? 'border-transparent bg-gradient-to-r from-mochi-pink to-[#E91E63] text-white shadow-sm'
						: 'border-[#FFE5EC] bg-mochi-blush text-cocoa-deep hover:border-[#FFD6E0] hover:bg-mochi-strawberry'}"
				>
					{f.label}
					<span class="ml-1 text-xs font-medium opacity-80">{f.detail}</span>
				</button>
			{/each}
		</div>
		{#if !isSample}
			<label class="flex shrink-0 cursor-pointer items-center gap-3 select-none">
				<input
					type="checkbox"
					bind:checked={smart}
					onchange={() => (errorMessage = '')}
					disabled={isProcessing}
					class="peer sr-only"
				/>
				<span
					aria-hidden="true"
					class="relative h-5 w-10 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-mochi-pink/40 {smart
						? 'bg-mochi-pink'
						: 'bg-[#FFD6E0]'}"
				>
					<span
						class="absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform {smart
							? 'translate-x-5'
							: ''}"
					></span>
				</span>
				<span class="text-sm font-semibold text-cocoa-deep">Smart Compress</span>
			</label>
		{/if}
	</div>

	<div aria-live="polite" class="empty:hidden">
		{#if errorMessage || heicHelp}
			<div
				class="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-700"
			>
				{#if heicHelp}
					Your browser can't show HEIC photos, so there is no original to compare with.
					<a href="/solutions/heif-to-jpg" class="font-bold underline underline-offset-2">
						Convert it to JPG first
					</a>, or open this page in Safari.
				{:else}
					{errorMessage}
				{/if}
			</div>
		{/if}
	</div>

	{#if walled}
		<div class="rounded-2xl border border-[#FFD6E0] bg-mochi-petal px-5 py-5">
			{#if isGuest}
				<p class="font-black text-cocoa-ink">You've used your free images for this month</p>
				<p class="mt-1 text-sm text-cocoa-deep">
					Guests get {GUEST_QUOTA} across all of Mochify, shared by everyone on the same connection. A
					free account gets its own {FREE_PLAN_QUOTA} a month. Your photo stays here while you sign up.
				</p>
				<div class="mt-4">
					<GoogleSignupInline
						next={returnTo}
						newTab
						trigger="comparison_limit"
						source="comparison_tool"
						emailHref={`/auth/register?next=${encodeURIComponent(returnTo)}`}
						onEmailClick={() =>
							posthog.capture('signup_cta_clicked', {
								trigger: 'comparison_limit',
								source: 'comparison_tool'
							})}
					/>
				</div>
			{:else if plan === 'free'}
				<p class="font-black text-cocoa-ink">You've used this month's free images</p>
				<p class="mt-1 text-sm text-cocoa-deep">
					A Day Pass gets you going again now, or <a
						href="/pricing"
						target="_blank"
						class="font-bold text-mochi-pink underline underline-offset-2"
					>
						see the monthly plans
					</a>.
				</p>
			{:else}
				<p class="font-black text-cocoa-ink">
					{plan === 'day'
						? "You've used all the images on your pass"
						: "You've used all your images for this period"}
				</p>
				<p class="mt-1 text-sm text-cocoa-deep">
					<a
						href="/pricing"
						target="_blank"
						class="font-bold text-mochi-pink underline underline-offset-2"
					>
						See your options
					</a> for more.
				</p>
			{/if}
			{#if plan === 'free' && dayPassEnabled()}
				<div class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
					<DayPassButton
						prewarm
						trigger="comparison_limit"
						source="comparison_tool"
						class="rounded-full bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-3.5 py-1.5 text-xs font-black text-white shadow-[0_2px_8px_rgba(240,98,146,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(240,98,146,0.5)]"
					>
						Get a Day Pass ({dayPassPrice})
					</DayPassButton>
					<p class="text-xs font-medium text-cocoa-deep/70">
						{DAY_PASS_OPS} images over 24 hours.{isGuest ? ' No signup needed.' : ''}
					</p>
				</div>
			{/if}
			<button
				type="button"
				onclick={recheck}
				class="mt-4 text-xs font-bold text-cocoa-milk underline underline-offset-2 hover:text-mochi-pink"
			>
				Already sorted? Check again
			</button>
		</div>
	{:else if !isSample && !result}
		<div>
			<button
				type="button"
				onclick={compare}
				disabled={isProcessing}
				class="w-full py-4 text-lg {pink}"
			>
				{#if isProcessing}
					{phase === 'uploading' ? `Uploading… ${uploadPercent}%` : 'Compressing…'}
				{:else}
					Compare as {label}
				{/if}
			</button>
			<p class="mt-2 text-center text-xs font-medium text-cocoa-milk">
				Each format uses one image{#if remaining !== null}. You have {images(remaining)} left{/if}.
				Going back to one you've tried is free.
			</p>
		</div>
	{/if}

	{#if result}
		<div class="grid grid-cols-3 gap-2 text-center sm:gap-3">
			<div class="rounded-2xl border border-[#FFE5EC] bg-mochi-blush px-2 py-4 sm:p-4">
				<p class="mb-1 text-xs font-bold tracking-wide text-cocoa-milk uppercase">Original</p>
				<p class="text-base font-black whitespace-nowrap text-cocoa-ink sm:text-xl">
					{fmtBytes(photo.bytes)}
				</p>
			</div>
			<div class="rounded-2xl border border-[#FFD6E0] bg-mochi-strawberry px-2 py-4 sm:p-4">
				<p class="mb-1 text-xs font-bold tracking-wide text-mochi-pink uppercase">
					{savedBytes >= 0 ? 'Saved' : 'Larger by'}
				</p>
				<p
					class="text-base font-black whitespace-nowrap sm:text-xl {savedBytes >= 0
						? 'text-mochi-pink'
						: 'text-amber-500'}"
				>
					{Math.abs(savedPercent)}%
				</p>
			</div>
			<div class="rounded-2xl border border-[#FFE5EC] bg-mochi-blush px-2 py-4 sm:p-4">
				<p class="mb-1 text-xs font-bold tracking-wide text-cocoa-milk uppercase">{label}</p>
				<p class="text-base font-black whitespace-nowrap text-cocoa-ink sm:text-xl">
					{fmtBytes(result.bytes)}
				</p>
			</div>
		</div>
	{/if}

	<!-- The sample's slider appears after hydration; hold its space. -->
	<div class={isSample ? 'min-h-[24rem] sm:min-h-[36rem]' : ''}>
		{#if result}
			<CompareSlider
				before={photo.url}
				after={result.url}
				width={result.width}
				height={result.height}
				beforeLabel="Original"
				afterLabel={label}
			/>
			{#if result.decoded}
				<p class="mt-2 text-xs text-cocoa-milk">
					Your browser can't show JXL yet, so this preview was decoded on the page.{isSample
						? ''
						: ' The download is the real JXL file.'}
				</p>
			{/if}
		{:else if !isSample}
			<img
				src={photo.url}
				alt="Your original"
				draggable="false"
				class="block max-h-[55vh] w-full rounded-2xl border border-[#FFE5EC] bg-mochi-blush object-contain"
			/>
		{/if}
	</div>

	{#if result?.blob}
		<button type="button" onclick={download} class="w-full py-3 {pink}">Download {label}</button>
	{/if}

	{#if result}
		<div class="border-t border-[#FFE5EC] pt-5 text-center">
			<p class="mb-3 text-sm text-cocoa-milk">Happy with the quality?</p>
			<a href="/" class="inline-block text-sm {quiet}">Compress a batch of photos</a>
		</div>
	{/if}
</div>
