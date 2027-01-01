<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { posthog } from '$lib/analytics';
	import { opensOnScreen, saveFile } from '$lib/saveFile';
	import { zipBlobs } from '$lib/zipWorker';
	import { cleanName, zipNames } from '$lib/cleanNames';
	import { PdfMetaClient, type PdfFailure } from '$lib/pdfMeta/client';
	import type { FoundId, LeftId, PdfReport } from '$lib/pdfMeta/pdf';
	import LazyMochi, { loadMochi } from '$lib/components/mochi/LazyMochi.svelte';
	import ShareTool from '$lib/components/ShareTool.svelte';

	// The PDF metadata remover (content-ops scope 2026-12-31, B1). Same rule as
	// the EXIF tools: no byte of a file and no value read from one leaves the
	// tab. Analytics carry counts and reasons only, and everything read from a
	// file sits inside `ph-no-capture`. Never add a server fallback.

	const MAX_FILES = 50;
	const MAX_BYTES = 100 * 1024 * 1024;
	const MAX_TOTAL = 500 * 1024 * 1024;

	type Item = {
		id: number;
		file: File;
		report?: PdfReport;
		skip?: PdfFailure | 'too-big';
		/** Signed files are cleaned only when the visitor says so. */
		agreed: boolean;
		result?: { blob: Blob; after: PdfReport };
	};

	const SKIP: Record<PdfFailure | 'too-big', string> = {
		'not-pdf': 'This is not a PDF.',
		locked:
			'This PDF is locked with a password or permissions, so it cannot be cleaned. Save an unlocked copy in the app that made it, then try again.',
		damaged:
			'This PDF is damaged, so it cannot be rewritten safely. Open it in a PDF reader, save it as a new PDF, then try again.',
		memory:
			'Your browser ran out of memory on this PDF. Close other tabs, or try it on a computer.',
		'too-big': 'This PDF is over 100 MB.'
	};

	const FOUND: Record<FoundId, (n: number) => string> = {
		properties: () => 'Document properties',
		xmp: () => 'XMP metadata',
		objects: (n) => `XMP metadata on ${n} ${n === 1 ? 'item' : 'items'} inside the pages`,
		private: (n) => `Private app data in ${n} ${n === 1 ? 'place' : 'places'}`,
		thumbnails: (n) => `${n} page ${n === 1 ? 'thumbnail' : 'thumbnails'}`,
		versions: (n) => `Leftovers from ${n} earlier ${n === 1 ? 'save' : 'saves'}`
	};
	const LEFT: Record<LeftId, (n: number) => string> = {
		comments: (n) => `${n} ${n === 1 ? 'comment or markup' : 'comments and markups'}`,
		attachments: (n) => `${n} attached ${n === 1 ? 'file' : 'files'}`,
		forms: (n) => `${n} filled-in form ${n === 1 ? 'field' : 'fields'}`,
		scripts: (n) => `${n} ${n === 1 ? 'script' : 'scripts'}`,
		photos: (n) => `Camera or editing data inside ${n} ${n === 1 ? 'picture' : 'pictures'}`,
		signatures: (n) => `${n} digital ${n === 1 ? 'signature' : 'signatures'}`
	};

	let items = $state<Item[]>([]);
	let nextId = 0;
	let isReading = $state(false);
	let isRemoving = $state(false);
	let isZipping = $state(false);
	/** Kept, so a second tap does not build it again. */
	let zip: Blob | null = null;
	let tapAgain = $state(false);
	let progress = $state(0);
	let isDragging = $state(false);
	let notice = $state('');
	let ran = $state(false);
	let fileInputEl: HTMLInputElement | null = $state(null);
	const client = new PdfMetaClient();

	const ready = $derived(items.filter((i) => i.report && (!i.report.signed || i.agreed)));
	const unsure = $derived(items.filter((i) => i.report?.signed && !i.agreed));
	const done = $derived(items.filter((i) => i.result));
	const totalBytes = $derived(items.reduce((n, i) => n + i.file.size, 0));

	onMount(() => posthog.capture('pdf_metadata_opened'));
	onDestroy(() => client.close());

	const fmtBytes = (n: number) =>
		n < 1024 * 1024
			? `${Math.max(1, Math.round(n / 1024))} KB`
			: `${(n / (1024 * 1024)).toFixed(1)} MB`;
	const pagesOf = (r: PdfReport) => `${r.pages} ${r.pages === 1 ? 'page' : 'pages'}`;
	const sizeLine = (i: Item) =>
		fmtBytes(i.file.size) +
		(i.result ? ` → ${fmtBytes(i.result.blob.size)}` : '') +
		(i.report ? ` · ${pagesOf(i.report)}` : '');

	async function add(files: File[]) {
		if (!files.length || isReading || isRemoving) return;
		if (ran) clear();
		notice = '';
		const fits: File[] = [];
		let total = totalBytes;
		for (const f of files) {
			if (items.length + fits.length >= MAX_FILES) {
				notice = `A batch holds up to ${MAX_FILES} PDFs. The rest were not added.`;
				break;
			}
			if (f.size <= MAX_BYTES && total + f.size > MAX_TOTAL) {
				notice = 'A batch holds up to 500 MB. The PDFs past that were not added.';
				break;
			}
			if (f.size <= MAX_BYTES) total += f.size;
			fits.push(f);
		}
		if (!fits.length) return;
		void loadMochi();

		isReading = true;
		const start = items.length;
		items.push(...fits.map((file) => ({ id: nextId++, file, agreed: false })));
		for (let k = start; k < items.length; k++) {
			const item = items[k];
			progress = k - start + 1;
			if (item.file.size > MAX_BYTES) {
				item.skip = 'too-big';
				continue;
			}
			const r = await client.run('read', item.file);
			if (r.ok) item.report = r.report;
			else item.skip = r.code;
		}
		isReading = false;

		const added = items.slice(start);
		posthog.capture('pdf_metadata_files_added', {
			count: added.length,
			batch: items.length,
			signed: added.filter((i) => i.report?.signed).length,
			with_metadata: added.filter((i) => i.report?.found.length).length,
			with_versions: added.filter((i) => i.report?.found.some((f) => f.id === 'versions')).length,
			...reasons(added)
		});
	}

	/** Why files were refused, as counts. */
	function reasons(list: Item[]): Record<string, number> {
		const out: Record<string, number> = {};
		for (const i of list)
			if (i.skip) {
				const key = `failed_${i.skip.replace('-', '_')}`;
				out[key] = (out[key] ?? 0) + 1;
			}
		return out;
	}

	async function run() {
		if (!ready.length || isRemoving || isReading) return;
		isRemoving = true;
		notice = '';
		const todo = ready;
		for (let k = 0; k < todo.length; k++) {
			const item = todo[k];
			progress = k + 1;
			const r = await client.run('clean', item.file);
			if (r.ok && r.blob) item.result = { blob: r.blob, after: r.report };
			else if (!r.ok) {
				item.report = undefined;
				item.skip = r.code;
			}
		}
		isRemoving = false;
		ran = true;
		posthog.capture('pdf_metadata_removed', {
			count: todo.length,
			cleaned: todo.filter((i) => i.result).length,
			partial: todo.filter((i) => i.result?.after.found.length).length,
			signed: todo.filter((i) => i.result && i.report?.signed).length,
			signed_left_out: unsure.length,
			...reasons(todo)
		});
	}

	async function downloadOne(item: Item) {
		if (!item.result) return;
		const how = await saveFile(item.result.blob, cleanName(item.file.name));
		if (how === 'cancelled' || how === 'tap-again') return;
		posthog.capture('pdf_metadata_downloaded', { kind: 'single', count: 1, method: how });
	}

	async function downloadZip() {
		if (!done.length || isZipping) return;
		isZipping = true;
		try {
			if (!zip) {
				const names = zipNames(done.map((i) => i.file.name));
				zip = await zipBlobs(done.map((i, k) => ({ name: names[k], blob: i.result!.blob })));
			}
			const how = await saveFile(zip, 'mochify-clean-pdfs.zip');
			tapAgain = how === 'tap-again';
			if (tapAgain || how === 'cancelled') return;
			posthog.capture('pdf_metadata_downloaded', { kind: 'zip', count: done.length, method: how });
		} catch {
			notice = 'The ZIP could not be made. You can still download the PDFs one by one.';
		} finally {
			isZipping = false;
		}
	}

	function clear() {
		items = [];
		ran = false;
		zip = null;
		tapAgain = false;
		notice = '';
		progress = 0;
		if (fileInputEl) fileInputEl.value = '';
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		isDragging = false;
		add([...(e.dataTransfer?.files ?? [])]);
	}

	function onInputChange() {
		add([...(fileInputEl?.files ?? [])]);
		if (fileInputEl) fileInputEl.value = '';
	}
</script>

{#snippet leftList(r: PdfReport, heading: string)}
	{#if r.left.length || r.pdfa}
		<div>
			<p class="font-bold text-cocoa-ink">{heading}</p>
			<ul class="mt-1 list-disc space-y-0.5 pl-5">
				{#each r.left as l (l.id)}
					<li class="break-words">
						{LEFT[l.id](l.count)}{#if l.names.length}{l.id === 'comments' || l.id === 'signatures'
								? ' by '
								: ': '}{l.names.join(', ')}{/if}
					</li>
				{/each}
				{#if r.pdfa}
					<li>The {r.pdfa} label, which archives and courts check for</li>
				{/if}
			</ul>
		</div>
	{/if}
{/snippet}

<div class="rounded-3xl border border-pink-50 bg-white p-5 shadow-sm sm:p-8">
	{#if !ran}
		<label
			class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 text-center transition-colors focus-within:border-mochi-pink {items.length
				? 'py-6'
				: 'py-12'} {isDragging
				? 'border-mochi-pink bg-mochi-blush'
				: 'border-pink-200 hover:border-mochi-pink hover:bg-mochi-petal'}"
			ondragover={(e) => {
				e.preventDefault();
				isDragging = true;
			}}
			ondragleave={() => (isDragging = false)}
			ondrop={onDrop}
		>
			<input
				bind:this={fileInputEl}
				type="file"
				multiple
				accept=".pdf,application/pdf"
				class="sr-only"
				disabled={isReading || isRemoving}
				onchange={onInputChange}
			/>
			<span
				class="flex h-12 w-12 items-center justify-center rounded-2xl bg-mochi-strawberry text-mochi-pink"
			>
				<svg
					class="h-6 w-6"
					fill="none"
					stroke="currentColor"
					viewBox="0 0 24 24"
					stroke-width="2"
					aria-hidden="true"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
					/>
				</svg>
			</span>
			{#if isReading}
				<span class="font-bold text-cocoa-ink" aria-live="polite">Reading PDF {progress}…</span>
			{:else}
				<span class="font-bold text-cocoa-ink">
					{items.length ? 'Add more PDFs' : 'Drop PDFs here'} or
					<span class="text-mochi-pink">browse</span>
				</span>
				<span class="text-xs text-cocoa-milk">
					Up to {MAX_FILES} PDFs or 500 MB at a time, 100 MB each
				</span>
			{/if}
			<span class="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-matcha-ink">
				<span class="h-1.5 w-1.5 rounded-full bg-matcha-dark"></span>
				Cleaned in your browser. Your PDFs are not uploaded.
			</span>
		</label>
	{/if}

	{#if notice}
		<div
			class="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
			role="status"
		>
			<LazyMochi pose="sheepish" size={28} class="-my-0.5 shrink-0" />
			<p>{notice}</p>
		</div>
	{/if}

	{#if items.length}
		<div class="ph-no-capture space-y-5 {ran ? '' : 'mt-6'}">
			{#if ran}
				<div class="space-y-3 rounded-2xl border border-pink-100 bg-mochi-blush p-4">
					<div class="flex items-start gap-3">
						<LazyMochi pose={done.length ? 'done' : 'sheepish'} size={32} class="mt-0.5 shrink-0" />
						<p class="font-bold text-cocoa-ink" aria-live="polite">
							{#if done.length}
								Done. {done.length}
								{done.length === 1 ? 'PDF' : 'PDFs'} ready. We read each new file back: the pages are
								unchanged, and what is still inside is listed below.
							{:else}
								No PDF could be cleaned. The reasons are below, and your files were not changed.
							{/if}
						</p>
					</div>
					<div class="flex flex-wrap gap-2">
						{#if done.length > 1}
							<button
								type="button"
								onclick={downloadZip}
								disabled={isZipping}
								class="rounded-full bg-mochi-pink px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-mochi-pink-deep disabled:opacity-50"
							>
								{isZipping
									? 'Making the ZIP…'
									: tapAgain
										? 'ZIP ready. Tap to save'
										: `Download all as ZIP (${done.length})`}
							</button>
						{:else if done.length === 1}
							<button
								type="button"
								onclick={() => downloadOne(done[0])}
								class="rounded-full bg-mochi-pink px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-mochi-pink-deep"
							>
								Download PDF
							</button>
						{/if}
						<button
							type="button"
							onclick={clear}
							class="rounded-full border border-pink-100 bg-white px-4 py-2.5 text-sm font-bold text-cocoa-ink shadow-sm transition-all hover:border-mochi-pink hover:text-mochi-pink"
						>
							Clean more PDFs
						</button>
					</div>
					{#if done.length && opensOnScreen('application/pdf')}
						<p class="text-sm text-cocoa-deep">
							The PDF opens on screen. Tap Share, then Save to Files.
						</p>
					{/if}
					{#if done.length}
						<div class="flex flex-wrap gap-x-5 gap-y-2">
							<a
								href="/solutions/compress-pdf"
								class="text-sm font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
							>
								Too big to email? Compress a PDF
							</a>
							<ShareTool
								path="/solutions/pdf-metadata-remover"
								title="PDF Metadata Remover"
								tool="pdf-metadata-remover"
							/>
						</div>
					{/if}
				</div>
			{/if}

			<ul class="divide-y divide-pink-50 rounded-2xl border border-pink-50">
				{#each items as item (item.id)}
					{const r = $derived(item.report)}
					<li class="space-y-2 px-4 py-3 text-sm text-cocoa-deep">
						<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
							<div class="min-w-0 flex-1">
								<p class="truncate font-bold text-cocoa-ink">{item.file.name}</p>
								<p class="text-xs text-cocoa-milk">
									{sizeLine(item)}
								</p>
							</div>
							{#if item.result && done.length > 1}
								<button
									type="button"
									onclick={() => downloadOne(item)}
									aria-label="Download {cleanName(item.file.name)}"
									class="rounded-full border border-pink-100 bg-white px-3 py-1.5 text-xs font-bold text-cocoa-ink transition-all hover:border-mochi-pink hover:text-mochi-pink"
								>
									Download
								</button>
							{/if}
						</div>

						{#if item.skip}
							<p>
								<span class="font-bold text-red-700">Not cleaned.</span>
								{SKIP[item.skip]}
							</p>
						{:else if item.result && r}
							{const after = $derived(item.result.after)}
							<p>
								{#if r.found.length}
									<span class="font-bold text-matcha-ink">Removed:</span>
									{r.found
										.filter((f) => !after.found.some((a) => a.id === f.id))
										.map((f) => FOUND[f.id](f.count))
										.join(', ')}.
								{:else}
									No document metadata was found. The file ID was replaced.
								{/if}
							</p>
							{#if after.found.length}
								<p class="font-bold text-amber-900">
									Some is still there: {after.found.map((f) => FOUND[f.id](f.count)).join(', ')}.
								</p>
							{/if}
							{#if r.signed}
								<p class="font-bold text-amber-900">The digital signature is no longer valid.</p>
							{/if}
							{@render leftList(after, 'Still in the file')}
						{:else if ran && r?.signed}
							<p>
								<span class="font-bold text-amber-900">Left out.</span> It is digitally signed and you
								did not choose to clean it.
							</p>
						{:else if r}
							{#if r.found.length}
								<div>
									<p class="font-bold text-cocoa-ink">Will be removed</p>
									<ul class="mt-1 space-y-1">
										{#each r.found as f (f.id)}
											<li>
												{#if f.fields.length}
													<details open={items.length === 1}>
														<summary
															class="cursor-pointer rounded font-medium hover:text-mochi-pink-deep"
														>
															{FOUND[f.id](f.count)}
														</summary>
														<dl class="mt-1 mb-2 space-y-0.5 pl-4 text-xs">
															{#each f.fields as field, k (k)}
																<div class="flex gap-2">
																	<dt class="w-32 shrink-0 text-cocoa-milk">{field.label}</dt>
																	<dd class="min-w-0 font-medium break-words text-cocoa-ink">
																		{field.value}
																	</dd>
																</div>
															{/each}
														</dl>
													</details>
												{:else}
													{FOUND[f.id](f.count)}
												{/if}
											</li>
										{/each}
									</ul>
								</div>
							{:else}
								<p>No document metadata found. Only the file ID would be replaced.</p>
							{/if}
							{@render leftList(r, 'Will stay in the file')}
							{#if r.signed}
								<label
									class="flex cursor-pointer items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900"
								>
									<input
										type="checkbox"
										bind:checked={item.agreed}
										disabled={isRemoving}
										class="mt-0.5 h-4 w-4 shrink-0 accent-mochi-pink"
									/>
									<span>
										<strong>This PDF is digitally signed.</strong> Any change breaks the signature. Tick
										to clean it anyway.
									</span>
								</label>
							{/if}
						{/if}
					</li>
				{/each}
			</ul>

			{#if !ran}
				<div class="flex flex-wrap items-center gap-3">
					<button
						type="button"
						onclick={run}
						disabled={isReading || isRemoving || !ready.length}
						class="inline-flex items-center gap-2 rounded-full bg-mochi-pink px-6 py-3 font-bold text-white shadow-sm transition-colors hover:bg-mochi-pink-deep disabled:cursor-not-allowed disabled:opacity-50"
					>
						{#if isRemoving}
							<LazyMochi pose="squish" size={24} />
						{/if}
						<span>
							{isRemoving
								? `Removing ${progress} of ${ready.length}…`
								: ready.length > 1
									? `Remove metadata from ${ready.length} PDFs`
									: 'Remove metadata'}
						</span>
					</button>
					<button
						type="button"
						onclick={clear}
						disabled={isReading || isRemoving}
						class="ml-auto text-sm font-bold text-cocoa-milk transition-colors hover:text-mochi-pink disabled:opacity-50"
					>
						Clear
					</button>
				</div>
			{/if}
		</div>
	{/if}
</div>
