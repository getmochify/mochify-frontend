<script lang="ts">
	import CompareSlider from '$lib/components/CompareSlider.svelte';
	import FlowCta from '$lib/components/FlowCta.svelte';
	import ImageUpload from '$lib/components/ImageUpload.svelte';
	import FaqAccordion from '$lib/components/FaqAccordion.svelte';
	import { faqSchema, type FaqItem } from '$lib/faq';

	// The switch is core's smartCompress (helpers/SmartCompress.h). Its mask can
	// miss a strap or a clasp, and only the main item counts as the product, so
	// the copy must not promise that the product is never touched.
	const metaDescription =
		'Free product image compressor for Shopify and other online stores. Finds the product and softens the background for smaller JPGs. No signup.';

	const linkClass = 'font-black text-mochi-pink transition-colors hover:text-mochi-pink-deep';

	const faqs: FaqItem[] = [
		{
			q: 'How does it keep the product sharp?',
			a: 'A small model finds the main item in the photo. The background behind it is softened very slightly, which removes fine texture that takes up a lot of space in a JPG. The whole photo is then saved at quality 85.'
		},
		{
			q: 'How much smaller will my photos be?',
			a: 'It depends on the photo. Large camera and phone photos usually shrink the most. Softening helps when the background has texture, such as wood, brick, fabric or leaves, and does almost nothing on a plain white background. The total saving is shown when your photos are done.'
		},
		{
			q: 'Does it work with Shopify?',
			a: 'Yes. Compress your photos here, download the JPGs and upload them to your products as usual. This is a web page, not a Shopify app, so it cannot change images already in your store. Shopify says 2048 x 2048 pixels usually looks best for square product photos, so switch on Resize to 2048px if yours are larger.'
		},
		{
			q: 'Can it soften part of my product by mistake?',
			a: 'Sometimes. Thin straps, clasps and other parts that stand apart from the main shape can be treated as background, and so can a second item in the shot. Check those at full size, and if something looks soft, switch Soften background off and run the photo again.'
		},
		{
			q: 'Does it work on photos with a white background?',
			a: 'Yes. A plain background has little to soften, so the saving comes from the JPG compression itself.'
		},
		{
			q: 'Does it change the size of my photo in pixels?',
			a: 'Not unless you ask. Switch on Resize to 2048px and the longest side is brought down to 2,048 pixels. Smaller photos are never enlarged.'
		},
		{
			q: 'Is it free?',
			a: 'Yes, to try. You can process 3 images a month with no signup, or 25 a month with a free account, at up to 20MB per file. Each photo uses one image from your allowance. A $2.99 Day Pass covers 100 uploads in 24 hours.'
		},
		{
			q: 'Can I get WebP or AVIF instead of JPG?',
			a: [
				'This page returns JPGs because every store and marketplace takes them. In ',
				{
					href: '/flow?prompt=smart%20compress%20and%20convert%20to%20webp',
					label: 'Magic Flow'
				},
				' you can ask for "smart compress and convert to webp" instead.'
			]
		},
		{
			q: 'What happens to my photos?',
			a: "They are processed in memory on Mochify's own servers, then discarded. They are not saved to disk or sent to another company."
		}
	];

	const graphLd = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'SoftwareApplication',
				name: 'Mochify Product Photo Compressor',
				applicationCategory: 'MultimediaApplication',
				applicationSubCategory: 'Image Compressor',
				operatingSystem: 'Web',
				url: 'https://mochify.app/solutions/compress-product-photos',
				description: metaDescription,
				offers: {
					'@type': 'Offer',
					price: '0',
					priceCurrency: 'USD',
					availability: 'https://schema.org/InStock'
				},
				featureList: [
					'Finds the product and softens the background to save space',
					'Switch background softening off for any batch',
					'Optional resize to 2,048 pixels on the longest side',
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
			lead: 'Drop in your photos.',
			body: 'JPG, PNG, WebP, AVIF, HEIC and HEIF work, up to 20MB each on the free plan.'
		},
		{
			lead: 'Check the switches.',
			body: 'Soften background is on. Turn it off for watches, jewelry or shots with several items. Resize to 2048px is there if your photos are larger than your store needs.'
		},
		{
			lead: 'Convert and download.',
			body: 'You get JPGs and the total space saved. More than one photo arrives as a zip.'
		}
	];
</script>

<svelte:head>
	<title>Product Image Compressor for Shopify - Free Online | Mochify</title>
	<meta name="description" content={metaDescription} />
	<meta property="og:description" content={metaDescription} />
	<meta name="twitter:description" content={metaDescription} />

	{@html `<script type="application/ld+json">${JSON.stringify(graphLd)}<\/script>`}
</svelte:head>

<div class="relative mx-auto w-full max-w-5xl flex-grow px-4 pt-7 pb-12 sm:px-6 lg:px-8">
	<div class="mb-12 space-y-6 text-center">
		<div class="flex flex-wrap justify-center gap-3">
			{#each [['Finds the product', 'deep-chip-matcha'], ['Softens the background', 'deep-chip-pink'], ['Never Saved to Disk', 'deep-chip-cocoa']] as [label, chip] (label)}
				<span
					class="inline-flex items-center rounded-2xl px-4 py-2 text-xs font-bold tracking-wide uppercase {chip}"
				>
					{label}
				</span>
			{/each}
		</div>

		<h1 class="text-4xl font-black tracking-tight text-cocoa-ink sm:text-5xl">
			Product Image
			<span
				class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent"
			>
				Compressor
			</span>
		</h1>

		<p class="mx-auto max-w-2xl text-lg leading-relaxed font-medium text-balance text-cocoa-deep">
			Smaller product photos for a faster store, on Shopify or your own site. Mochify finds your
			product and gently softens what is behind it, so less of the file is spent on wood grain,
			brick or fabric in the background.
		</p>
	</div>

	<div class="mb-16">
		<ImageUpload
			types=".JPG, .JPEG, .PNG, .WEBP, .AVIF, .HEIC, .HEIF, .HIF"
			output="jpg"
			showTypes={false}
			queryParams="quality=85"
			compact
			showSmartMode
			smartModeDefault
			smartModeLabel="Soften background"
			showResizeOption
			resizeLongEdge={2048}
			resizeLabel="Resize to 2048px"
			resizeDefault={false}
			showExifOption={true}
			showDayPass={true}
		/>
	</div>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-2 text-2xl font-extrabold text-cocoa-ink">What the softening looks like</h2>
		<p class="mb-6 leading-relaxed text-cocoa-deep">
			An example of the effect at full size. Drag the divider across the table: the finest wood
			grain is smoother on the right, and the cup is the same on both sides.
		</p>
		<CompareSlider
			before="/img/product-compress/before.webp"
			after="/img/product-compress/after.webp"
			width={1200}
			height={800}
			beforeLabel="Original background"
			afterLabel="Softened"
		/>
	</section>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-6 text-2xl font-extrabold text-cocoa-ink">How to compress product photos</h2>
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
				<h2 class="text-2xl font-extrabold text-cocoa-ink">Which photos shrink the most</h2>
				<p class="leading-relaxed text-cocoa-deep">
					Lifestyle shots: a mug on a wooden table, a bottle against a brick wall, sunglasses on a
					rock. The background is full of fine detail that shoppers are not looking at, and that
					detail takes up space. On a plain white or already blurred background there is little to
					soften, so the saving comes from the
					<a href="/guides/jpegli-shopify-product-images" class={linkClass}>jpegli encoder</a>
					instead. If you want a blur people can see, read
					<a href="/guides/should-you-blur-product-photo-background" class={linkClass}>
						when to blur the background
					</a>.
				</p>
			</div>
			<div class="space-y-4">
				<h2 class="text-2xl font-extrabold text-cocoa-ink">When to switch softening off</h2>
				<p class="leading-relaxed text-cocoa-deep">
					Turn it off when the whole frame matters: several items in one shot, a room set, or a
					fabric swatch. Watches and jewelry are worth checking too, because a thin strap or clasp
					can be taken for background. If your store asks for photos under a set size, use
					<a href="/solutions/reduce-image-size-in-kb" class={linkClass}>reduce image size in KB</a>
					instead.
				</p>
			</div>
		</div>
	</section>

	<FlowCta
		heading="Need them cropped as well?"
		prompt="smart compress, crop square and resize to 1600px as jpg"
	/>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-6 text-2xl font-extrabold text-cocoa-ink">Frequently asked questions</h2>
		<FaqAccordion {faqs} twoColumns />
	</section>

	<section class="mx-auto mt-16 max-w-4xl">
		<p class="mb-4 text-xs font-black tracking-widest text-cocoa-milk uppercase">Also available</p>
		<div class="grid gap-4 sm:grid-cols-3">
			{#each [['/solutions/enlarge-product-photos', 'Enlarge Product Photos', 'Small photos up to 2x bigger'], ['/solutions/bulk-ai-square-cropper', 'Bulk Square Cropper', 'Square listing photos, centered on the item'], ['/solutions/jpegli-compressor', 'jpegli JPEG Compressor', 'Smaller JPGs with no softening']] as [href, name, desc] (href)}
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
