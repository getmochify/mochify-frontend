<script lang="ts">
	import FlowCta from '$lib/components/FlowCta.svelte';
	import ImageUpload from '$lib/components/ImageUpload.svelte';
	import FaqAccordion from '$lib/components/FaqAccordion.svelte';
	import { faqSchema, type FaqItem } from '$lib/faq';

	// Limits quoted here live in core's Upscale.h (2x, 2.1 MP) and are repeated in
	// ImageUpload (UPSCALE_MAX_PIXELS). Change the copy if either changes.
	const metaDescription =
		'Free online photo enlarger for product images too small to list. Make them up to 2x bigger, or 1,000 or 1,600 pixels, as a JPG. No signup.';

	const faqs: FaqItem[] = [
		{
			q: 'How much bigger can a photo get?',
			a: 'Up to twice its width and height. A 400 x 400 photo can become 800 x 800, and an 800 pixel photo can reach 1,600. If you pick 1,600px for a 500 pixel photo it stops at 1,000, because that is 2x.'
		},
		{
			q: 'Will it bring back detail in a blurry photo?',
			a: 'No. It makes edges cleaner and smoother than ordinary enlarging does, but it cannot recover detail the camera never captured. Fine textures such as fabric weave or wood grain can come out softer. If you still have the item, a new photo is always better.'
		},
		{
			q: 'What is the largest photo I can enlarge?',
			a: 'About 2 megapixels, for example 1600 x 1300. Photos bigger than that are already large enough for most listings.'
		},
		{
			q: 'Is it free?',
			a: 'Yes, to try. You can process 3 images a month with no signup, or 25 a month with a free account, up to 3 per batch. Each photo uses one image from your allowance. Paid plans take up to 10 per batch here.'
		},
		{
			q: 'How long does it take?',
			a: 'Usually a few seconds a photo. Photos close to 2 megapixels take longest, and a batch is enlarged one photo at a time.'
		},
		{
			q: 'What if my photo is already big enough?',
			a: 'With 1,000px or 1,600px selected, a photo that is already bigger is resized down to that size. The result tells you the size before and after.'
		},
		{
			q: 'Does this use generative AI, or send my photo to anyone else?',
			a: "It uses an upscaling model that runs on Mochify's own servers. It is not a text-to-image model, and your photo is not sent to another company. Photos are processed in memory and discarded."
		},
		{
			q: 'Can I keep a transparent background?',
			a: [
				'Not on this page, because it returns JPGs and transparent areas turn white. In ',
				{ href: '/flow?prompt=upscale%202x%20and%20save%20as%20png', label: 'Magic Flow' },
				' you can ask for "upscale 2x and save as png" instead.'
			]
		}
	];

	const graphLd = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'SoftwareApplication',
				name: 'Mochify Product Photo Enlarger',
				applicationCategory: 'MultimediaApplication',
				applicationSubCategory: 'Image Upscaler',
				operatingSystem: 'Web',
				url: 'https://mochify.app/solutions/enlarge-product-photos',
				description: metaDescription,
				offers: {
					'@type': 'Offer',
					price: '0',
					priceCurrency: 'USD',
					availability: 'https://schema.org/InStock'
				},
				featureList: [
					'Enlarge photos up to 2x',
					'Set the long edge to 1,000 or 1,600 pixels',
					'Accepts photos up to about 2 megapixels',
					'JPG, PNG, WebP, AVIF, HEIC and HEIF input, JPG output',
					"Runs on Mochify's own servers, in memory"
				],
				softwareRequirements: 'Modern Web Browser'
			},
			{ '@type': 'FAQPage', mainEntity: faqSchema(faqs) }
		]
	};

	const steps = [
		{
			lead: 'Pick a size.',
			body: '2x doubles the width and height. 1,000px and 1,600px set the long edge, which suits most marketplaces.'
		},
		{
			lead: 'Drop in your photos.',
			body: 'JPG, PNG, WebP, AVIF, HEIC and HEIF work, up to about 2 megapixels each.'
		},
		{
			lead: 'Press Enlarge and download.',
			body: 'You get a JPG in the same shape, with its size before and after shown on the page.'
		}
	];
</script>

<svelte:head>
	<title>Product Photo Enlarger - Up to 2x, Free, No Signup | Mochify</title>
	<meta name="description" content={metaDescription} />
	<meta property="og:description" content={metaDescription} />
	<meta name="twitter:description" content={metaDescription} />

	{@html `<script type="application/ld+json">${JSON.stringify(graphLd)}<\/script>`}
</svelte:head>

<div class="relative mx-auto w-full max-w-5xl flex-grow px-4 pt-7 pb-12 sm:px-6 lg:px-8">
	<div class="mb-12 space-y-6 text-center">
		<div class="flex flex-wrap justify-center gap-3">
			{#each [['Up to 2x bigger', 'deep-chip-matcha'], ['1,000px or 1,600px', 'deep-chip-pink'], ['Never Saved to Disk', 'deep-chip-cocoa']] as [label, chip] (label)}
				<span
					class="inline-flex items-center rounded-2xl px-4 py-2 text-xs font-bold tracking-wide uppercase {chip}"
				>
					{label}
				</span>
			{/each}
		</div>

		<h1 class="text-4xl font-black tracking-tight text-cocoa-ink sm:text-5xl">
			Product
			<span
				class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent"
			>
				Photo Enlarger
			</span>
		</h1>

		<p class="mx-auto max-w-2xl text-lg leading-relaxed font-medium text-balance text-cocoa-deep">
			For the photo of your item that is too small to list: one from an old phone, a tight crop, a
			copy saved from a past listing. Make it up to twice as big with cleaner edges than ordinary
			resizing, and download a JPG that is ready to upload.
		</p>
	</div>

	<div class="mb-16">
		<ImageUpload
			types=".JPG, .JPEG, .PNG, .WEBP, .AVIF, .HEIC, .HEIF, .HIF"
			output="jpg"
			showTypes={false}
			compact
			showExifOption={true}
			upscale
			resizeOptions={[1000, 1600]}
			resizeOptionsLabel="Enlarge to"
		/>
	</div>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-2 text-2xl font-extrabold text-cocoa-ink">What the difference looks like</h2>
		<p class="mb-6 leading-relaxed text-cocoa-deep">
			Both start from the same 400 pixel wide photo, shown here as a close-up at 2x. The edges of
			the plant, cushions and bench are sharper on the right. The wood grain is not: that detail was
			missing from the small photo, and enlarging cannot put it back.
		</p>
		<div class="grid gap-4 sm:grid-cols-2">
			{#each [['plain', 'Ordinary resize', 'Close-up of a sofa and plant enlarged with an ordinary resize, with soft edges'], ['model', 'Enlarged here', 'The same close-up enlarged by Mochify, with cleaner edges on the plant and cushions']] as [file, label, alt] (file)}
				<figure class="rounded-2xl border border-pink-50 bg-white p-3 shadow-sm">
					<img
						src="/img/upscale/{file}.webp"
						{alt}
						width="400"
						height="400"
						loading="lazy"
						decoding="async"
						class="w-full rounded-xl"
					/>
					<figcaption class="mt-3 text-center text-sm font-bold text-cocoa-ink">{label}</figcaption>
				</figure>
			{/each}
		</div>
	</section>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-6 text-2xl font-extrabold text-cocoa-ink">How to enlarge a product photo</h2>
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
				<h2 class="text-2xl font-extrabold text-cocoa-ink">Which size to pick</h2>
				<p class="leading-relaxed text-cocoa-deep">
					eBay asks for at least 500 x 500 pixels and recommends about 1600 x 1600 (<a
						href="https://www.ebay.com/help/selling/listings/adding-pictures-listings?id=4148"
						target="_blank"
						rel="noopener noreferrer"
						class="font-black text-mochi-pink transition-colors hover:text-mochi-pink-deep"
					>
						eBay: Adding pictures to your listings
					</a>). A 300 pixel photo needs 2x to pass the minimum. An 800 pixel photo can reach the
					full 1,600. For other marketplaces, see the
					<a
						href="/guides/product-image-requirements-marketplace-guide"
						class="font-black text-mochi-pink transition-colors hover:text-mochi-pink-deep"
					>
						marketplace image requirements guide
					</a>.
				</p>
			</div>
			<div class="space-y-4">
				<h2 class="text-2xl font-extrabold text-cocoa-ink">When to take a new photo instead</h2>
				<p class="leading-relaxed text-cocoa-deep">
					Enlarging helps most when a photo is sharp but small. See
					<a
						href="/guides/enlarge-photo-without-losing-quality"
						class="font-black text-mochi-pink transition-colors hover:text-mochi-pink-deep"
					>
						how to enlarge a photo without losing quality
					</a>
					for our test on six product photos. If it is out of focus, very compressed, or needs to
					show a serial number, hallmark or fabric texture, retake it if you can. Check small text
					and logos at full size before you list, because an enlarged photo can get tiny letters
					slightly wrong. If the photo is the right size but looks blocky,
					<a
						href="/solutions/remove-jpeg-artifacts"
						class="font-black text-mochi-pink transition-colors hover:text-mochi-pink-deep"
					>
						remove the JPEG artifacts
					</a> instead. On Etsy, use an enlarged photo as an extra: most listings also need one photo
					that no AI tool has edited.
				</p>
			</div>
		</div>
	</section>

	<FlowCta
		heading="Need more than a bigger photo?"
		prompt="upscale to 1600px, remove the background and save as jpg on white"
	/>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-6 text-2xl font-extrabold text-cocoa-ink">Frequently asked questions</h2>
		<FaqAccordion {faqs} twoColumns />
	</section>

	<section class="mx-auto mt-16 max-w-4xl">
		<p class="mb-4 text-xs font-black tracking-widest text-cocoa-milk uppercase">Also available</p>
		<div class="grid gap-4 sm:grid-cols-3">
			{#each [['/solutions/compress-product-photos', 'Compress Product Photos', 'Smaller files for a faster store'], ['/solutions/bulk-ai-square-cropper', 'Bulk Square Cropper', 'Square listing photos, centered on the item'], ['/solutions/remove-jpeg-artifacts', 'Remove JPEG Artifacts', 'Fix blocky photos and keep their size']] as [href, name, desc] (href)}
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
