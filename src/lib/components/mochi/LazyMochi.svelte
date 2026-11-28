<script lang="ts" module>
	// One shared import for every placement on the page: the art is fetched the
	// first time any mochi is shown, and never on a visit that shows none. That
	// keeps it out of the uploader's own bundle on /solutions/*, which is what
	// the page's Lighthouse score is measured on.
	let art: Promise<typeof import('./MochiArt.svelte')> | undefined;
	export function loadMochi() {
		return (art ??= import('./MochiArt.svelte'));
	}
</script>

<script lang="ts">
	import { MOCHI_RATIO, mochiWidth, type MochiPose, type MochiSize } from './pose';

	let {
		pose = 'idle',
		size = 'md',
		label,
		class: className = ''
	}: { pose?: MochiPose; size?: MochiSize; label?: string; class?: string } = $props();

	const w = $derived(mochiWidth(size));
</script>

<!-- The placeholder is the art's exact box, so arriving late shifts nothing. -->
{#await loadMochi()}
	<span
		class="inline-block shrink-0 align-middle {className}"
		style="width:{w}px;height:{Math.round(w * MOCHI_RATIO)}px"
		aria-hidden="true"
	></span>
{:then { default: MochiArt }}
	<MochiArt {pose} {size} {label} class={className} />
{/await}
