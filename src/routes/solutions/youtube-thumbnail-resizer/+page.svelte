<script lang="ts">
	import ThumbnailCropper from '$lib/components/ThumbnailCropper.svelte';
	import FaqAccordion from '$lib/components/FaqAccordion.svelte';
	import { faqSchema, type FaqItem } from '$lib/faq';

	// Every YouTube figure here is from its help page, read 2026-12-29:
	// 3840 x 2160, at least 640 wide, 16:9, 50MB for videos, JPG or PNG.
	const YOUTUBE_HELP = 'https://support.google.com/youtube/answer/72431?hl=en';

	const metaDescription =
		'Resize an image for a YouTube thumbnail: crop to 16:9 and save at 3840 x 2160, 1920 x 1080 or 1280 x 720. See the timestamp area. Free, no signup.';

	const faqs: FaqItem[] = [
		{
			q: 'What size should a YouTube thumbnail be?',
			a: 'YouTube recommends 3840 x 2160 pixels for videos, in a 16:9 shape, and at least 640 pixels wide. That is 4K, and it replaces the 1280 x 720 you will still see in many guides.'
		},
		{
			q: 'What is the YouTube thumbnail file size limit?',
			a: '50MB for a video thumbnail, on a computer or a phone. Podcast thumbnails uploaded from a phone are limited to 10MB. The 2MB limit that many guides mention is the old one.'
		},
		{
			q: 'Can I still use 1280 x 720?',
			a: 'Yes. It is the right shape and above the 640 pixel minimum. YouTube asks for an image as large as possible, so pick 3840 x 2160 when your picture is big enough.'
		},
		{
			q: 'Will it stretch my picture?',
			a: 'No. The picture is cropped to 16:9 and then resized, so nothing is squashed. You choose which part to keep by dragging it in the frame.'
		},
		{
			q: 'What if my image is smaller than 4K?',
			a: 'You get the crop at its own size, and the button shows that size before you start. For a crop of 1920 x 1080 or smaller you can tick a box to enlarge it, up to twice its width and height.'
		},
		{
			q: 'Why is the bottom right corner marked?',
			a: 'YouTube puts the length of the video there, on top of your thumbnail. Keep words and faces out of that corner. The marking is only a guide and is not saved in your file.'
		},
		{
			q: 'How do I get a thumbnail under 2MB?',
			a: 'Tick "Keep it under 2MB" before you make the thumbnail. The quality is lowered until it fits and the dimensions stay the same. YouTube no longer needs this, but some scheduling tools may.'
		},
		{
			q: 'Does it work for YouTube Shorts?',
			a: 'Not yet. Shorts thumbnails are upright, 9:16, and YouTube recommends 2160 x 3840 for them. This page makes 16:9 thumbnails for normal videos.'
		},
		{
			q: 'Can I use an iPhone HEIC photo?',
			a: 'Yes, and you get a JPG or PNG that YouTube accepts. In Safari you can place the crop yourself. Chrome and Firefox cannot show HEIC photos, so there the crop is placed around the face or main subject for you.'
		},
		{
			q: 'Is it free?',
			a: 'Yes. You can make 3 thumbnails a month with no signup, or 25 a month with a free account, from images up to 20MB. There is no watermark. A Day Pass or a paid plan gives you more, and takes images up to 75MB.'
		},
		{
			q: 'Do you keep my image?',
			a: 'No. It is processed in memory on our servers, never written to disk, never used to train AI, and discarded once your thumbnail is sent back.'
		}
	];

	const graphLd = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'SoftwareApplication',
				name: 'Mochify YouTube Thumbnail Resizer',
				applicationCategory: 'MultimediaApplication',
				applicationSubCategory: 'Image Resizer',
				operatingSystem: 'Web',
				url: 'https://mochify.app/solutions/youtube-thumbnail-resizer',
				description: metaDescription,
				offers: {
					'@type': 'Offer',
					price: '0',
					priceCurrency: 'USD',
					availability: 'https://schema.org/InStock'
				},
				featureList: [
					'Crop to 16:9 by dragging and zooming',
					'3840 x 2160, 1920 x 1080 and 1280 x 720 output',
					'Preview of the YouTube timestamp area',
					'Optional 2MB file size limit',
					'JPG, PNG, WebP, AVIF and HEIC input',
					'JPG or PNG output'
				],
				softwareRequirements: 'Modern Web Browser'
			},
			{ '@type': 'FAQPage', mainEntity: faqSchema(faqs) }
		]
	};

	const steps = [
		{
			lead: 'Add your image.',
			body: 'A JPG, PNG, WebP, AVIF or iPhone HEIC photo works, up to 20MB on the free plan.'
		},
		{
			lead: 'Place the crop.',
			body: 'Drag the picture in the 16:9 frame and zoom in if you need to. Keep words and faces away from the marked timestamp corner.'
		},
		{
			lead: 'Pick a size and download.',
			body: 'Choose 3840 x 2160 for the size YouTube recommends, then save a JPG or PNG and upload it in YouTube Studio.'
		}
	];

	const specs = [
		['Recommended size', '3840 x 2160 pixels'],
		['Smallest width', '640 pixels'],
		['Shape', '16:9'],
		['File size, video', 'Up to 50MB'],
		['File size, podcast', 'Up to 50MB on a computer, 10MB on a phone'],
		['Format', 'JPG or PNG'],
		['Shorts', '2160 x 3840 pixels, 9:16']
	];
</script>

<svelte:head>
	<title>YouTube Thumbnail Resizer - Free 4K 16:9 Crop | Mochify</title>
	<meta name="description" content={metaDescription} />
	<meta property="og:description" content={metaDescription} />
	<meta name="twitter:description" content={metaDescription} />

	{@html `<script type="application/ld+json">${JSON.stringify(graphLd)}<\/script>`}
</svelte:head>

<div class="relative mx-auto w-full max-w-5xl flex-grow px-4 pt-7 pb-12 sm:px-6 lg:px-8">
	<div class="mb-12 space-y-6 text-center">
		<div class="flex flex-wrap justify-center gap-3">
			{#each [['4K Ready', 'deep-chip-matcha'], ['No Signup', 'deep-chip-pink'], ['No Watermark', 'deep-chip-cocoa']] as [label, chip] (label)}
				<span
					class="inline-flex items-center rounded-2xl px-4 py-2 text-xs font-bold tracking-wide uppercase {chip}"
				>
					{label}
				</span>
			{/each}
		</div>

		<h1 class="text-4xl font-black tracking-tight text-cocoa-ink sm:text-5xl">
			YouTube
			<span
				class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent"
			>
				Thumbnail Resizer
			</span>
		</h1>

		<p class="mx-auto max-w-2xl text-lg leading-relaxed font-medium text-balance text-cocoa-deep">
			Resize an image for a YouTube thumbnail without stretching it. Drag to choose the 16:9 crop,
			see where the timestamp will sit, and save it in 4K, the size YouTube now recommends.
		</p>
	</div>

	<div class="mx-auto mb-16 max-w-3xl">
		<ThumbnailCropper />
	</div>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-2 text-2xl font-extrabold text-cocoa-ink">YouTube thumbnail size</h2>
		<p class="mb-6 leading-relaxed text-cocoa-deep">
			Many guides still say 1280 x 720 and under 2MB. YouTube's own advice has changed: it now asks
			for 4K, and allows up to 50MB for a video thumbnail. These are the numbers on
			<a
				href={YOUTUBE_HELP}
				target="_blank"
				rel="noopener noreferrer"
				class="font-black text-mochi-pink transition-colors hover:text-mochi-pink-deep"
			>
				YouTube's help page
			</a>, checked in December 2026.
		</p>
		<div class="overflow-x-auto rounded-2xl border border-pink-50 bg-white shadow-sm">
			<table class="w-full text-left text-sm">
				<tbody class="divide-y divide-pink-50">
					{#each specs as [name, value] (name)}
						<tr>
							<th scope="row" class="px-5 py-3 font-bold text-cocoa-ink">{name}</th>
							<td class="px-5 py-3 text-cocoa-deep">{value}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-6 text-2xl font-extrabold text-cocoa-ink">
			How to resize an image for a YouTube thumbnail
		</h2>
		<ol class="space-y-4">
			{#each steps as step, i (step.lead)}
				<li
					class="flex items-center gap-4 rounded-2xl border border-pink-50 bg-white px-6 py-5 shadow-sm"
				>
					<span
						class="deep-tile flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-black"
					>
						{i + 1}
					</span>
					<p class="leading-relaxed text-cocoa-deep">
						<strong class="text-cocoa-ink">{step.lead}</strong>
						{step.body}
					</p>
				</li>
			{/each}
		</ol>
	</section>

	<section class="mx-auto mt-20 max-w-4xl">
		<div class="grid items-start gap-12 md:grid-cols-2">
			<div class="space-y-4">
				<h2 class="text-2xl font-extrabold text-cocoa-ink">Which photos are big enough for 4K?</h2>
				<p class="leading-relaxed text-cocoa-deep">
					The part you keep needs to be 3840 pixels wide. A 12 megapixel phone photo taken sideways
					is about 4032 x 3024, so it fits if you barely zoom in. An upright phone photo is only
					about 3024 pixels wide, so you get a slightly smaller thumbnail that is still far above
					the minimum.
				</p>
			</div>
			<div class="space-y-4">
				<h2 class="text-2xl font-extrabold text-cocoa-ink">Using a frame from your video?</h2>
				<p class="leading-relaxed text-cocoa-deep">
					A frame from a Full HD video is 1920 x 1080. You can keep it at that size, or tick the box
					to enlarge it to 3840 x 2160. Enlarging gives smoother edges, but it can't add detail the
					frame never had. If you filmed in 4K, export the frame in 4K instead.
				</p>
			</div>
		</div>
	</section>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-6 text-2xl font-extrabold text-cocoa-ink">Frequently asked questions</h2>
		<FaqAccordion {faqs} twoColumns />
	</section>

	<section class="mx-auto mt-16 max-w-4xl">
		<p class="mb-4 text-xs font-black tracking-widest text-cocoa-milk uppercase">Also available</p>
		<div class="grid gap-4 sm:grid-cols-3">
			{#each [['/solutions/enlarge-product-photos', 'Photo Enlarger', 'Several photos at once, up to 2x bigger'], ['/solutions/remove-jpeg-artifacts', 'Remove JPEG Artifacts', 'Clean up blocky, over-compressed images'], ['/solutions/reduce-image-size-in-kb', 'Reduce Image Size in KB', 'Get under a file size limit']] as [href, name, desc] (href)}
				<a
					{href}
					class="group rounded-2xl border border-pink-50 bg-white px-5 py-4 no-underline shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
				>
					<p
						class="mb-0.5 text-sm font-black text-cocoa-ink transition-colors group-hover:text-mochi-pink"
					>
						{name} →
					</p>
					<p class="text-xs text-cocoa-milk">{desc}</p>
				</a>
			{/each}
		</div>
	</section>
</div>
