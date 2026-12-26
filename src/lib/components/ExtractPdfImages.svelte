<script lang="ts">
	import { env } from '$env/dynamic/public';
	import { getSessionToken, getPlan, invalidatePlanCache } from '$lib/user';
	import { posthog } from '$lib/analytics';
	import DayPassButton from '$lib/components/DayPassButton.svelte';
	import { dayPassEnabled } from '$lib/dayPass';
	import { formatPrice, USD_PRICES } from '$lib/currency';
	import { clientQuery } from '$lib/apiClient';
	import { withRetry } from '$lib/uploadRetry';
	import {
		getPdfPreview,
		releasePdfPreview,
		pdfPageCap,
		PDF_MAX_PAGES,
		PDF_FREE_EXTRACT_PAGES,
		PDF_FREE_EXTRACT_BYTES
	} from '$lib/pdfPreview';
	import LazyMochi, { loadMochi } from '$lib/components/mochi/LazyMochi.svelte';
	import type { MochiPose } from '$lib/components/mochi/pose';

	const API_URL = env.PUBLIC_API_URL || 'https://api.mochify.app';
	const MAX_PDF_BYTES = 100 * 1024 * 1024;

	type OutputType = 'original' | 'jpg' | 'png' | 'webp' | 'avif';
	const typeOptions: { value: OutputType; label: string }[] = [
		{ value: 'original', label: 'Original' },
		{ value: 'jpg', label: 'JPG' },
		{ value: 'png', label: 'PNG' },
		{ value: 'webp', label: 'WebP' },
		{ value: 'avif', label: 'AVIF' }
	];
	const widthOptions = [
		{ value: 0, label: 'Full size' },
		{ value: 2000, label: '2000px' },
		{ value: 1200, label: '1200px' },
		{ value: 800, label: '800px' }
	];

	let file: File | null = $state(null);
	let pages: number | null = $state(null);
	let thumb = $state('');
	let type: OutputType = $state('original');
	let maxWidth = $state(0);
	let isDragging = $state(false);
	let isProcessing = $state(false);
	let phase: 'uploading' | 'processing' = $state('uploading');
	let uploadPercent = $state(0);
	let errorMessage = $state('');
	let successMessage = $state('');
	let errorPose: MochiPose | null = $state(null);
	let fileInputEl: HTMLInputElement | null = $state(null);

	// The Day Pass, offered on the wall itself. `offer` names which wall it was,
	// for the button's trigger; the local price loads only once it shows.
	let offer: 'limit' | 'quota' | null = $state(null);
	let isGuest = $state(true);
	let localPrices = $state<{ currency: string; prices: Record<string, number> } | null>(null);
	let pricesRequested = false;
	const dayPassPrice = $derived(
		formatPrice(localPrices?.prices?.dayPass ?? USD_PRICES.dayPass, localPrices?.currency ?? 'usd')
	);

	async function showOffer(kind: 'limit' | 'quota') {
		if (!dayPassEnabled()) return;
		isGuest = !(await getSessionToken());
		offer = kind;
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
		successMessage = '';
		errorPose = null;
		offer = null;
	}

	function clearFile() {
		if (file) releasePdfPreview(file);
		file = null;
		pages = null;
		thumb = '';
	}

	// Why core would refuse this PDF, or null. Asked before any upload, and again
	// on submit, since the visitor may have bought a pass in between.
	async function limitReason(f: File, count: number | null): Promise<string | null> {
		const plan = await getPlan();
		if (plan === 'free' && f.size > PDF_FREE_EXTRACT_BYTES)
			return 'This PDF is over the 20 MB free limit. A Day Pass or a paid plan takes up to 100 MB.';
		const cap = pdfPageCap(plan, 'extract') ?? PDF_MAX_PAGES;
		if (count === null || count <= cap) return null;
		return count > PDF_MAX_PAGES
			? `This PDF has ${count} pages, and ${PDF_MAX_PAGES} is the most we can process.`
			: `This PDF has ${count} pages, and the free limit is ${PDF_FREE_EXTRACT_PAGES}. A Day Pass or a paid plan takes up to ${PDF_MAX_PAGES}.`;
	}

	async function checkLimits(f: File, count: number | null): Promise<boolean> {
		const reason = await limitReason(f, count);
		if (file !== f) return false;
		if (!reason) return true;
		errorMessage = reason;
		errorPose = 'sheepish';
		const overAll = count !== null && count > PDF_MAX_PAGES;
		if (!overAll && (await getPlan()) === 'free') void showOffer('limit');
		posthog.capture('pdf_extract_limit_shown', { pages: count ?? undefined, size: f.size });
		return false;
	}

	async function addFile(list: FileList | File[]) {
		if (isProcessing) return;
		if (offer) invalidatePlanCache();
		clearMessages();
		const all = Array.from(list);
		const f = all.find((x) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
		if (!f) {
			errorMessage = 'Please add a PDF file.';
			return;
		}
		if (f.size > MAX_PDF_BYTES) {
			errorMessage = 'This PDF is over 100 MB, which is the most we can process.';
			return;
		}
		clearFile();
		file = f;
		void loadMochi();
		const preview = await getPdfPreview(f);
		// Replaced or removed while the first page was rendering.
		if (file !== f) return;
		pages = preview.pages;
		thumb = preview.thumbUrl ?? '';
		await checkLimits(f, preview.pages);
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		isDragging = false;
		if (e.dataTransfer?.files?.length) void addFile(e.dataTransfer.files);
	}

	function onInputChange() {
		if (!fileInputEl?.files?.length) return;
		const selected = Array.from(fileInputEl.files);
		fileInputEl.value = '';
		void addFile(selected);
	}

	// Core's messages for this op are written for API callers (minSize, op=...).
	function friendlyError(status: number, text: string): string {
		if (text.startsWith('No extractable images'))
			return "We couldn't find any images to pull out of this PDF. Pages made only of text and drawings have none, and a few image types, such as some black-and-white scans, can't be extracted yet.";
		if (text.startsWith('Could not read PDF'))
			return "We couldn't read this PDF. If it opens with a password, remove the password and try again.";
		if (status === 413 && /too large|more image data/.test(text))
			return 'This PDF holds more image data than we can return in one go. Try a smaller size.';
		return text || 'Something went wrong. Please try again.';
	}

	type Extracted = { blob: Blob; images: number | null; skipped: number };

	async function extract() {
		const f = file;
		if (!f || isProcessing) return;
		// Set before the first await, so a double click cannot start two runs.
		isProcessing = true;
		if (offer) invalidatePlanCache();
		clearMessages();
		phase = 'uploading';
		uploadPercent = 0;

		try {
			if (!(await checkLimits(f, pages))) return;
			const jwt = await getSessionToken();
			const params = new URLSearchParams({ op: 'extract', type, quality: '85' });
			if (maxWidth > 0) params.set('maxWidth', String(maxWidth));

			const result = await withRetry(
				() =>
					new Promise<Extracted>((resolve, reject) => {
						phase = 'uploading';
						uploadPercent = 0;
						const fail = (message: string, extra: { status?: number; retryable?: boolean }) =>
							reject(Object.assign(new Error(message), extra));
						const xhr = new XMLHttpRequest();
						xhr.open('POST', `${API_URL}/v1/pdf?${params}&${clientQuery('tool_page')}`);
						xhr.setRequestHeader('Content-Type', 'application/pdf');
						if (jwt) xhr.setRequestHeader('Authorization', `Bearer ${jwt}`);
						xhr.responseType = 'blob';
						xhr.upload.onprogress = (e) => {
							uploadPercent = Math.min(Math.round((e.loaded / f.size) * 100), 100);
						};
						xhr.upload.onload = () => {
							phase = 'processing';
						};
						xhr.onload = () => {
							const status = xhr.status;
							if (status >= 200 && status < 300) {
								const count = Number(xhr.getResponseHeader('X-Mochify-Images'));
								resolve({
									blob: xhr.response as Blob,
									images: count > 0 ? count : null,
									skipped: Number(xhr.getResponseHeader('X-Mochify-Skipped')) || 0
								});
								return;
							}
							(xhr.response as Blob).text().then(
								(text) => fail(friendlyError(status, text.trim()), { status }),
								() => fail(friendlyError(status, ''), { status })
							);
						};
						xhr.onerror = () =>
							fail('Lost connection while reading your PDF. Please try again.', {
								retryable: true
							});
						xhr.send(f);
					}),
				'pdf_extract_solution'
			);

			const url = URL.createObjectURL(result.blob);
			const a = document.createElement('a');
			a.style.display = 'none';
			a.href = url;
			a.download = `${f.name.replace(/\.pdf$/i, '')}_images.zip`;
			document.body.appendChild(a);
			a.click();
			setTimeout(() => {
				URL.revokeObjectURL(url);
				a.remove();
			}, 100);

			posthog.capture('pdf_extract_solution_completed', {
				images: result.images ?? undefined,
				skipped: result.skipped,
				pages: pages ?? undefined,
				type,
				max_width: maxWidth || undefined,
				plan: await getPlan()
			});
			const n = result.images;
			successMessage = n
				? `${n} image${n === 1 ? '' : 's'} extracted. Your ZIP is downloading.`
				: 'Images extracted. Your ZIP is downloading.';
			clearFile();
		} catch (e) {
			const status = (e as { status?: number })?.status ?? 0;
			if (status === 429) {
				const jwt = await getSessionToken();
				errorMessage = jwt
					? "You've used this month's allowance. A bigger plan or a Day Pass gets you going again."
					: "You've used your free images for this month. A free account gives you 25 a month.";
				errorPose = 'sheepish';
				// A subscriber out of allowance is not the Day Pass's buyer.
				if ((await getPlan()) === 'free') void showOffer('quota');
			} else {
				errorMessage = e instanceof Error ? e.message : 'Something went wrong. Please try again.';
				errorPose = 'dizzy';
			}
			posthog.capture('pdf_extract_solution_failed', { status, pages: pages ?? undefined, type });
		} finally {
			isProcessing = false;
		}
	}

	const chip = (on: boolean) =>
		`rounded-full px-3.5 py-1.5 text-xs font-bold transition-all disabled:opacity-40 ${
			on ? 'bg-mochi-pink text-white shadow-sm' : 'bg-pink-50 text-mochi-pink-ink hover:bg-pink-100'
		}`;
</script>

<div class="rounded-3xl border border-pink-50 bg-white p-6 shadow-sm sm:p-8">
	<label
		class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors focus-within:border-mochi-pink {isDragging
			? 'border-mochi-pink bg-mochi-blush'
			: 'border-pink-200 hover:border-mochi-pink hover:bg-mochi-petal'}"
		ondragover={(e) => {
			e.preventDefault();
			isDragging = true;
		}}
		ondragleave={() => (isDragging = false)}
		ondrop={onDrop}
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
		<span class="font-black text-cocoa-ink">Drop a PDF here, or click to choose</span>
		<span class="text-xs text-cocoa-milk">
			Free up to {PDF_FREE_EXTRACT_PAGES} pages and 20 MB · processed in memory, never stored
		</span>
		<input
			bind:this={fileInputEl}
			type="file"
			accept=".pdf,application/pdf"
			class="sr-only"
			disabled={isProcessing}
			onchange={onInputChange}
		/>
	</label>

	{#if file}
		<div
			class="mt-5 flex items-center gap-3 rounded-xl border border-pink-50 bg-mochi-bg px-4 py-2.5"
		>
			{#if thumb}
				<img
					src={thumb}
					alt=""
					class="h-12 w-10 shrink-0 rounded border border-pink-50 object-cover"
				/>
			{/if}
			<div class="min-w-0 flex-1">
				<p class="truncate text-sm font-semibold text-cocoa-ink">{file.name}</p>
				<p class="text-xs text-cocoa-milk">
					{fmtBytes(file.size)}{pages ? ` · ${pages} page${pages === 1 ? '' : 's'}` : ''}
				</p>
			</div>
			<button
				type="button"
				onclick={() => {
					clearFile();
					clearMessages();
				}}
				disabled={isProcessing}
				class="shrink-0 p-1 text-cocoa-milk/60 transition-colors hover:text-red-500 disabled:opacity-40"
				aria-label="Remove {file.name}"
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

		<div class="mt-6 space-y-4">
			<div class="flex flex-wrap items-center gap-3" role="group" aria-label="Image format">
				<span class="w-16 text-xs font-black tracking-widest text-cocoa-milk uppercase">
					Format
				</span>
				<div class="flex flex-wrap gap-2">
					{#each typeOptions as opt (opt.value)}
						<button
							type="button"
							aria-pressed={type === opt.value}
							onclick={() => (type = opt.value)}
							disabled={isProcessing}
							class={chip(type === opt.value)}
						>
							{opt.label}
						</button>
					{/each}
				</div>
			</div>
			<div class="flex flex-wrap items-center gap-3" role="group" aria-label="Maximum width">
				<span class="w-16 text-xs font-black tracking-widest text-cocoa-milk uppercase">Width</span>
				<div class="flex flex-wrap gap-2">
					{#each widthOptions as opt (opt.value)}
						<button
							type="button"
							aria-pressed={maxWidth === opt.value}
							onclick={() => (maxWidth = opt.value)}
							disabled={isProcessing}
							class={chip(maxWidth === opt.value)}
						>
							{opt.label}
						</button>
					{/each}
				</div>
			</div>
			<p class="text-xs text-cocoa-deep/70">
				{#if type === 'original' && maxWidth === 0}
					Photos come out exactly as they were stored. Other images are saved as PNG.
				{:else if maxWidth > 0}
					Images wider than {maxWidth}px are made smaller. Nothing is enlarged.
				{:else}
					Every image is converted to {typeOptions.find((o) => o.value === type)?.label} at its full size.
				{/if}
			</p>
		</div>

		<button
			type="button"
			onclick={extract}
			disabled={isProcessing}
			class="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-mochi-pink px-6 py-3.5 font-black text-white shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-mochi-pink-deep hover:shadow-pink-300/50 disabled:opacity-60 disabled:hover:translate-y-0"
		>
			{#if isProcessing}
				<LazyMochi pose="squish" size={28} />
				<span>
					{phase === 'uploading' ? `Uploading… ${uploadPercent}%` : 'Pulling out the images…'}
				</span>
			{:else}
				Extract images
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
		{#if successMessage}
			<div
				class="mt-4 flex items-center gap-2 rounded-2xl border border-green-100 bg-matcha-cream px-4 py-3"
			>
				<LazyMochi pose="done" size={32} class="-my-1" />
				<p class="text-xs font-bold text-matcha-ink">{successMessage}</p>
			</div>
		{/if}
	</div>
	{#if offer}
		<div class="mt-3 flex flex-col items-start gap-1">
			<DayPassButton
				prewarm
				trigger={offer === 'limit' ? 'pdf_extract_limit' : 'pdf_extract_quota'}
				source="pdf_extract_tool"
				class="rounded-full bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-3.5 py-1.5 text-xs font-black text-white shadow-[0_2px_8px_rgba(240,98,146,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(240,98,146,0.5)]"
			>
				Get a Day Pass ({dayPassPrice})
			</DayPassButton>
			<p class="text-xs font-medium text-cocoa-deep/70">
				{isGuest ? 'No signup needed. ' : ''}PDFs up to {PDF_MAX_PAGES} pages and 100 MB for 24 hours.
				No subscription.
			</p>
		</div>
	{/if}
</div>
