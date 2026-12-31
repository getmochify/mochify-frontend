<script lang="ts">
	import { posthog } from '$lib/analytics';

	// "Share this tool", shown after a download (content-ops scope 2026-12-31,
	// section 1). It shares the page's address and title only, never a file or
	// anything about one. Phones get their own share menu; computers copy.
	let { path, title, tool }: { path: string; title: string; tool: string } = $props();

	let copied = $state(false);
	let failed = $state(false);
	const url = $derived(`https://mochify.app${path}`);

	async function share() {
		failed = false;
		if (navigator.share && matchMedia('(pointer: coarse)').matches) {
			try {
				await navigator.share({ title, url });
				posthog.capture('tool_shared', { tool, method: 'menu' });
				return;
			} catch (e) {
				if (e instanceof Error && e.name === 'AbortError') return; // closed it
			}
		}
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
			setTimeout(() => (copied = false), 2500);
			posthog.capture('tool_shared', { tool, method: 'copy' });
		} catch {
			failed = true;
		}
	}
</script>

<button
	type="button"
	onclick={share}
	class="text-sm font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
>
	<span aria-live="polite">
		{copied ? 'Link copied' : failed ? `Copy this: ${url}` : 'Share this tool'}
	</span>
</button>
