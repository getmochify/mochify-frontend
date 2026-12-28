<script lang="ts">
	import ArtifactRemover from '$lib/components/ArtifactRemover.svelte';
	import FaqAccordion from '$lib/components/FaqAccordion.svelte';
	import { faqSchema, type FaqItem } from '$lib/faq';

	// The 2 MP limit quoted here is core's Upscale.h, repeated in ArtifactRemover.
	const metaDescription =
		'Free JPEG artifact remover. Clean up compression artifacts, fuzzy text and WhatsApp re-saves, and keep the original size. No signup, never stored.';

	const faqs: FaqItem[] = [
		{
			q: 'What are JPEG compression artifacts?',
			a: 'Marks left behind when an image is saved too small. JPEG works in 8 x 8 pixel squares, so heavy compression leaves a visible grid, and it adds a speckled halo, often called mosquito noise, around text and sharp edges. Each time a chat app or social network saves the picture again, it gets a little worse.'
		},
		{
			q: 'Will it work on WhatsApp and social media photos?',
			a: 'Yes, that is what it is best at. A standard WhatsApp photo is about 1600 x 1200, which fits the limit. Pictures sent in HD are larger and may not.'
		},
		{
			q: 'How can it clean the image and keep the same size?',
			a: 'The model rebuilds the picture at twice its width and height, with the blocks and halos smoothed away. We then average every four pixels back into one, so you get the exact dimensions you started with. That matters for profile pictures, logos and upload forms that expect a set size.'
		},
		{
			q: 'Can it fix a blurry photo?',
			a: 'No. It removes compression damage and jagged edges. A photo that was out of focus or shaken stays that way, and detail that compression wiped out cannot be brought back.'
		},
		{
			q: 'Can it unpixelate an image?',
			a: 'Only when the squares are light JPEG blocks, such as those from a chat app. It does not repair a tiny picture that has been stretched until the pixels show, and it cannot undo a face or text that someone has pixelated on purpose. That detail is no longer in the file.'
		},
		{
			q: 'Should I run it on a photo that already looks good?',
			a: 'No. It can smooth away fine texture such as fabric, hair or petals, so a good photo may come out slightly softer. Use the before and after slider at 100% to check the result before you download it.'
		},
		{
			q: 'How large can the image be?',
			a: 'About 2 megapixels, for example 1600 x 1300 or 1920 x 1080, on every plan. Most pictures saved from chats and websites are smaller than that. Many original phone photos and phone screenshots are larger.'
		},
		{
			q: 'Is this generative AI?',
			a: 'No. It is a small restoration model trained on compressed images, not one that makes pictures from a prompt. It is designed to clean up what is there, not to add new things. It is still a model, so check very small text, which can come out slightly wrong.'
		},
		{
			q: 'Is my image stored or sent to another company?',
			a: "Neither. The model runs on Mochify's own servers. Your image is processed in memory, never written to disk, and discarded once the result is sent back."
		},
		{
			q: 'Why is the cleaned file sometimes larger?',
			a: [
				'Because it is saved at high quality, so the artifacts do not come straight back. If you need it smaller, run it through the ',
				{ href: '/solutions/jpegli-compressor', label: 'JPEG compressor' },
				' afterwards.'
			]
		},
		{
			q: 'Is it free?',
			a: 'Yes, to try. You can clean 3 images a month with no signup, or 25 a month with a free account. A Day Pass or a paid plan gives you more.'
		}
	];

	const graphLd = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'SoftwareApplication',
				name: 'Mochify JPEG Artifact Remover',
				applicationCategory: 'MultimediaApplication',
				applicationSubCategory: 'Image Restoration',
				operatingSystem: 'Web',
				url: 'https://mochify.app/solutions/remove-jpeg-artifacts',
				description: metaDescription,
				offers: {
					'@type': 'Offer',
					price: '0',
					priceCurrency: 'USD',
					availability: 'https://schema.org/InStock'
				},
				featureList: [
					'Removes JPEG blocks, ringing and mosquito noise',
					'Keeps the original width and height, or enlarges 2x',
					'JPG, PNG, WebP and AVIF input up to about 2 megapixels',
					'JPG, PNG or WebP output',
					'Before and after comparison',
					"Runs on Mochify's own servers, in memory"
				],
				softwareRequirements: 'Modern Web Browser'
			},
			{ '@type': 'FAQPage', mainEntity: faqSchema(faqs) }
		]
	};

	const steps = [
		{
			lead: 'Add your image.',
			body: 'JPG, PNG, WebP and AVIF work, up to about 2 megapixels.'
		},
		{
			lead: 'Choose the size and format.',
			body: 'Clean only keeps the original dimensions. Clean + 2x enlarge doubles them. Pick PNG if you plan to edit the picture again, so saving it does not add new artifacts.'
		},
		{
			lead: 'Compare, then download.',
			body: 'It usually takes a few seconds. Drag the slider and zoom to 100% to see what changed.'
		}
	];
</script>

<svelte:head>
	<title>Remove JPEG Artifacts Online - Free, No Signup | Mochify</title>
	<meta name="description" content={metaDescription} />
	<meta property="og:description" content={metaDescription} />
	<meta name="twitter:description" content={metaDescription} />

	{@html `<script type="application/ld+json">${JSON.stringify(graphLd)}<\/script>`}
</svelte:head>

<div class="relative mx-auto w-full max-w-5xl flex-grow px-4 pt-7 pb-12 sm:px-6 lg:px-8">
	<div class="mb-12 space-y-6 text-center">
		<div class="flex flex-wrap justify-center gap-3">
			{#each [['Same Size or 2x', 'deep-chip-matcha'], ['No Signup', 'deep-chip-pink'], ['Never Saved to Disk', 'deep-chip-cocoa']] as [label, chip] (label)}
				<span
					class="inline-flex items-center rounded-2xl px-4 py-2 text-xs font-bold tracking-wide uppercase {chip}"
				>
					{label}
				</span>
			{/each}
		</div>

		<h1 class="text-4xl font-black tracking-tight text-cocoa-ink sm:text-5xl">
			Remove
			<span
				class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent"
			>
				JPEG Artifacts
			</span>
		</h1>

		<p class="mx-auto max-w-2xl text-lg leading-relaxed font-medium text-balance text-cocoa-deep">
			Fix blocky photos, fuzzy text and pictures that have been through one chat app too many. Get
			back a cleaner image at exactly the size it was, or twice as large.
		</p>
	</div>

	<div class="mb-16">
		<ArtifactRemover />
	</div>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-2 text-2xl font-extrabold text-cocoa-ink">What the difference looks like</h2>
		<p class="mb-6 leading-relaxed text-cocoa-deep">
			Close-ups of two pictures saved as low-quality JPEGs, then cleaned here at the same size. The
			speckles around the letters and the rough edges are mostly gone. The photo does not gain new
			detail: what compression removed stays removed.
		</p>
		<div class="grid gap-4 sm:grid-cols-2">
			{#each [['text-before', 'Text, compressed', 'Enlarged close-up of text in a compressed JPEG, with colored speckles around the letters'], ['text-after', 'Text, cleaned', 'The same text after cleaning, with a plain background around the letters'], ['photo-before', 'Photo, compressed', 'Enlarged close-up of a room in a compressed JPEG, with blocky edges'], ['photo-after', 'Photo, cleaned', 'The same close-up after cleaning, with smoother edges']] as [file, label, alt] (file)}
				<figure class="rounded-2xl border border-pink-50 bg-white p-3 shadow-sm">
					<img
						src="/img/artifacts/{file}.webp"
						{alt}
						width="600"
						height="360"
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
		<h2 class="mb-6 text-2xl font-extrabold text-cocoa-ink">How to remove JPEG artifacts</h2>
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
				<h2 class="text-2xl font-extrabold text-cocoa-ink">What it fixes</h2>
				<p class="leading-relaxed text-cocoa-deep">
					Visible squares in skies and walls, colored speckles around text, and jagged edges on
					logos and icons. It does best on screenshots, graphics and photos that have been sent
					through a chat app or saved from a website. The blocks are usually much fainter
					afterwards. On a very heavily compressed picture, large blocks can stay.
				</p>
			</div>
			<div class="space-y-4">
				<h2 class="text-2xl font-extrabold text-cocoa-ink">What it won't fix</h2>
				<p class="leading-relaxed text-cocoa-deep">
					Camera blur, motion blur and heavy grain from a dark room. If you can get the original
					file, use that instead: ask the sender to share it as a document rather than a photo. If
					your picture is clean but too small, use the
					<a
						href="/solutions/enlarge-product-photos"
						class="font-black text-mochi-pink transition-colors hover:text-mochi-pink-deep"
					>
						photo enlarger
					</a>.
				</p>
			</div>
		</div>
	</section>

	<section class="mx-auto mt-20 max-w-3xl space-y-4">
		<h2 class="text-2xl font-extrabold text-cocoa-ink">Private, with nothing to install</h2>
		<p class="leading-relaxed text-cocoa-deep">
			The work happens on our servers, so your browser does not have to download a model or run it
			on your battery. Your image is processed in memory, never written to disk and never used to
			train AI. The JPG you get back is saved with jpegli, Google's modern JPEG encoder, at a high
			quality setting.
		</p>
		<p class="leading-relaxed text-cocoa-deep">
			Developers can do the same with
			<code class="rounded bg-mochi-blush px-1.5 py-px text-sm text-mochi-pink-ink">
				upscale=clean
			</code>
			on
			<code class="rounded bg-mochi-blush px-1.5 py-px text-sm text-mochi-pink-ink">
				POST /v1/squish
			</code>. See the
			<a
				href="/docs"
				class="font-black text-mochi-pink transition-colors hover:text-mochi-pink-deep"
			>
				API documentation
			</a>.
		</p>
	</section>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-6 text-2xl font-extrabold text-cocoa-ink">Frequently asked questions</h2>
		<FaqAccordion {faqs} twoColumns />
	</section>

	<section class="mx-auto mt-16 max-w-4xl">
		<p class="mb-4 text-xs font-black tracking-widest text-cocoa-milk uppercase">Also available</p>
		<div class="grid gap-4 sm:grid-cols-3">
			{#each [['/solutions/enlarge-product-photos', 'Photo Enlarger', 'Several photos at once, up to 2x bigger'], ['/solutions/jpegli-compressor', 'JPEG Compressor', 'Smaller JPEGs without the blocks'], ['/solutions/reduce-image-size-in-kb', 'Reduce Image Size in KB', 'Get under a file size limit']] as [href, name, desc] (href)}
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
