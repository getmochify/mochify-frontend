<script>
	import ReadProgress from '$lib/components/ReadProgress.svelte';
	import SectionHeading from '$lib/components/SectionHeading.svelte';
	import GuideSchema from '$lib/components/GuideSchema.svelte';
	import AccentTitle from '$lib/components/guide-demo/AccentTitle.svelte';
	import GlassCTA from '$lib/components/guide-demo/GlassCTA.svelte';
	import GlassFAQs from '$lib/components/guide-demo/GlassFAQs.svelte';
	import GlassInfoBox from '$lib/components/guide-demo/GlassInfoBox.svelte';
	import GuideTable from '$lib/components/guide-demo/GuideTable.svelte';
	import GuideTOC from '$lib/components/guide-demo/GuideTOC.svelte';
	import RelatedGuidesGrid from '$lib/components/guide-demo/RelatedGuidesGrid.svelte';

	// Built from content-ops `article-originals/enlarge-photo-without-losing-quality.html` (handoff spec v1).
	// Body copy is verbatim from the handoff. The three figures come from the dev
	// handoff; keep their files lossless, or the comparison stops being fair.
	const metadata = {
		title: 'How to Enlarge a Photo Without Losing Quality: What We Measured on Six Real Photos',
		seoTitle: 'How to Enlarge a Photo Without Losing Quality (We Tested)',
		description:
			'We enlarged six photos to 2x and compared them with the originals. What stays sharp, what goes soft, and how to do it for listings and prints.',
		category: 'Image Optimization',
		readTime: '19 min read',
		date: 'December 31, 2026',
		bylineNote:
			'We ran the test on December 23, 2026 with six product photos from the open-source sample stores of Magento, Sylius and PrestaShop, and checked the marketplace and software details in December 2026.'
	};

	const keywords =
		'how to enlarge a photo without losing quality, how to enlarge a photo, how to enlarge a picture, how to make a low resolution image high resolution, how to enlarge a picture for printing, enlarge image without losing quality, ai upscaling';

	const pageUrl = 'https://mochify.app/guides/enlarge-photo-without-losing-quality';

	const toc = [
		{
			id: 'can-you-enlarge-a-photo-without-losing-quality',
			label: 'Can You Enlarge a Photo Without Losing Quality?'
		},
		{ id: 'four-words-this-guide-uses', label: 'Four Words This Guide Uses' },
		{ id: 'enlarge-or-expand', label: 'Enlarge or Expand?' },
		{
			id: 'what-happened-when-we-enlarged-six-photos',
			label: 'What Happened When We Enlarged Six Photos'
		},
		{ id: 'which-photos-are-worth-enlarging', label: 'Which Photos Are Worth Enlarging?' },
		{
			id: 'look-for-a-bigger-copy-first',
			label: 'How to Make a Low Resolution Image High Resolution: Look for a Bigger Copy First'
		},
		{
			id: 'how-to-enlarge-a-picture',
			label: 'How to Enlarge a Picture on Mac, Windows, Photoshop, Canva or Online'
		},
		{
			id: 'enlarging-a-photo-for-a-listing',
			label: 'Enlarging a Photo for eBay, Etsy, Amazon or Vinted'
		},
		{ id: 'how-to-enlarge-a-picture-for-printing', label: 'How to Enlarge a Picture for Printing' },
		{ id: 'mochify-workflow', label: 'Mochify Workflow: Enlarge a Small Product Photo' },
		{ id: 'cheat-sheet', label: 'Cheat Sheet' },
		{ id: 'faq', label: 'FAQ' }
	];

	const faqItems = [
		{
			q: 'Is it possible to enlarge a picture without losing quality?',
			a: "Not completely. Enlarging adds pixels that were never recorded, so some softness or guesswork is always there. In our test of six photos at 2x, Mochify's upscaler kept 37% of the original's edge sharpness on average and an ordinary resize kept 25%. Lettering held up best and fine fabric worst."
		},
		{
			q: 'Can I convert a low resolution image to high resolution?',
			a: 'You can give it more pixels, but not the detail a high resolution photo would have captured. Doubling the width and height usually looks good if the small photo is sharp. Look for the original file first, because it has real detail.'
		},
		{
			q: 'What is a free way to enlarge an image?',
			a: "On a Mac, Preview does an ordinary resize for free. Copilot+ PCs have an AI upscaler in the Photos app. Canva's free plan includes upscaling within its AI allowance. Mochify enlarges 3 photos a month with no signup, or 25 with a free account."
		},
		{
			q: 'How do I enlarge a photo on my phone?',
			a: "Use an online enlarger in your phone's browser, so there is no app to install. Mochify's takes iPhone HEIC photos as well as JPG and PNG. Check the size first, though: a photo straight from a recent phone camera is usually big enough already. The small ones tend to be crops, screenshots and copies from chat apps."
		},
		{
			q: 'How do I make a picture bigger for printing without it going blurry?',
			a: "Divide the photo's width in pixels by the print's width in inches. If you get less than 150, enlarge the photo up to 2x or choose a smaller print. For an 8 x 10 in print, 2,400 x 3,000 pixels is ideal and 1,200 x 1,500 is usually fine."
		},
		{
			q: 'Will enlarging fix a blurry photo?',
			a: "No. Enlarging makes edges cleaner than an ordinary resize does, but it can't recover focus the camera missed. If a photo is out of focus or shaken, take it again."
		},
		{
			q: 'Can I use an enlarged photo on Etsy?',
			a: 'Yes, but only as an extra. Most Etsy listings need at least one unedited photo of the actual item, and Etsy says to avoid AI-powered tools on that one, even for resizing. Other photos can be enlarged with AI if they still show the item accurately, and Etsy asks you to note AI edits in the description.'
		},
		{
			q: 'How much can I enlarge a photo?',
			a: 'About twice its width and height is a sensible limit. That already means three out of four pixels are guesses. Some tools go to 8x or 16x, but the further you go, the more of the picture is made up.'
		}
	];

	const related = [
		{
			title: 'Product Image Requirements for Every Major Marketplace',
			href: '/guides/product-image-requirements-marketplace-guide',
			desc: 'Sizes, formats and background rules, platform by platform.'
		},
		{
			title: 'Etsy Listing Photo Size: The Complete Guide',
			href: '/guides/etsy-listing-photo-size-guide',
			desc: 'What size to upload, and how Etsy crops your first photo.'
		},
		{
			title: 'Vinted Photo Backgrounds: What the Rules Allow',
			href: '/guides/vinted-background-removal-rules',
			desc: 'Which edits are fine and which can get a listing hidden.'
		},
		{
			title: 'Do Marketplace Product Images Need to Be Square?',
			href: '/guides/do-marketplace-product-images-need-to-be-square',
			desc: 'When to crop, and when to leave the shape alone.'
		},
		{
			title: 'Why Does eBay Say My Image File Is Not Supported?',
			href: '/guides/ebay-image-file-not-supported',
			desc: 'For when the problem is the file type, not the size.'
		}
	];
</script>

<ReadProgress />

<svelte:head>
	<title>{metadata.seoTitle}</title>
	<meta name="description" content={metadata.description} />
	<meta name="keywords" content={keywords} />
	<meta
		name="robots"
		content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"
	/>
	<meta property="og:type" content="article" />
	<meta property="og:description" content={metadata.description} />
	<meta property="og:url" content={pageUrl} />
	<meta property="og:site_name" content="Mochify" />
	<meta property="og:locale" content="en" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:description" content={metadata.description} />

	<GuideSchema
		name={metadata.title}
		url={pageUrl}
		description={metadata.description}
		datePublished="2026-12-31"
		article={{
			about: [
				'Image upscaling',
				'Image resolution',
				'Product photography',
				'Photo printing',
				'eBay',
				'Etsy',
				'Magic Flow'
			],
			keywords
		}}
	/>
</svelte:head>

<article
	class="relative mx-auto w-full max-w-3xl px-5 pt-6 text-lg leading-relaxed text-cocoa-deep sm:px-6 md:px-0 md:pt-0"
>
	<div class="hero-wash" aria-hidden="true"></div>

	<header class="mb-12 md:mb-14">
		<p class="mt-0 mb-3 text-xs font-bold tracking-[0.18em] text-mochi-pink uppercase">
			{metadata.category} · Guide
		</p>
		<h1
			class="mb-0 text-3xl leading-[1.1] font-black tracking-tight text-cocoa-ink md:text-[2.75rem]"
		>
			<AccentTitle title={metadata.title} accent="Enlarge a Photo" />
		</h1>
		<div
			class="mt-5 h-1 w-16 rounded-full bg-gradient-to-r from-mochi-pink to-mochi-pink-soft"
		></div>
		<p class="mt-5 mb-0 text-sm font-bold text-cocoa-milk">
			{metadata.readTime} · Published {metadata.date} · Mochify Engineering Team
		</p>

		<p class="article-intro mt-8 mb-0 text-xl leading-relaxed text-cocoa-deep opacity-90">
			You can enlarge a photo to about twice its size and keep edges and lettering clean, but not
			without any loss. A bigger file needs pixels the camera never recorded, and every tool fills
			them in with a guess. On hard edges the guess is good. On fine fabric it is not.
		</p>
		<p class="mt-5 mb-0 text-lg leading-relaxed text-cocoa-deep">
			That matters when a marketplace says your photo is too small, or a print shop warns that it
			will look blurry. The built-in resize on your computer will make the file bigger, and the
			picture softer with it. Many online enlargers promise no loss at all and leave you to find
			out.
		</p>
		<p class="mt-5 mb-0 text-lg leading-relaxed text-cocoa-deep">
			So we checked. We took six product photos, shrank them, enlarged them again two ways, and
			compared the results with the real full-size originals. This guide covers what survived, which
			photos are worth enlarging, and how to do it for a listing or a print.
		</p>

		<div class="mt-8 rounded-2xl border border-pink-100 bg-mochi-blush/70 p-6">
			<p class="m-0 text-base leading-relaxed text-cocoa-deep">
				<strong class="text-cocoa-ink">
					Published {metadata.date} by the Mochify Engineering Team.
				</strong>
				{metadata.bylineNote}
			</p>
		</div>
	</header>

	<div class="space-y-12">
		<section><GuideTOC items={toc} /></section>

		<section id="can-you-enlarge-a-photo-without-losing-quality" class="scroll-mt-24">
			<SectionHeading>Can You Enlarge a Photo Without Losing Quality?</SectionHeading>
			<p class="mb-4">
				Not completely. You can make a photo about twice as wide and twice as tall and still have it
				look good, as long as it was sharp to begin with. You cannot get back detail that was never
				in the file.
			</p>
			<p class="mb-4">
				Here is why. A 500 x 500 photo holds 250,000 pixels. At 1,000 x 1,000 it needs a million.
				Three out of every four pixels in the bigger version have to be made up.
			</p>
			<p class="mb-4">There are two ways to make them up:</p>
			<ul class="mb-6 list-disc space-y-2 pl-6">
				<li>
					<strong>An ordinary resize</strong> blends each new pixel from its neighbors. It never invents
					anything, so everything goes a little soft.
				</li>
				<li>
					<strong>An AI upscaler</strong> has learned what edges usually look like and draws them more
					crisply. It can also draw something that was not there.
				</li>
			</ul>
			<p class="mb-4">
				You don't need either if the photo already has enough pixels. Check its size first:
			</p>
			<ul class="mb-6 list-disc space-y-2 pl-6">
				<li>
					<strong>Mac:</strong> click the file in Finder, press Command + I, and look for Dimensions under
					More Info.
				</li>
				<li>
					<strong>Windows:</strong> right-click the file, choose Properties, then the Details tab.
				</li>
			</ul>
		</section>
		<section id="four-words-this-guide-uses" class="scroll-mt-24">
			<SectionHeading>Four Words This Guide Uses</SectionHeading>
			<p class="mb-4">Four terms are enough to follow the rest.</p>
			<ul class="mb-6 list-disc space-y-2 pl-6">
				<li>
					<strong>Pixels</strong> are the dots that make up a digital photo. "1,600 x 1,200" means 1,600
					across and 1,200 down.
				</li>
				<li>
					<strong>Resolution</strong> is used loosely for how many pixels a photo has. "Low resolution"
					means too few for the job.
				</li>
				<li>
					<strong>DPI</strong> (dots per inch) is how tightly those pixels are packed on paper. It only
					matters when you print.
				</li>
				<li>
					<strong>Upscaling</strong> is making a photo bigger by adding pixels. In this guide it means
					the AI kind, and "ordinary resize" means the plain kind.
				</li>
			</ul>
		</section>
		<section id="enlarge-or-expand" class="scroll-mt-24">
			<SectionHeading>Enlarge or Expand?</SectionHeading>
			<p class="mb-4">
				Enlarging makes the same picture bigger. Expanding adds new scenery around it. They sound
				alike, and Google's AI answer to "how to enlarge a photo" explained expanding when we
				checked in December 2026.
			</p>
			<p class="mb-4">Say you have a 600 x 600 photo of a lamp:</p>
			<ul class="mb-6 list-disc space-y-2 pl-6">
				<li>
					<strong>Enlarged,</strong> it is 1,200 x 1,200 and shows the same lamp, filling the same share
					of the frame.
				</li>
				<li>
					<strong>Expanded,</strong> it might be 1,200 x 600, with the lamp in the middle and invented
					wall on both sides.
				</li>
			</ul>
			<p class="mb-4">
				If a website says your photo is too small, you want to enlarge. If it says the shape is
				wrong, you want to crop, pad or expand. Be careful with expanding a listing photo, because
				the added area is made up. This guide is about enlarging only.
			</p>
		</section>
		<section id="what-happened-when-we-enlarged-six-photos" class="scroll-mt-24">
			<SectionHeading>What Happened When We Enlarged Six Photos</SectionHeading>
			<p class="mb-4">
				Mochify's 2x upscaler kept 37% of the original's edge sharpness on average, against 25% for
				an ordinary resize. Printed lettering gained the most. Fine fabric gained almost nothing.
			</p>
			<p class="mb-4">
				<strong>How we tested.</strong> We took six real product photos and shrank each to half its width
				and height, which left them 500 to 750 pixels on the long edge. We saved those small copies as
				JPEGs at quality 90. Then we enlarged each one back to full size with an ordinary resize (bicubic,
				a standard method) and with Mochify's 2x upscaler, and compared both with the real original.
			</p>
			<p class="mb-4">
				"Edge sharpness kept" is how crisp the photo's strongest edges are, where 100% matches the
				original.
			</p>
			<GuideTable class="my-6">
				<table>
					<thead>
						<tr><th>Photo</th><th>What it tests</th><th>Ordinary resize</th><th>Mochify 2x</th></tr>
					</thead>
					<tbody>
						<tr><td>DVD case</td><td>Printed lettering</td><td>26%</td><td>50%</td></tr>
						<tr><td>Notebook</td><td>Flat artwork, hard edges</td><td>33%</td><td>50%</td></tr>
						<tr><td>Watch</td><td>Metal, dial, small numerals</td><td>27%</td><td>37%</td></tr>
						<tr><td>Knit hat</td><td>Chunky texture</td><td>28%</td><td>35%</td></tr>
						<tr><td>Backpack</td><td>Zippers, woven nylon</td><td>18%</td><td>28%</td></tr>
						<tr><td>Hoodie</td><td>Fine heathered fabric</td><td>20%</td><td>22%</td></tr>
						<tr>
							<td><strong>Average</strong></td><td>n/a</td><td><strong>25%</strong></td><td>
								<strong>37%</strong>
							</td>
						</tr>
					</tbody>
				</table>
			</GuideTable>
			<h3>Lettering gained the most</h3>
			<p class="mb-4">
				On the DVD case, the enlarged lettering kept about twice the edge sharpness of the ordinary
				resize.
			</p>
			<figure class="compare">
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					class="compare-row"
					role="group"
					aria-label="Figure 1. Printed lettering, close up: ordinary resize, Mochify 2x, and the real original."
					tabindex="0"
				>
					<div class="compare-panel">
						<p class="compare-label">Ordinary resize</p>
						<img
							src="/guides/enlarge-photo-without-losing-quality/fig1-lettering-ordinary-resize.webp"
							alt="Close-up of printed lettering after an ordinary resize, with soft edges"
							width="860"
							height="860"
							loading="lazy"
							decoding="async"
						/>
					</div>
					<div class="compare-panel">
						<p class="compare-label">Mochify 2x</p>
						<img
							src="/guides/enlarge-photo-without-losing-quality/fig1-lettering-mochify-2x.webp"
							alt="The same lettering enlarged by Mochify, with cleaner edges"
							width="860"
							height="860"
							loading="lazy"
							decoding="async"
						/>
					</div>
					<div class="compare-panel">
						<p class="compare-label">Original</p>
						<img
							src="/guides/enlarge-photo-without-losing-quality/fig1-lettering-original.webp"
							alt="The same lettering in the original photo, sharpest of the three"
							width="860"
							height="860"
							loading="lazy"
							decoding="async"
						/>
					</div>
				</div>
				<figcaption>
					<strong>Figure 1.</strong> Printed lettering, close up: ordinary resize, Mochify 2x, and
					the real original. Photo:
					<a
						href="https://github.com/magento/magento2-sample-data"
						target="_blank"
						rel="noopener noreferrer"
					>
						Magento sample data
					</a>, © Magento, Inc.,
					<a
						href="https://opensource.org/license/afl-3-0-php"
						target="_blank"
						rel="noopener noreferrer"
					>
						AFL 3.0
					</a>. Cropped, shrunk and enlarged by Mochify.
				</figcaption>
			</figure>

			<h3>Fine fabric did not come back</h3>
			<p class="mb-4">
				The hoodie's weave is soft in both versions, and ours ended up slightly further from the
				original than the ordinary resize did. The backpack's woven nylon came back as smooth color.
				Once a small copy has lost the threads, nothing in the file says where they were.
			</p>
			<figure class="compare">
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					class="compare-row"
					role="group"
					aria-label="Figure 2. Heathered fabric, close up: ordinary resize, Mochify 2x, and the real original."
					tabindex="0"
				>
					<div class="compare-panel">
						<p class="compare-label">Ordinary resize</p>
						<img
							src="/guides/enlarge-photo-without-losing-quality/fig2-fabric-ordinary-resize.webp"
							alt="Close-up of gray hoodie fabric after an ordinary resize, with the weave blurred"
							width="600"
							height="600"
							loading="lazy"
							decoding="async"
						/>
					</div>
					<div class="compare-panel">
						<p class="compare-label">Mochify 2x</p>
						<img
							src="/guides/enlarge-photo-without-losing-quality/fig2-fabric-mochify-2x.webp"
							alt="The same fabric enlarged by Mochify, with the weave still soft"
							width="600"
							height="600"
							loading="lazy"
							decoding="async"
						/>
					</div>
					<div class="compare-panel">
						<p class="compare-label">Original</p>
						<img
							src="/guides/enlarge-photo-without-losing-quality/fig2-fabric-original.webp"
							alt="The same fabric in the original photo, with individual threads visible"
							width="600"
							height="600"
							loading="lazy"
							decoding="async"
						/>
					</div>
				</div>
				<figcaption>
					<strong>Figure 2.</strong> Heathered fabric, close up: ordinary resize, Mochify 2x, and
					the real original. Photo:
					<a
						href="https://github.com/magento/magento2-sample-data"
						target="_blank"
						rel="noopener noreferrer"
					>
						Magento sample data
					</a>, © Magento, Inc.,
					<a
						href="https://opensource.org/license/afl-3-0-php"
						target="_blank"
						rel="noopener noreferrer"
					>
						AFL 3.0
					</a>. Cropped, shrunk and enlarged by Mochify.
				</figcaption>
			</figure>

			<h3>Tiny text can come back wrong</h3>
			<p class="mb-4">
				We also tried a much smaller copy of the DVD photo, 375 pixels tall. The title and tagline
				stayed readable. The small "Fitness Studio" line under the logo did not: the ordinary resize
				left it blurred, and ours drew crisper letters, some of them the wrong shape.
			</p>
			<p class="mb-4">
				That second kind of failure is easier to miss, because a crisp wrong letter doesn't look
				like a mistake.
			</p>
			<figure class="compare">
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					class="compare-row"
					role="group"
					aria-label="Figure 3. Small print from a 375-pixel copy: ordinary resize, Mochify 2x, and the real original."
					tabindex="0"
				>
					<div class="compare-panel">
						<p class="compare-label">Ordinary resize</p>
						<img
							src="/guides/enlarge-photo-without-losing-quality/fig3-small-print-ordinary-resize.webp"
							alt="The words Fitness Studio under a logo, blurred after an ordinary resize"
							width="840"
							height="360"
							loading="lazy"
							decoding="async"
						/>
					</div>
					<div class="compare-panel">
						<p class="compare-label">Mochify 2x</p>
						<img
							src="/guides/enlarge-photo-without-losing-quality/fig3-small-print-mochify-2x.webp"
							alt="The same words enlarged by Mochify, with some letters the wrong shape"
							width="840"
							height="360"
							loading="lazy"
							decoding="async"
						/>
					</div>
					<div class="compare-panel">
						<p class="compare-label">Original</p>
						<img
							src="/guides/enlarge-photo-without-losing-quality/fig3-small-print-original.webp"
							alt="The same words in the original photo, clear and correct"
							width="840"
							height="360"
							loading="lazy"
							decoding="async"
						/>
					</div>
				</div>
				<figcaption>
					<strong>Figure 3.</strong> Small print from a 375-pixel copy: ordinary resize, Mochify 2x,
					and the real original. Photo:
					<a
						href="https://github.com/magento/magento2-sample-data"
						target="_blank"
						rel="noopener noreferrer"
					>
						Magento sample data
					</a>, © Magento, Inc.,
					<a
						href="https://opensource.org/license/afl-3-0-php"
						target="_blank"
						rel="noopener noreferrer"
					>
						AFL 3.0
					</a>. Cropped, shrunk and enlarged by Mochify.
				</figcaption>
			</figure>

			<h3>It helped more on heavily compressed photos</h3>
			<p class="mb-4">
				We saved two of the small copies again at JPEG quality 35, low enough to leave blocky marks.
				On both, the upscaled version beat the ordinary resize on edge sharpness and on two standard
				scores for closeness to the original. Most of the blocky halo around the lettering went too.
			</p>
			<h3>What the numbers don't show</h3>
			<ul class="mb-6 list-disc space-y-2 pl-6">
				<li>
					<strong>Even the best result kept half the original's edge sharpness.</strong> It is a better
					enlargement, not a replacement for the original.
				</li>
				<li>
					<strong>Pixel-by-pixel scores were close.</strong> On SSIM, a common similarity score, the ordinary
					resize was slightly ahead on all six clean photos. On PSNR, another one, ours was ahead on five
					of six. The gain you can see is in the edges.
				</li>
				<li>
					<strong>These were clean studio shots, shrunk for the test.</strong> We did not test photos
					that were blurry or noisy to begin with. Expect less from those.
				</li>
				<li>
					<strong>We tested small photos and one upscaler, our own.</strong> We did not run Photoshop,
					Lightroom, Windows Photos or Canva, so we can't tell you how they compare.
				</li>
			</ul>
		</section>
		<section id="which-photos-are-worth-enlarging" class="scroll-mt-24">
			<SectionHeading>Which Photos Are Worth Enlarging?</SectionHeading>
			<p class="mb-4">
				Enlarge a photo that is sharp but small. Retake one that is blurry, or that has to show fine
				detail.
			</p>
			<GuideTable class="my-6" fit>
				<table>
					<thead><tr><th>Your photo</th><th>Enlarge or retake?</th></tr></thead>
					<tbody>
						<tr><td>Packaging, books, boxes, big lettering</td><td>Enlarge</td></tr>
						<tr>
							<td>Hard-edged items: electronics, toys, furniture outlines</td><td>Enlarge</td>
						</tr>
						<tr><td>Chunky knit, visible stitching</td><td>Enlarge, then check it closely</td></tr>
						<tr>
							<td>Fine fabric, wood grain, leather grain</td><td>
								Retake if the texture matters to the buyer
							</td>
						</tr>
						<tr>
							<td>Serial numbers, hallmarks, care labels</td><td>Retake as a separate close-up</td>
						</tr>
						<tr><td>Out of focus or motion blur</td><td>Retake</td></tr>
					</tbody>
				</table>
			</GuideTable>
			<p class="mb-4">
				<strong>A worked example.</strong> Say you are selling a boxed board game, and your only photo
				is 480 x 480. eBay wants at least 500 x 500. Doubled, the photo is 960 x 960, and the big lettering
				on the box looks clean. But the line of small print along the bottom has come back with odd letters.
			</p>
			<p class="mb-4">
				Don't try to fix the small print by enlarging again. Take one close-up of that side of the
				box and add it as a second photo. The enlarged photo shows what the item is, and the
				close-up shows what the small print says.
			</p>
			<p class="mb-4"><strong>How to check a result:</strong></p>
			<ol class="mb-6 list-decimal space-y-2 pl-6">
				<li>Open the enlarged photo and set the zoom to 100%.</li>
				<li>
					Read every word in it, including logos and labels. Compare them with the item or the small
					photo.
				</li>
				<li>
					Look at one area of fabric, wood or skin. If it looks smeared or waxy, use the original or
					retake it.
				</li>
			</ol>
		</section>
		<section id="look-for-a-bigger-copy-first" class="scroll-mt-24">
			<SectionHeading>
				How to Make a Low Resolution Image High Resolution: Look for a Bigger Copy First
			</SectionHeading>
			<p class="mb-4">
				The best way to get a high resolution image is to find the one you already had. Small photos
				are often copies, and the full-size original has real detail that no enlarger can match.
			</p>
			<p class="mb-4">Check these before you enlarge anything:</p>
			<ul class="mb-6 list-disc space-y-2 pl-6">
				<li>
					<strong>The phone or camera that took it.</strong> A photo straight from a recent phone is usually
					bigger than any marketplace asks for.
				</li>
				<li>
					<strong>Your cloud backup.</strong> Download the original rather than saving the preview on
					screen.
				</li>
				<li>
					<strong>Chat apps.</strong> Many send a smaller copy. Ask the sender to share it again as a
					file or document instead of a photo.
				</li>
				<li>
					<strong>Screenshots.</strong> A screenshot only has as many pixels as the screen showed. Go
					back to the photo itself.
				</li>
				<li>
					<strong>Crops.</strong> If you cropped tightly, go back to the uncropped version and crop less.
				</li>
				<li>
					<strong>An old print.</strong> Scan it again at a higher DPI setting instead of enlarging the
					first scan.
				</li>
			</ul>
			<p class="mb-4">
				If the item is still in front of you, a new photo in good light beats every method in this
				guide.
			</p>
		</section>
		<section id="how-to-enlarge-a-picture" class="scroll-mt-24">
			<SectionHeading>
				How to Enlarge a Picture on Mac, Windows, Photoshop, Canva or Online
			</SectionHeading>
			<p class="mb-4">
				On a Mac you already have an ordinary resize in Preview. AI upscaling is in Photoshop,
				Lightroom, Canva, the Photos app on some Windows PCs, and online tools such as ours.
			</p>
			<GuideTable class="my-6">
				<table>
					<thead>
						<tr><th>Where</th><th>Type</th><th>How far it goes</th><th>Watch for</th></tr>
					</thead>
					<tbody>
						<tr>
							<td>Preview (Mac)</td><td>Ordinary resize</td><td>Any size you type</td><td>
								Gets softer as it grows
							</td>
						</tr>
						<tr><td>Photos (Windows)</td><td>AI</td><td>Up to 8x</td><td>Copilot+ PCs only</td></tr>
						<tr>
							<td>Photoshop, Lightroom</td><td>AI</td><td>2x width and height</td><td>
								Once per photo; saves a DNG file
							</td>
						</tr>
						<tr>
							<td>Canva</td><td>AI</td><td>4x or 16x, chosen for you</td><td>
								JPG or PNG; once per image
							</td>
						</tr>
						<tr>
							<td>
								<a href="https://mochify.app/solutions/enlarge-product-photos">
									Mochify's photo enlarger
								</a>
							</td><td>AI</td><td>Up to 2x</td><td>Photos up to about 2 megapixels; saves a JPG</td>
						</tr>
					</tbody>
				</table>
			</GuideTable>
			<p class="mb-4">
				A bigger number is not a better result. At 8x, 63 of every 64 pixels are guesses.
			</p>
			<h3>Mac: Preview</h3>
			<ol class="mb-6 list-decimal space-y-2 pl-6">
				<li>Duplicate the file, so you keep the original, and open the copy in Preview.</li>
				<li>Choose <strong>Tools &gt; Adjust Size</strong>.</li>
				<li>Tick <strong>Scale proportionally</strong> and <strong>Resample image</strong>.</li>
				<li>Set the units to pixels and type the new width.</li>
				<li>Click OK and save.</li>
			</ol>
			<p class="mb-4">
				If Resample image is not ticked, you only change the print size and no pixels are added. <a
					href="https://support.apple.com/guide/preview/prvw2015/mac"
					target="_blank"
					rel="noopener noreferrer"
				>
					Apple's guide
				</a> covers the other options.
			</p>
			<h3>Windows: Photos</h3>
			<p class="mb-4">
				On a Copilot+ PC, open the photo in the Photos app, choose <strong>Edit</strong>, and look
				for <strong>Super resolution</strong>. Pick a scale and compare before and after.
				<a
					href="https://support.microsoft.com/en-gb/windows/ai/ai-apps/super-resolution-in-photos"
					target="_blank"
					rel="noopener noreferrer"
				>
					Microsoft says
				</a> it runs on the device, and that other PCs don't have it. If yours is one of them, use an
				online tool.
			</p>
			<h3>Photoshop and Lightroom</h3>
			<ul class="mb-6 list-disc space-y-2 pl-6">
				<li>
					<strong>Lightroom:</strong> choose <strong>Photo &gt; Enhance</strong>, select
					<strong>Super Resolution</strong>, then click Enhance.
				</li>
				<li>
					<strong>Photoshop:</strong> open the photo in Camera Raw, find
					<strong>Super Resolution</strong>, and apply it. Adobe's own pages describe slightly
					different menus, so yours may not match older tutorials.
				</li>
			</ul>
			<p class="mb-4">
				Super Resolution <a
					href="https://helpx.adobe.com/camera-raw/using/enhance.html"
					target="_blank"
					rel="noopener noreferrer"
				>
					doubles the width and height
				</a>, which is four times the pixels, and works on JPEGs as well as raw files. You can only
				use it once on each photo.
			</p>
			<p class="mb-4">
				Photoshop's ordinary route is <strong>Image &gt; Image Size</strong>. Tick
				<strong>Resample</strong>
				and choose <strong>Preserve Details</strong>. Adobe itself says that with this kind of
				enlarging, Photoshop
				<a
					href="https://www.adobe.com/creativecloud/photography/discover/increase-resolution.html"
					target="_blank"
					rel="noopener noreferrer"
				>
					"has to guess"
				</a> how the new pixels should look.
			</p>
			<h3>Canva</h3>
			<p class="mb-4">
				Select the image, choose <strong>Edit</strong>, then <strong>Upscale</strong> under Tools.
				Canva takes JPG and PNG files up to 25 megapixels and picks 4x or 16x for you. On the free
				plan it
				<a
					href="https://www.canva.com/help/upscale-image/"
					target="_blank"
					rel="noopener noreferrer"
				>
					uses your AI allowance
				</a>.
			</p>
			<h3>Online</h3>
			<p class="mb-4">
				An online enlarger is the quickest route when you only have a few small photos and no
				editing software. The <a href="#mochify-workflow">Mochify workflow</a> below shows ours step by
				step.
			</p>
		</section>
		<section id="enlarging-a-photo-for-a-listing" class="scroll-mt-24">
			<SectionHeading>Enlarging a Photo for eBay, Etsy, Amazon or Vinted</SectionHeading>
			<p class="mb-4">
				Enlarging can get a small photo past a marketplace's minimum size, but the photo must still
				be your own and still show the item as it is. On Etsy, an enlarged photo can only be an
				extra.
			</p>
			<GuideTable class="my-6">
				<table>
					<thead>
						<tr>
							<th class="!whitespace-normal">Marketplace</th><th class="!whitespace-normal">
								Size to aim for
							</th><th class="!whitespace-normal"> Smallest photo that gets there at 2x </th><th
								class="!whitespace-normal"
							>
								Can you use an enlarged photo?
							</th>
						</tr>
					</thead>
					<tbody>
						<tr>
							<td>eBay</td><td>500 x 500 minimum, about 1,600 x 1,600 recommended</td><td>
								250 px for the minimum, 800 px for 1,600
							</td><td>Yes, if it is your photo and accurate</td>
						</tr>
						<tr>
							<td>Etsy</td><td>2,000 px recommended</td><td>1,000 px</td><td>
								<strong>As an extra photo only</strong>
							</td>
						</tr>
						<tr>
							<td>Amazon</td><td>500 px minimum, 1,000 px for zoom, 1,600 px recommended</td><td>
								250, 500 or 800 px
							</td><td>Check the current image rules in Seller Central first</td>
						</tr>
						<tr>
							<td>Vinted</td><td>No pixel size published</td><td>n/a</td><td>Rarely needed</td>
						</tr>
					</tbody>
				</table>
			</GuideTable>
			<h3>eBay</h3>
			<p class="mb-4">
				A photo 300 pixels wide needs 2x to pass <a
					href="https://www.ebay.com/help/selling/listings/adding-pictures-listings?id=4148"
					target="_blank"
					rel="noopener noreferrer"
				>
					eBay's 500-pixel minimum
				</a>. An 800-pixel photo can reach the recommended 1,600.
			</p>
			<p class="mb-4">
				A 200-pixel photo can't get there. Doubled, it is 400, still under the minimum. You could
				enlarge it a second time, but that pass would be working from pixels the first one made up.
				We haven't tested that and wouldn't list with it. Find a bigger copy or take a new photo.
			</p>
			<p class="mb-4">
				If you list something as used, eBay does not allow a catalog or stock photo of it, so
				enlarging a small picture from a brand's website is not a way around the size rule.
			</p>
			<p class="mb-4">
				If your photo is already big enough and only needs resizing or converting, use the <a
					href="https://mochify.app/solutions/ebay-image-converter"
				>
					eBay image resizer
				</a>. It does not enlarge.
			</p>
			<h3>Etsy</h3>
			<p class="mb-4">
				Most Etsy listings need at least one <strong>unedited photo</strong> of the actual item
				against a real background. You can crop or resize that photo, add a watermark or change its
				file type, but
				<a
					href="https://community.etsy.com/forum/announcements-290/topic/updated-nov-6-important-updates-to-ai-on-etsy-190573/"
					target="_blank"
					rel="noopener noreferrer"
				>
					Etsy says to avoid AI-powered tools
				</a> when you do, because the photo may be flagged as AI-edited.
			</p>
			<GlassInfoBox type="warning" title="Extra photos only on Etsy">
				<p class="mb-4">
					AI upscaling is an AI-powered tool, ours included. <strong>
						Never use an enlarged photo as your one unedited photo.
					</strong>
				</p>
			</GlassInfoBox>
			<p class="mb-4">
				Your other photos have more room. <a
					href="https://help.etsy.com/hc/en-us/articles/115015663347"
					target="_blank"
					rel="noopener noreferrer"
				>
					Etsy's image rules
				</a> allow AI tools there, including for resizing, as long as the photo still shows the item's
				true color, condition, scale and materials. Etsy also asks you to note AI edits in the listing
				description.
			</p>
			<p class="mb-4">In practice:</p>
			<ol class="mb-6 list-decimal space-y-2 pl-6">
				<li>
					Take one new photo of the item and leave it alone. It does not have to be the first photo
					in the listing.
				</li>
				<li>Add the enlarged photo as an extra.</li>
				<li>Mention the edit in the description.</li>
			</ol>
			<p class="mb-4">
				Etsy plans to start checking listings proactively in early 2027. Some items have exceptions,
				so read Etsy's page if you sell digital, customized or print-on-demand goods. Our <a
					href="https://mochify.app/guides/etsy-listing-photo-size-guide"
				>
					Etsy photo size guide
				</a> covers sizes and cropping.
			</p>
			<h3>Amazon and Vinted</h3>
			<p class="mb-4">
				Amazon turns on zoom at 1,000 pixels, so a photo between 500 and 1,000 is the one that gains
				most from being bigger. The <a
					href="https://mochify.app/guides/product-image-requirements-marketplace-guide"
				>
					marketplace image requirements guide
				</a> has the rest of Amazon's rules, along with other platforms.
			</p>
			<p class="mb-4">
				Vinted publishes no pixel size, so there is rarely a reason to enlarge for it. It does ask
				for real photos that represent the item accurately. See <a
					href="https://mochify.app/guides/vinted-background-removal-rules"
				>
					what Vinted allows
				</a> before you edit anything.
			</p>
		</section>
		<section id="how-to-enlarge-a-picture-for-printing" class="scroll-mt-24">
			<SectionHeading>How to Enlarge a Picture for Printing</SectionHeading>
			<p class="mb-4">
				Divide the photo's width in pixels by the print's width in inches. If the answer is 300 or
				more, print it as it is. Between 150 and 300 it will usually look fine. Below 150, enlarge
				it or choose a smaller print.
			</p>
			<p class="mb-4">
				Those two numbers are common print guidance. <a
					href="https://www.artifactuprising.com/diy/how-to-enlarge-photo"
					target="_blank"
					rel="noopener noreferrer"
				>
					Artifact Uprising
				</a>, a photo printing company, recommends 300 DPI for its best prints, says most photos
				still look good at 150, and advises against going past double.
			</p>
			<GuideTable class="my-6">
				<table>
					<thead>
						<tr><th>Print size</th><th>Pixels for 300 DPI</th><th>Pixels for 150 DPI</th></tr>
					</thead>
					<tbody>
						<tr><td>4 x 6 in</td><td>1,200 x 1,800</td><td>600 x 900</td></tr>
						<tr><td>5 x 7 in</td><td>1,500 x 2,100</td><td>750 x 1,050</td></tr>
						<tr><td>8 x 10 in</td><td>2,400 x 3,000</td><td>1,200 x 1,500</td></tr>
						<tr><td>11 x 14 in</td><td>3,300 x 4,200</td><td>1,650 x 2,100</td></tr>
						<tr><td>16 x 20 in</td><td>4,800 x 6,000</td><td>2,400 x 3,000</td></tr>
					</tbody>
				</table>
			</GuideTable>
			<p class="mb-4">
				The right-hand column is also the smallest photo that reaches 300 DPI when you double it.
			</p>
			<p class="mb-4">
				<strong>A worked example.</strong> You want an 8 x 10 in print of a photo that is 1,000 x 1,250
				pixels.
			</p>
			<ol class="mb-6 list-decimal space-y-2 pl-6">
				<li>1,000 divided by 8 is 125 DPI. That is under 150, so it may look soft.</li>
				<li>Enlarge it 2x, to 2,000 x 2,500.</li>
				<li>2,000 divided by 8 is 250 DPI. That is in the "usually fine" range.</li>
			</ol>
			<p class="mb-4">
				The arithmetic has improved, but the photo has no more real detail than before. Edges will
				look cleaner, and fine texture will still be soft up close. We measured files, not prints,
				so order one small print before you pay for a big one.
			</p>
			<p class="mb-4"><strong>Two things that go wrong:</strong></p>
			<ul class="mb-6 list-disc space-y-2 pl-6">
				<li>
					<strong>Changing only the DPI number.</strong> Typing 300 into a resolution box without resampling
					adds no pixels. It just makes the print smaller on paper.
				</li>
				<li>
					<strong>The wrong shape.</strong> An 8 x 10 print is a different shape from a 4 x 6, so something
					gets cropped. Crop it yourself first, then enlarge.
				</li>
			</ul>
			<p class="mb-4">
				Mochify's enlarger takes photos up to about 2 megapixels, such as 1,600 x 1,300. Doubled to
				3,200 x 2,600, that prints at about 10.7 x 8.7 in at 300 DPI. For anything bigger, use
				Lightroom or Photoshop.
			</p>
		</section>
		<section id="mochify-workflow" class="scroll-mt-24">
			<SectionHeading>Mochify Workflow: Enlarge a Small Product Photo</SectionHeading>
			<p class="mb-4">
				If size is the only problem, use the photo enlarger: pick a size, drop in the photo and
				download it. If the photo needs other changes too, tell Magic Flow what you want in one
				sentence.
			</p>
			<ol class="workflow-steps mb-8">
				<li>
					<h3>Pick a size</h3>
					<p class="mb-4">
						Open the <a href="https://mochify.app/solutions/enlarge-product-photos">
							product photo enlarger
						</a>. <strong>2x</strong> doubles the width and height. <strong>1,000px</strong> and
						<strong>1,600px</strong> set the long edge.
					</p>
				</li>
				<li>
					<h3>Add your photos</h3>
					<p class="mb-4">
						JPG, PNG, WebP, AVIF, HEIC and HEIF all work, up to about 2 megapixels each.
					</p>
				</li>
				<li>
					<h3>Press Enlarge and download</h3>
					<p class="mb-4">
						You get a JPG in the same shape, and the page shows its size before and after.
					</p>
				</li>
				<li>
					<h3>Check it at 100% zoom</h3>
					<p class="mb-4">Read any words and logos before you use the photo.</p>
				</li>
			</ol>
			<p class="mb-4">
				It usually takes a few seconds a photo. If you pick 1,000px or 1,600px and the photo is
				already bigger, it is made smaller to match. Transparent areas turn white, because the
				result is a JPG.
			</p>
			<p class="mb-4">
				You can enlarge 3 photos a month with no signup, or 25 with a free account, up to 3 at a
				time. Each photo uses one image from your allowance.
			</p>
			<h3>When the photo needs more than a bigger size</h3>
			<p class="mb-4">
				Open <a href="https://mochify.app/flow">Magic Flow</a>, add a photo of up to about 2
				megapixels, and type everything you want at once. For example:
				<code>upscale to 1600px, remove the background and save as jpg on white</code>
			</p>
			<p class="mb-4">
				<strong>Use the word "upscale."</strong> In our test, the same request with "resize" did not enlarge
				the photo. Magic Flow kept its size and offered a choice of "Upscale 2x" or "Keep original size"
				before using any of the allowance.
			</p>
			<p class="mb-4">
				<strong>It stops at 2x.</strong> We asked for 1,600 pixels twice. An 800 x 800 photo came back
				at 1,600 x 1,600. A 500 x 500 photo came back at 1,000 x 1,000, with a message saying that was
				as large as it goes.
			</p>
			<h3>If the photo is big enough but blocky</h3>
			<p class="mb-4">
				That is compression damage, not a size problem. The <a
					href="https://mochify.app/solutions/remove-jpeg-artifacts"
				>
					JPEG artifact remover
				</a> cleans light blocks and speckles and keeps the photo at its original size. Very heavy blocks
				can stay, and it won't repair a tiny picture that has been stretched until the pixels show.
			</p>
			<h3>Privacy</h3>
			<p class="mb-4 text-base">
				Your photo is sent to Mochify's servers over an encrypted connection, processed in memory
				and discarded. It is not saved to disk, used to train AI, or sent to another company for
				enlarging.
			</p>
			<p class="mb-4">
				Developers can run the operation we tested with <code>
					POST /v1/squish?type=jpg&amp;upscale=1
				</code>. The <a href="https://mochify.app/docs">API docs</a> have the details.
			</p>
		</section>
		<section id="cheat-sheet" class="scroll-mt-24">
			<SectionHeading>Cheat Sheet</SectionHeading>
			<GuideTable class="my-6" fit>
				<table>
					<thead><tr><th>Situation</th><th>Do this</th></tr></thead>
					<tbody>
						<tr>
							<td>You might have a bigger copy</td><td>Find it first. It beats any enlarger</td>
						</tr>
						<tr>
							<td>Sharp but small, hard edges or lettering</td><td>
								Enlarge up to 2x with an AI upscaler
							</td>
						</tr>
						<tr><td>Fine fabric or grain that matters</td><td>Retake the photo</td></tr>
						<tr><td>Small print or a serial number</td><td>Take a separate close-up</td></tr>
						<tr><td>Blurry photo</td><td>Retake. Enlarging won't fix it</td></tr>
						<tr><td>Right size but blocky</td><td>Clean up the compression, don't enlarge</td></tr>
						<tr><td>eBay, under 500 px</td><td>250 px or more reaches 500 at 2x</td></tr>
						<tr><td>Etsy</td><td>Extra photos only, never the one unedited photo</td></tr>
						<tr>
							<td>8 x 10 in print</td><td>2,400 x 3,000 px is ideal, 1,200 x 1,500 usually fine</td>
						</tr>
						<tr>
							<td>Any print</td><td>
								Pixels across divided by inches across: 300 ideal, 150 usually fine
							</td>
						</tr>
						<tr><td>Every time</td><td>Check words and logos at 100% zoom</td></tr>
					</tbody>
				</table>
			</GuideTable>
			<p class="mb-4">
				<strong>The 30-second version:</strong> find the original if you can. If you can't, enlarge once,
				no more than 2x, then read every word in the result at 100% zoom.
			</p>
		</section>

		<GlassFAQs items={faqItems} />

		<GlassCTA href="/solutions/enlarge-product-photos" label="Enlarge a photo">
			<strong>Got a photo that is too small to list?</strong> Try the
			<a href="https://mochify.app/solutions/enlarge-product-photos">photo enlarger</a>, free for 3
			photos a month with no signup. If it needs more than a bigger size, open
			<a href="https://mochify.app/flow">Magic Flow</a>
			and type <em>"upscale to 1600px, remove the background and save as jpg on white"</em>.
		</GlassCTA>

		<RelatedGuidesGrid guides={related} />
	</div>
</article>

<style>
	/* Three-panel comparisons. Phones swipe between large panels, with the next
	   one peeking in; desktops get all three side by side, wider than the text
	   column where there is room, so the differences stay visible. */
	.compare {
		margin: 1.75rem 0;
	}

	.compare-row {
		display: flex;
		gap: 0.75rem;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		padding-bottom: 0.5rem;
	}

	.compare-panel {
		flex: 0 0 86%;
		scroll-snap-align: start;
	}

	.compare-label {
		margin: 0 0 0.5rem;
		font-size: 0.875rem;
		font-weight: 800;
		color: var(--color-cocoa-ink);
	}

	.compare-panel img {
		display: block;
		width: 100%;
		height: auto;
		margin: 0;
		border-radius: 1rem;
		border: 1px solid rgba(240, 98, 146, 0.15);
	}

	.compare figcaption {
		margin-top: 0.5rem;
		font-size: 0.875rem;
		line-height: 1.6;
		color: var(--color-cocoa-deep);
	}

	@media (min-width: 768px) {
		.compare-panel {
			flex: 1 1 0;
			min-width: 0;
		}
	}

	@media (min-width: 1280px) {
		.compare-row {
			margin-inline: -9rem;
		}
	}

	/* Step titles are authored as <h3>, so this is a plain list, not StepList. */
	.workflow-steps {
		list-style: none;
		counter-reset: step;
		padding: 0;
	}

	.workflow-steps > li {
		counter-increment: step;
		position: relative;
		padding: 0 0 1.5rem 3.25rem;
	}

	.workflow-steps > li:last-child {
		padding-bottom: 0;
	}

	.workflow-steps > li::before {
		content: counter(step);
		position: absolute;
		left: 0;
		top: 0;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 9999px;
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 800;
		font-size: 0.95rem;
		color: #fff;
		background: linear-gradient(135deg, #f06292 0%, #ffb3c6 100%);
		box-shadow: 0 4px 12px rgba(240, 98, 146, 0.25);
	}

	.workflow-steps h3 {
		margin: 0.2rem 0 0.5rem;
	}

	.workflow-steps p {
		margin: 0;
	}
</style>
