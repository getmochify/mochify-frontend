<svelte:options namespace="svg" />

<script lang="ts">
	// The mochi's body: silhouette, shading, sheen, starch and blush. Shared by
	// every pose (MochiArt) and the interactive 404 mochi (Mochi.svelte), so the
	// character is drawn in exactly one place. Faces and props are the caller's.
	//
	// `uid` namespaces the gradient, clip and filter ids. They used to be fixed
	// (`mochi-body`), and two mochis on one page then share one definition: when
	// the first is removed or hidden, browsers drop the other one's gradient too.
	//
	// `lite` is for small sizes (under ~64px): no blur filters. They cost a
	// rasterize per frame when anything above them animates, and at 40px the
	// softening they add is not visible anyway.

	let {
		uid,
		lite = false,
		blushShift = { x: 0, y: 0 }
	}: { uid: string; lite?: boolean; blushShift?: { x: number; y: number } } = $props();

	const BODY =
		'M12 142 C8 104 40 46 100 46 C160 46 192 104 188 142 C186 162 160 166 100 166 C40 166 14 162 12 142 Z';
	const f = (n: number) => (lite ? undefined : `url(#${uid}-b${n})`);
</script>

<defs>
	<radialGradient id="{uid}-g" cx="42%" cy="30%" r="78%">
		<stop offset="0%" stop-color="#FFFFFF" />
		<stop offset="55%" stop-color="#FFF5F8" />
		<stop offset="86%" stop-color="#FCDCE6" />
		<stop offset="100%" stop-color="#F7C9D8" />
	</radialGradient>
	<clipPath id="{uid}-c"><path d={BODY} /></clipPath>
	{#if !lite}
		{#each [1, 3, 5, 9] as n (n)}
			<filter id="{uid}-b{n}" x="-50%" y="-50%" width="200%" height="200%">
				<feGaussianBlur stdDeviation={n === 1 ? 1.2 : n} />
			</filter>
		{/each}
	{/if}
</defs>

<!-- A slumped daifuku rather than a dome: the base bulges past the shoulders,
     which is most of what makes it read as soft. -->
<path d={BODY} fill="url(#{uid}-g)" />
<!-- Shading inside the body instead of an outline, clipped to the silhouette so
     it fades into the edge rather than drawing one. At small sizes (`lite`),
     a crisp unblurred inner rim keeps the pale dome visible on light buttons
     and banners without paying a blur filter per frame. -->
<g clip-path="url(#{uid}-c)">
	<ellipse
		cx="100"
		cy="176"
		rx="96"
		ry="30"
		fill="#F4B3C8"
		opacity={lite ? 0.38 : 0.45}
		filter={f(9)}
	/>
	{#if lite}
		<path d={BODY} fill="none" stroke="#E49AB4" stroke-width="9" opacity="0.75" />
	{:else}
		<path d={BODY} fill="none" stroke="#F0AEC4" stroke-width="5" opacity="0.6" filter={f(3)} />
	{/if}
</g>
<!-- Sheen and a dusting of starch: what makes it mochi rather than a pink blob. -->
<ellipse
	cx="68"
	cy="72"
	rx="26"
	ry="11"
	fill="#FFFFFF"
	opacity={lite ? 0.8 : 0.95}
	transform="rotate(-22 68 72)"
	filter={f(3)}
/>
<ellipse
	cx="60"
	cy="74"
	rx="7"
	ry="3.5"
	fill="#FFFFFF"
	transform="rotate(-22 60 74)"
	filter={f(1)}
/>
<circle cx="134" cy="66" r="1.5" fill="#FFFFFF" />
<circle cx="146" cy="78" r="1.1" fill="#FFFFFF" />
<circle cx="54" cy="100" r="1.1" fill="#FFFFFF" />

<g
	class="blush"
	style={blushShift.x || blushShift.y
		? `transform: translate(${blushShift.x}px, ${blushShift.y}px)`
		: undefined}
>
	{#each [60, 140] as cx (cx)}
		<ellipse {cx} cy="126" rx="15" ry="9" fill="#F7A1BE" opacity="0.55" filter={f(3)} />
	{/each}
</g>
