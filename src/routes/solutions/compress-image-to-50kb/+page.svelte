<script lang="ts">
	import CompressToKbPage from '$lib/components/CompressToKbPage.svelte';
	import { kbSizes } from '$lib/data/compressToKb';

	const size = kbSizes.find((s) => s.kb === 50)!;

	// Both files were made from one 5152 x 7728 original and are served as they
	// are. The zooms are the same area of each, enlarged to the same size.
	const versions = [
		{ width: 573, height: 860, kb: 46, name: '573x860', note: 'Shrunk first, then saved' },
		{ width: 1356, height: 2034, kb: 49, name: '1356x2034', note: "This page's engine" }
	];
</script>

<CompressToKbPage {size}>
	{#snippet comparison()}
		<section class="mx-auto mt-16 max-w-4xl space-y-4">
			<h2 class="text-2xl font-bold text-cocoa-ink">
				Two 50KB photos, different amounts of detail
			</h2>
			<p class="leading-relaxed text-cocoa-deep">
				Two files can be the same size in KB and hold very different amounts of picture. Both of
				these came from the same photo, and both fit a 50KB limit. The one on the right has more
				than five times as many pixels.
			</p>
			<div class="grid grid-cols-2 gap-3 sm:gap-6">
				{#each versions as v (v.name)}
					<figure class="space-y-3">
						<img
							src="/img/kb-compare/cat-{v.name}.jpg"
							alt="Sleeping black cat, saved at {v.width} x {v.height} pixels and {v.kb}KB"
							width={v.width}
							height={v.height}
							loading="lazy"
							class="aspect-[2/3] w-full rounded-2xl border border-pink-50 object-cover shadow-sm"
						/>
						<img
							src="/img/kb-compare/zoom-{v.name}.webp"
							alt="The cat's whiskers enlarged from the {v.width} x {v.height} file"
							width="900"
							height="675"
							loading="lazy"
							class="h-auto w-full rounded-2xl border border-pink-50 shadow-sm"
						/>
						<figcaption class="text-center text-sm leading-relaxed text-cocoa-deep">
							<strong class="block text-cocoa-ink">{v.width} x {v.height}, {v.kb}KB</strong>
							{v.note}
						</figcaption>
					</figure>
				{/each}
			</div>
			<p class="leading-relaxed text-cocoa-deep">
				As small previews they look much the same. Enlarge the whiskers and the smaller file turns
				soft, because that detail was thrown away when the photo was shrunk. The larger file keeps
				them finer, though at 50KB you can still see some compression in the dark fur. So when a
				tool gives you a file under the limit, check its width and height as well as its KB. The
				result on this page shows both.
			</p>
		</section>
	{/snippet}
</CompressToKbPage>
