<script lang="ts">
	import PdfTool, { type PdfToolResult } from '$lib/components/PdfTool.svelte';
	import { waitsForTap } from '$lib/saveFile';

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
	let type: OutputType = $state('original');
	let maxWidth = $state(0);

	const params = (): Record<string, string> => ({
		type,
		quality: '85',
		...(maxWidth > 0 ? { maxWidth: String(maxWidth) } : {})
	});

	// Core's messages for this op are written for API callers (minSize, op=...).
	function friendlyError(status: number, text: string): string | null {
		if (text.startsWith('No extractable images'))
			return "We couldn't find any images to pull out of this PDF. Pages made only of text and drawings have none, and a few image types, such as some black-and-white scans, can't be extracted yet.";
		if (status === 413 && /too large|more image data/.test(text))
			return 'This PDF holds more image data than we can return in one go. Try a smaller size.';
		return null;
	}

	function onresult({ file, header }: PdfToolResult) {
		const n = Number(header('X-Mochify-Images')) || 0;
		const zip = `Your ZIP is ${waitsForTap('application/zip') ? 'ready to save' : 'downloading'}.`;
		return {
			filename: `${file.name.replace(/\.pdf$/i, '')}_images.zip`,
			message: n ? `${n} image${n === 1 ? '' : 's'} extracted. ${zip}` : `Images extracted. ${zip}`,
			track: {
				images: n || undefined,
				skipped: Number(header('X-Mochify-Skipped')) || 0,
				type,
				max_width: maxWidth || undefined
			}
		};
	}

	const chip = (on: boolean) =>
		`rounded-full px-3.5 py-1.5 text-xs font-bold transition-all disabled:opacity-40 ${
			on ? 'bg-mochi-pink text-white shadow-sm' : 'bg-pink-50 text-mochi-pink-ink hover:bg-pink-100'
		}`;
</script>

<PdfTool
	op="extract"
	prefix="pdf_extract"
	{params}
	{friendlyError}
	{onresult}
	trackFailed={() => ({ type })}
	button="Extract images"
	working="Pulling out the images…"
	quotaGuest="You've used your free images for this month. A free account gives you 25 a month."
>
	{#snippet options(isProcessing)}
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
	{/snippet}
</PdfTool>
