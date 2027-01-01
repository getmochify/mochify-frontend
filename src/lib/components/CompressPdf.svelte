<script lang="ts">
	import PdfTool, { type PdfToolResult } from '$lib/components/PdfTool.svelte';
	import { saveFile, waitsForTap } from '$lib/saveFile';

	// Core also caps every image's long edge at 2000 px unless told otherwise,
	// which would hold a full A4 page near 170 dpi and make Print untrue.
	const presets: {
		id: string;
		label: string;
		hint: string;
		desc: string;
		params: Record<string, string>;
	}[] = [
		{
			id: 'screen',
			label: 'Screen / Email',
			hint: 'Smallest file',
			desc: 'For attachments, upload forms and reading on a phone. Photos can look soft when zoomed in.',
			params: { maxDpi: '96', quality: '70' }
		},
		{
			id: 'balanced',
			label: 'Balanced',
			hint: 'Recommended',
			desc: 'Sharp on screen and fine for everyday printing, with a big size reduction.',
			params: { maxDpi: '150', quality: '75' }
		},
		{
			id: 'print',
			label: 'Print quality',
			hint: 'Keeps detail',
			desc: 'Keeps photos at 300 DPI for good printing. The file shrinks less.',
			params: { maxDpi: '300', quality: '85', maxDimension: '4000' }
		}
	];
	let chosen = $state('balanced');
	const preset = $derived(presets.find((p) => p.id === chosen)!);

	type Done = {
		before: number;
		after: number;
		recompressed: number;
		kept: number;
		blob: Blob;
		name: string;
	};
	let done: Done | null = $state(null);

	const fmtBytes = (n: number) =>
		n < 1024 * 1024
			? `${Math.max(1, Math.round(n / 1024))} KB`
			: `${(n / (1024 * 1024)).toFixed(1)} MB`;

	function friendlyError(_status: number, text: string): string | null {
		if (text.startsWith('This PDF is password protected'))
			return 'This PDF is password protected or locked against changes. Save an unprotected copy and try that.';
		return null;
	}

	function onresult({ blob, file, header }: PdfToolResult) {
		const before = Number(header('X-Mochify-Original-Bytes')) || file.size;
		const recompressed = Number(header('X-Mochify-Images-Recompressed')) || 0;
		const kept = Number(header('X-Mochify-Images-Kept')) || 0;
		const after = blob.size;
		const track = {
			preset: chosen,
			saved_pct: Number(header('X-Mochify-Saved-Pct')) || 0,
			original_bytes: before,
			output_bytes: after,
			recompressed,
			kept
		};
		// Sizes, not X-Mochify-Saved-Pct: that is rounded down, so a small real
		// saving also reads 0.
		if (after >= before) {
			done = null;
			const why =
				recompressed + kept === 0
					? 'It has no pictures inside to shrink.'
					: chosen === 'screen'
						? 'Its pictures are already small, or are a type we leave alone.'
						: 'Its pictures are already small for this setting, or are a type we leave alone. A smaller setting may still help.';
			// Core says when it gave the run back; it keeps the charge for very heavy files.
			const refunded = header('X-Mochify-Refunded') === 'unchanged';
			return {
				message: `This PDF is already as small as this setting can make it, so it came back unchanged and there is nothing to download. ${why}${refunded ? " This one didn't count against your allowance." : ''}`,
				track: { ...track, refunded }
			};
		}
		const name = `${file.name.replace(/\.pdf$/i, '')}_compressed.pdf`;
		done = { before, after, recompressed, kept, blob, name };
		const pct = Math.floor(100 * (1 - after / before));
		return {
			filename: name,
			message: `${pct > 0 ? `${pct}%` : 'Slightly'} smaller. Your PDF is ${waitsForTap('application/pdf') ? 'ready to save' : 'downloading'}.`,
			track
		};
	}
</script>

<PdfTool
	op="optimize"
	prefix="pdf_compress"
	params={() => preset.params}
	{friendlyError}
	{onresult}
	keepFile
	trackFailed={() => ({ preset: chosen })}
	button="Compress PDF"
	working="Shrinking the pictures…"
	quotaGuest="You've used your free runs for this month. A free account gives you 25 a month."
>
	{#snippet options(isProcessing)}
		<fieldset class="mt-6" disabled={isProcessing}>
			<legend class="mb-2 text-xs font-black tracking-widest text-cocoa-milk uppercase">
				Size and quality
			</legend>
			<div class="grid gap-2 sm:grid-cols-3">
				{#each presets as p (p.id)}
					<label
						class="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-mochi-pink sm:flex-col sm:justify-center sm:gap-0 sm:text-center {chosen ===
						p.id
							? 'border-mochi-pink bg-mochi-blush'
							: 'border-pink-100 hover:border-mochi-pink'}"
					>
						<input
							type="radio"
							name="pdf-preset"
							value={p.id}
							checked={chosen === p.id}
							onchange={() => (chosen = p.id)}
							class="sr-only"
						/>
						<span class="text-sm font-black text-cocoa-ink">{p.label}</span>
						<span class="text-xs text-cocoa-milk">{p.hint}</span>
					</label>
				{/each}
			</div>
			<p class="mt-3 text-xs text-cocoa-deep/70">{preset.desc}</p>
		</fieldset>
	{/snippet}
	{#snippet result()}
		{#if done}
			<div class="mt-3 rounded-2xl border border-pink-50 bg-mochi-bg px-4 py-4">
				<p class="text-lg font-black text-cocoa-ink">
					{fmtBytes(done.before)} <span class="text-cocoa-milk" aria-label="to">→</span>
					<span class="text-mochi-pink">{fmtBytes(done.after)}</span>
				</p>
				<p class="mt-1 text-xs text-cocoa-deep/70">
					{done.recompressed}
					{done.recompressed === 1 ? 'picture' : 'pictures'} recompressed{done.kept
						? `, ${done.kept} left as ${done.kept === 1 ? 'it was' : 'they were'}`
						: ''}. Text, fonts and links were not touched.
				</p>
				<button
					type="button"
					onclick={() => done && saveFile(done.blob, done.name)}
					class="mt-2 text-xs font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-deep"
				>
					{waitsForTap('application/pdf') ? 'Save PDF' : 'Download again'}
				</button>
			</div>
		{/if}
	{/snippet}
</PdfTool>
