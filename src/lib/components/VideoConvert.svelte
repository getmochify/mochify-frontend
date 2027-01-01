<script lang="ts">
	import { onDestroy } from 'svelte';
	import { posthog } from '$lib/analytics';
	import { deliverFile } from '$lib/saveFile';
	import { isChunkLoadError, recoverFromStaleChunk } from '$lib/chunkRecovery';
	import { convertInWorker, createVideoWorker, type ConvertError } from '$lib/videoWorker';
	import type { AudioCodec, VideoCodec } from 'mediabunny';
	import LazyMochi, { loadMochi } from '$lib/components/mochi/LazyMochi.svelte';
	import type { MochiPose } from '$lib/components/mochi/pose';

	let {
		output = 'mp4',
		accept = '.mp4,.webm,.mkv,.mov,.avi,.m4v,video/*',
		maxFiles = 10,
		formatLabel = '',
		videoCodec,
		audioCodec,
		audioBitrates,
		copyFallback
	}: {
		output?: string;
		accept?: string;
		maxFiles?: number;
		formatLabel?: string;
		/** Force this video codec; otherwise any codec the container accepts is copied as-is. */
		videoCodec?: VideoCodec;
		/** Preferred audio codec; the source audio is kept if the browser can't encode it. */
		audioCodec?: AudioCodec;
		/** With audioCodec set: bitrates in kbps to offer, the first being the default. */
		audioBitrates?: { kbps: number; label: string }[];
		/** With videoCodec set: source codecs to copy as-is when this browser can't decode them, instead of failing the file. */
		copyFallback?: VideoCodec[];
	} = $props();

	const FORMAT_MIME: Record<string, string> = {
		mp4: 'video/mp4',
		webm: 'video/webm',
		mkv: 'video/x-matroska',
		mov: 'video/quicktime',
		mp3: 'audio/mpeg',
		wav: 'audio/wav',
		aac: 'audio/aac',
		flac: 'audio/flac',
		ogg: 'audio/ogg'
	};
	const AUDIO_ONLY = new Set(['mp3', 'wav', 'aac', 'flac', 'ogg']);
	const outLabel = $derived(formatLabel || output.toUpperCase());

	let files: File[] = $state([]);
	let chosenKbps: number | undefined = $state();
	const kbps = $derived(chosenKbps ?? audioBitrates?.[0]?.kbps);
	let isDragging = $state(false);
	let isProcessing = $state(false);
	let current = $state(0);
	let percent = $state(0);
	let errorMessage = $state('');
	let successMessage = $state('');
	// The mascot in the result boxes: done on a clean run, dizzy on a failure.
	// null keeps the plain icon (partial runs, validation messages).
	let resultPose: MochiPose | null = $state(null);
	let errorPose: MochiPose | null = $state(null);
	let fileInputEl: HTMLInputElement | null = $state(null);
	let activeWorker: Worker | null = null;

	onDestroy(() => {
		activeWorker?.terminate();
		activeWorker = null;
	});

	const isMedia = (f: File) =>
		f.type.startsWith('video/') ||
		f.type.startsWith('audio/') ||
		/\.(mp4|webm|mkv|mov|avi|m4v|mpe?g|ogv|ogg|mp3|wav|aac|flac|m4a|opus)$/i.test(f.name);

	const fmtBytes = (n: number) =>
		n < 1024 * 1024
			? `${Math.max(1, Math.round(n / 1024))} KB`
			: `${(n / (1024 * 1024)).toFixed(1)} MB`;

	function addFiles(list: FileList | File[]) {
		errorMessage = '';
		successMessage = '';
		resultPose = null;
		errorPose = null;
		const incoming = Array.from(list).filter(isMedia);
		if (incoming.length === 0) {
			errorMessage = 'Please add video files.';
			return;
		}
		const next = [...files, ...incoming];
		if (next.length > maxFiles) errorMessage = `You can add up to ${maxFiles} files at once.`;
		files = next.slice(0, maxFiles);
		// Fetch the art during the conversion, so the result box never waits.
		if (files.length > 0) void loadMochi();
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		isDragging = false;
		if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
	}

	function onInputChange() {
		if (!fileInputEl?.files?.length) return;
		const selected = Array.from(fileInputEl.files);
		fileInputEl.value = '';
		addFiles(selected);
	}

	function removeFile(i: number) {
		files = files.filter((_, idx) => idx !== i);
	}

	async function convert() {
		if (files.length === 0 || isProcessing) return;
		isProcessing = true;
		errorMessage = '';
		successMessage = '';
		resultPose = null;
		errorPose = null;

		const worker = createVideoWorker();
		activeWorker = worker;

		const failures: string[] = [];
		let done = 0;
		// Successful files only, so the ratio shows real size savings.
		let inputBytes = 0;
		let outputBytes = 0;
		// Files whose video was copied as-is because this browser can't decode it.
		const kept: string[] = [];
		const total = files.length;

		for (let i = 0; i < total; i++) {
			const file = files[i];
			current = i + 1;
			percent = 0;
			try {
				const { buffer, keptCodec } = await convertInWorker(
					worker,
					{
						file,
						output,
						audioOnly: AUDIO_ONLY.has(output),
						videoCodec,
						audioCodec,
						audioBitrate: kbps ? kbps * 1000 : undefined,
						// A plain copy: a reactive prop array can't be structured-cloned.
						copyFallback: copyFallback ? [...copyFallback] : undefined
					},
					(value) => (percent = value)
				);
				if (keptCodec && !kept.includes(keptCodec)) kept.push(keptCodec);
				percent = 100;

				const blob = new Blob([buffer], {
					type: FORMAT_MIME[output] ?? 'application/octet-stream'
				});
				const base = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
				deliverFile(blob, `${base}.${output}`);
				done++;
				inputBytes += file.size;
				outputBytes += buffer.byteLength;
			} catch (e) {
				const fatal = e instanceof Error && (e as ConvertError).fatal;
				const message = e instanceof Error ? e.message : 'conversion failed';
				if (fatal) {
					// Stale chunk after a deploy: reload once to pull the current build.
					worker.terminate();
					activeWorker = null;
					if (isChunkLoadError(message) && recoverFromStaleChunk()) return;
					isProcessing = false;
					current = 0;
					errorMessage = 'Could not load the converter. Please refresh and try again.';
					errorPose = 'dizzy';
					return;
				}
				failures.push(`${file.name}: ${message}`);
			}
		}

		worker.terminate();
		activeWorker = null;

		isProcessing = false;
		current = 0;
		posthog.capture('video_solution_completed', {
			files: total,
			output,
			audio_kbps: kbps,
			failed: failures.length,
			kept_codec: kept.length ? kept.join(',') : undefined,
			input_bytes: inputBytes,
			output_bytes: outputBytes
		});

		if (done === 0) {
			errorMessage = failures[0] ?? 'Conversion failed. Please try again.';
			errorPose = 'dizzy';
		} else {
			successMessage = `Converted ${done} file${done > 1 ? 's' : ''} to ${outLabel}!${failures.length ? ` (${failures.length} couldn't be converted)` : ''} ✨`;
			resultPose = failures.length ? null : 'done';
			if (kept.length) {
				const names = kept.map((c) => (c === 'hevc' ? 'HEVC (H.265)' : c.toUpperCase()));
				successMessage += ` This browser can't re-encode ${names.join(' or ')} video, so it was kept as it is inside the ${outLabel}. That plays on iPhone, Mac and most recent phones and PCs; for H.264, which plays everywhere, convert in Safari, or in Chrome or Edge on a newer computer.`;
			}
			files = [];
			if (fileInputEl) fileInputEl.value = '';
		}
	}
</script>

<div class="rounded-3xl border border-pink-50 bg-white p-6 shadow-sm sm:p-8">
	<!-- Drop zone -->
	<label
		class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors {isDragging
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
				class="h-6 w-6 text-mochi-pink"
				fill="none"
				stroke="currentColor"
				viewBox="0 0 24 24"
				stroke-width="2"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z"
				/>
			</svg>
		</span>
		<span class="font-black text-cocoa-ink">Drop videos here, or click to choose</span>
		<span class="text-xs text-cocoa-milk">
			Converted to {outLabel} in your browser · up to {maxFiles} files · never uploaded
		</span>
		<input
			bind:this={fileInputEl}
			type="file"
			{accept}
			multiple
			class="sr-only"
			onchange={onInputChange}
		/>
	</label>

	{#if files.length > 0}
		<ul class="mt-5 space-y-2">
			{#each files as f, i}
				<li
					class="flex items-center gap-3 rounded-xl border border-pink-50 bg-mochi-bg px-4 py-2.5"
				>
					<span
						class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg bg-mochi-strawberry text-xs font-black text-mochi-pink"
					>
						{i + 1}
					</span>
					<span class="flex-1 truncate text-sm font-semibold text-cocoa-ink">{f.name}</span>
					<span class="flex-shrink-0 text-xs text-cocoa-milk">{fmtBytes(f.size)}</span>
					<button
						type="button"
						onclick={() => removeFile(i)}
						disabled={isProcessing}
						class="flex-shrink-0 text-cocoa-milk/50 transition-colors hover:text-red-500 disabled:opacity-40"
						aria-label="Remove {f.name}"
					>
						<svg
							class="h-4 w-4"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
							stroke-width="2.5"
						>
							<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
						</svg>
					</button>
				</li>
			{/each}
		</ul>

		{#if audioBitrates}
			<fieldset class="mt-5" disabled={isProcessing}>
				<legend class="mb-2 text-xs font-black text-cocoa-ink">Sound quality</legend>
				<div class="grid grid-cols-3 gap-2">
					{#each audioBitrates as option (option.kbps)}
						<label
							class="cursor-pointer rounded-xl border px-2 py-2.5 text-center transition-colors has-focus-visible:ring-2 has-focus-visible:ring-mochi-pink {kbps ===
							option.kbps
								? 'border-mochi-pink bg-mochi-blush'
								: 'border-pink-100 hover:border-mochi-pink'}"
						>
							<input
								type="radio"
								name="audio-kbps"
								value={option.kbps}
								checked={kbps === option.kbps}
								onchange={() => (chosenKbps = option.kbps)}
								class="sr-only"
							/>
							<span class="block text-sm font-black text-cocoa-ink">{option.label}</span>
							<span class="block text-xs text-cocoa-milk">{option.kbps} kbps</span>
						</label>
					{/each}
				</div>
			</fieldset>
		{/if}

		<button
			type="button"
			onclick={convert}
			disabled={isProcessing}
			class="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-mochi-pink px-6 py-3.5 font-black text-white shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-mochi-pink-deep hover:shadow-pink-300/50 disabled:opacity-60 disabled:hover:translate-y-0"
		>
			{#if isProcessing}
				<LazyMochi pose="squish" size={28} />
				<span>Converting {current}/{files.length}… {percent}%</span>
			{:else}
				Convert to {outLabel}{files.length > 1 ? ` (${files.length} files)` : ''}
				<svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="3">
					<path d="M13 7l5 5m0 0l-5 5m5-5H6" />
				</svg>
			{/if}
		</button>
	{/if}

	{#if errorMessage}
		<div class="mt-4 flex items-start gap-2 rounded-2xl border border-red-100 bg-red-50 px-4 py-3">
			{#if errorPose}
				<LazyMochi pose={errorPose} size={28} class="-my-0.5" />
			{:else}
				<svg
					class="mt-0.5 h-4 w-4 shrink-0 text-mochi-cherry"
					fill="currentColor"
					viewBox="0 0 20 20"
				>
					<path
						fill-rule="evenodd"
						d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
						clip-rule="evenodd"
					/>
				</svg>
			{/if}
			<p class="text-xs font-bold text-red-700">{errorMessage}</p>
		</div>
	{/if}
	{#if successMessage}
		<div
			class="mt-4 flex items-center gap-2 rounded-2xl border border-green-100 bg-matcha-cream px-4 py-3"
		>
			{#if resultPose}
				<LazyMochi pose={resultPose} size={32} class="-my-1" />
			{:else}
				<svg class="h-4 w-4 flex-shrink-0 text-matcha-leaf" fill="currentColor" viewBox="0 0 20 20">
					<path
						fill-rule="evenodd"
						d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
						clip-rule="evenodd"
					/>
				</svg>
			{/if}
			<p class="text-xs font-bold text-matcha-ink">{successMessage}</p>
		</div>
	{/if}
</div>
