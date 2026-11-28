<script lang="ts">
	import Navigation from '$lib/components/Navigation.svelte';
	import MochiArt from '$lib/components/mochi/MochiArt.svelte';
	import type { MochiPose } from '$lib/components/mochi/pose';

	const POSES: MochiPose[] = ['idle', 'squish', 'done', 'sheepish', 'celebrate', 'dizzy'];
	const SIZES = ['xs', 'sm', 'md', 'lg'] as const;
</script>

<svelte:head>
	<title>Mochi Kit</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- Use the nav's theme toggle to see every pose on the dark card. -->
<div class="theme-root min-h-screen">
	<Navigation themeToggle />
	<main class="mx-auto max-w-5xl px-4 py-10">
		<h1 class="mb-6 text-3xl font-black text-cocoa-ink">Mochi kit</h1>
		<div class="grid gap-4 sm:grid-cols-2">
			{#each POSES as pose (pose)}
				<section class="rounded-3xl border border-pink-50 bg-white p-5 shadow-sm">
					<h2 class="mb-4 text-sm font-black tracking-widest text-mochi-pink uppercase">{pose}</h2>
					<div class="flex flex-wrap items-end gap-5">
						{#each SIZES as size (size)}
							<div class="flex flex-col items-center gap-2">
								<MochiArt {pose} {size} />
								<span class="text-[10px] font-bold text-cocoa-milk">{size}</span>
							</div>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	</main>
</div>
