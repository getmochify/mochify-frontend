<script>
	import ReadProgress from '$lib/components/ReadProgress.svelte';
	import SectionHeading from '$lib/components/SectionHeading.svelte';
	import GuideSchema from '$lib/components/GuideSchema.svelte';
	import GuideCTA from '$lib/components/GuideCTA.svelte';
	import AccentTitle from '$lib/components/guide-demo/AccentTitle.svelte';
	import GlassFAQs from '$lib/components/guide-demo/GlassFAQs.svelte';
	import GlassInfoBox from '$lib/components/guide-demo/GlassInfoBox.svelte';
	import GuideFlowPrompt from '$lib/components/guide-demo/GuideFlowPrompt.svelte';
	import GuideTable from '$lib/components/guide-demo/GuideTable.svelte';
	import GuideTOC from '$lib/components/guide-demo/GuideTOC.svelte';
	import RelatedGuidesGrid from '$lib/components/guide-demo/RelatedGuidesGrid.svelte';

	// Rewritten 2026-12-24. What each prompt does is taken from the system
	// prompts in mochify-worker (src/index.ts, aiPhoto.ts, extend.ts), so check
	// this page when those change. Costs and plan limits: content-ops ledger v129.
	const slug = 'ai-image-compression-natural-language-2026';
	const pageUrl = `https://mochify.app/guides/${slug}`;

	const metadata = {
		title: 'AI Image Compression in Plain English: What You Can Ask Mochify to Do',
		seoTitle: 'AI Image Compression with Natural Language: What to Type',
		description:
			'Every kind of request Mochify understands, with prompts you can copy: compress, resize, crop, remove backgrounds, upscale, AI edits, PDFs and video.',
		category: 'AI & Automation',
		readTime: '8 min read',
		date: 'March 8, 2026',
		lastUpdated: 'December 28, 2026'
	};

	const keywords =
		'ai image compression, natural language image compression, image compression prompts, ai image editor prompts, magic flow, compress image with ai';

	const toc = [
		{ id: 'how-it-works', label: 'How it works' },
		{ id: 'images', label: 'Compress, convert, resize and crop' },
		{ id: 'backgrounds', label: 'Backgrounds, faces and light' },
		{ id: 'ai', label: 'AI scenes, edits and upscaling' },
		{ id: 'pdfs', label: 'PDFs' },
		{ id: 'video', label: 'Video and audio' },
		{ id: 'better-prompts', label: 'How to get what you meant' },
		{ id: 'limits', label: "What it can't do" },
		{ id: 'faq', label: 'FAQ' }
	];

	/** @param {string} prompt */
	const flowHref = (prompt) =>
		`/flow?prompt=${encodeURIComponent(prompt)}&from=${encodeURIComponent(slug)}`;

	const imagePrompts = [
		{
			prompt: 'compress these',
			result: 'Smaller files in the same format, at a quality Mochify picks for each picture.'
		},
		{
			prompt: 'convert to WebP and AVIF at 1200px and 500px',
			result: 'Four files per photo: both formats at both sizes.'
		},
		{
			prompt: 'get this under 500 KB',
			result:
				'A file no bigger than 500 KB. If compression alone is not enough, the picture is scaled down.'
		},
		{
			prompt: 'under 1 MB but do not resize',
			result: 'The same limit, reached by compression only. The dimensions stay as they are.'
		},
		{
			prompt: 'crop to 1:1 and 4:5',
			result: 'Two crops of each photo, both framed around the subject.'
		},
		{
			prompt: 'fit within 1920x1080',
			result: 'The whole picture, shrunk until it fits the box. Nothing is cut off.'
		},
		{
			prompt: 'make these ready for eBay',
			result: 'A 1600 x 1600 JPEG, cropped around the subject.'
		},
		{
			prompt: 'lossless JPEG XL',
			result: 'A pixel-for-pixel copy when the original is a PNG.'
		}
	];

	const backgroundPrompts = [
		{
			prompt: 'remove the background',
			result: 'A cut-out with a transparent background. A JPEG comes back as a PNG.'
		},
		{
			prompt: 'remove the background and make it white, save as JPG',
			result: 'The subject on plain white.'
		},
		{
			prompt: 'remove the background and add a soft shadow',
			result: 'A cut-out with a drop shadow under it. Needs a Day Pass or a paid plan.'
		},
		{
			prompt: 'blur the faces',
			result:
				'Faces are found and blurred automatically. Small or side-on faces can be missed, so check the result.'
		},
		{
			prompt: 'make it a bit brighter and sharper',
			result: 'A small lift in brightness, plus more definition.'
		}
	];

	const aiPrompts = [
		{
			prompt: 'put it on a marble counter in soft morning light',
			result: 'Your product on a new, AI-generated background.'
		},
		{
			prompt: 'remove the trash can on the left',
			result: 'An AI edit that takes the object out and fills the gap.'
		},
		{
			prompt: 'extend to 16:9',
			result: 'A wider picture. AI paints the new edges and your original pixels stay as they were.'
		},
		{
			prompt: 'upscale to 1600px',
			result: 'A larger picture, up to twice the original size. Costs the same as any other image.'
		}
	];

	const pdfPrompts = [
		{
			prompt: 'compress this PDF',
			result: 'The same PDF with the images inside it recompressed. Text stays as text.'
		},
		{
			prompt: 'extract the images as WebP',
			result: 'The photos and graphics inside the PDF, as separate files.'
		},
		{ prompt: 'convert pages to PNG at 300 DPI', result: 'One picture per page.' },
		{ prompt: 'split into individual pages', result: 'One single-page PDF per page.' },
		{
			prompt: 'merge into one PDF',
			result: 'One document, with the files in the order you added them.'
		}
	];

	const videoPrompts = [
		{ prompt: 'convert to MP4 at 720p', result: 'A file that plays almost anywhere.' },
		{ prompt: 'WebM and MP4', result: 'Both versions, ready for a web page.' },
		{ prompt: 'extract the audio as MP3', result: 'The soundtrack on its own.' }
	];

	const faqItems = [
		{
			q: 'What AI model does Mochify use to read prompts?',
			a: "Claude Haiku 5.5, a model from Anthropic. It gets your words plus each file's number, format and dimensions. It never gets the picture, the filename or the metadata."
		},
		{
			q: 'Do I need to write precise technical descriptions?',
			a: 'No. "Make it smaller" and "ready for eBay" both work. Be exact when you care about the exact result, such as a pixel width, a file size or a format.'
		},
		{
			q: 'What format do I get if I do not name one?',
			a: 'Usually the format you uploaded. HEIC, HIF and SVG files become JPEG, and a JPEG with its background removed becomes a PNG so it can stay transparent. Marketplace requests such as "ready for Etsy" give you a JPEG.'
		},
		{
			q: 'Does Mochify remove EXIF data?',
			a: 'Yes, by default. Location, camera model and other metadata come off unless you ask to keep them, for example "convert to WebP and keep the metadata".'
		},
		{
			q: 'Can I use it on a batch of files?',
			a: 'Yes. One prompt covers every file you add: up to 3 at a time on the free plan, and 25 on Seller or a Day Pass. Each file you get back counts as one image, so 10 photos in two formats use 20.'
		},
		{
			q: 'Is my image stored after processing?',
			a: 'No. Images and PDFs are processed in memory, are not kept, and are never used to train AI. Video is converted in your browser and is not uploaded at all.'
		},
		{
			q: 'Can I write in a language other than English?',
			a: 'Yes. Type in your own language and Mochify replies in it.'
		}
	];

	const related = [
		{
			title: 'AI Image Compression and Conversion: Describe the Result, Skip the Settings',
			href: '/guides/ai-image-compression-conversion',
			desc: 'why image settings are hard to get right, and the same prompts from the command line or an AI assistant.'
		},
		{
			title: 'The 2026 Guide to Next-Gen Formats: WebP, AVIF, and JPEG XL',
			href: '/guides/2026-guide-next-gen-formats',
			desc: 'which format to ask for, with benchmarks.'
		},
		{
			title: 'The Risks of EXIF Data in Image Compression (2026)',
			href: '/guides/exif-data-risks-image-compression-2026',
			desc: 'what your camera writes into a photo, and why it matters.'
		},
		{
			title: 'Privacy & Image Optimization: A Comprehensive Guide (2026)',
			href: '/guides/privacy-image-optimization',
			desc: 'what happens to a file after you upload it.'
		},
		{
			title: 'How to Self-Host an Image Optimization API with Docker',
			href: '/guides/self-hosting-image-optimization-docker',
			desc: 'for teams who want to run it themselves.'
		}
	];
</script>

{#snippet promptTable(/** @type {{ prompt: string, result: string }[]} */ rows)}
	<GuideTable class="my-6" fit>
		<table>
			<thead>
				<tr>
					<th>Type this</th>
					<th>What you get</th>
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.prompt)}
					<tr>
						<td><a href={flowHref(row.prompt)}>{row.prompt}</a></td>
						<td>{row.result}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</GuideTable>
{/snippet}

<ReadProgress />

<svelte:head>
	<title>{metadata.seoTitle}</title>
	<meta name="description" content={metadata.description} />
	<meta name="keywords" content={keywords} />
	<meta property="og:type" content="article" />
	<meta property="og:description" content={metadata.description} />
	<meta property="og:url" content={pageUrl} />

	<GuideSchema
		name={metadata.title}
		url={pageUrl}
		description={metadata.description}
		datePublished="2026-03-08"
		dateModified="2026-12-28"
		article={{
			about: [
				'AI image compression',
				'Natural language image editing',
				'Magic Flow',
				'Background removal',
				'PDF compression'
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
			<AccentTitle title={metadata.title} accent="AI Image Compression" />
		</h1>
		<div
			class="mt-5 h-1 w-16 rounded-full bg-gradient-to-r from-mochi-pink to-mochi-pink-soft"
		></div>
		<p class="mt-5 mb-0 text-sm font-bold text-cocoa-milk">
			{metadata.readTime} · Published {metadata.date} · Updated {metadata.lastUpdated} · Mochify Engineering
			Team
		</p>

		<p class="article-intro mt-8 mb-0 text-xl leading-relaxed text-cocoa-deep opacity-90">
			With <a href="/flow">Magic Flow</a>, you add your files, say what you want, and get them back
			done. The catch with a text box is that it doesn't show you what it can do. This page does:
			what you can ask for, what each request costs, and what it will turn down.
		</p>
		<p class="mt-5 mb-0 text-lg leading-relaxed text-cocoa-deep">
			Every prompt in the tables is a link. Tap one and it opens in Magic Flow, ready for your
			files.
		</p>
	</header>

	<div class="space-y-12">
		<section>
			<GuideTOC items={toc} />
		</section>

		<GuideFlowPrompt
			from={slug}
			heading="Try one now"
			prompt="convert to WebP, resize to 1200px and keep each file under 200 KB"
			note="Change the words to suit your photos."
			others={[
				{ label: 'Remove the background', prompt: 'remove the background' },
				{ label: 'Get it under 1 MB', prompt: 'get this under 1 MB' },
				{ label: 'Square and 4:5', prompt: 'crop to 1:1 and 4:5' }
			]}
		/>

		<section id="how-it-works" class="scroll-mt-24">
			<SectionHeading>How it works</SectionHeading>
			<p class="mb-4">
				A language model, <a
					href="https://platform.claude.com/docs/en/models/haiku-5-5/overview"
					target="_blank"
					rel="noopener noreferrer"
				>
					Claude Haiku 5.5
				</a>, turns your sentence into settings: format, size, crop, quality. Mochify's own image
				engine then does the work.
			</p>
			<p class="mb-4">
				The model that reads your prompt never sees your picture. It gets your words, plus each
				file's number, format and dimensions. That is enough to work out a resize or a crop, and it
				explains one limit: it can't act on something only visible in the photo, such as "blur the
				number plate".
			</p>
			<p class="mb-4">
				Before anything runs, Mochify tells you what it understood. If it can only do part of what
				you asked, it does that part and lists the rest as skipped.
			</p>
		</section>

		<section id="images" class="scroll-mt-24">
			<SectionHeading>Compress, convert, resize and crop</SectionHeading>
			<p class="mb-4">
				These work on every plan. You can combine them in one sentence, and each file you get back
				uses one image from your allowance.
			</p>
			{@render promptTable(imagePrompts)}
			<p class="mb-4">
				You can ask for WebP, AVIF, JPEG XL, JPEG or PNG. If you don't have a preference, WebP is a
				safe choice for a website: <a
					href="https://caniuse.com/webp"
					target="_blank"
					rel="noopener noreferrer"
				>
					all major browsers support it
				</a>.
			</p>
			<p class="mb-4">
				Naming a marketplace sets the size, crop and format for you. Mochify knows eBay, Etsy,
				Amazon, Shopify, Instagram, Vinted, Mercari, Poshmark and Depop. For Amazon it also removes
				the background.
			</p>
			<GlassInfoBox type="note" title="Metadata comes off by default">
				Location, camera model and other EXIF data are removed unless you ask to keep them. Add
				"keep the metadata" if you need it. Our <a
					href="/guides/exif-data-risks-image-compression-2026"
				>
					EXIF guide
				</a> covers what is in there.
			</GlassInfoBox>
		</section>

		<section id="backgrounds" class="scroll-mt-24">
			<SectionHeading>Backgrounds, faces and light</SectionHeading>
			<p class="mb-4">These run on Mochify's own servers. All but the shadow work on every plan.</p>
			{@render promptTable(backgroundPrompts)}
			<p class="mb-4">
				To keep a transparent background, ask for PNG, WebP, AVIF or JPEG XL. JPEG can't store
				transparency, so a cut-out saved as JPEG gets a white background.
			</p>
		</section>

		<section id="ai" class="scroll-mt-24">
			<SectionHeading>AI scenes, edits and upscaling</SectionHeading>
			<p class="mb-4">These requests make new pixels, so check the result before you use it.</p>
			{@render promptTable(aiPrompts)}
			<p class="mb-4">
				You can also start with no file at all. Type something like <a
					href={flowHref('a matte black mug on a white background, square')}
				>
					a matte black mug on a white background, square
				</a> and Mochify makes the picture.
			</p>

			<h3 class="mt-8 mb-3">What they cost</h3>
			<p class="mb-4">
				Upscaling counts as one image. AI backgrounds, edits, extended photos and new AI images each
				use 5 images from your allowance, plus 1 for every file you get back, so a single file uses
				6. If one fails, you get the images back.
			</p>
			<p class="mb-4">
				Those AI requests need an account. Free accounts and the Day Pass include up to 4 a month.
				On Seller, Pro and Growth, the only limit is your monthly allowance. See <a href="/pricing">
					pricing
				</a> for the current numbers.
			</p>

			<h3 class="mt-8 mb-3">When your photo goes to another company</h3>
			<p class="mb-4">
				Making a new image from text sends only your words to Google's image model. For a
				background, Mochify first asks if it can send your photo to Google, and you choose. <strong>
					Keep product exact
				</strong>
				sends only your words: Mochify cuts out your product on its own servers and places it on the
				result. <strong>Allow and blend</strong> sends your photo too, so Google's model can match the
				light and shadows.
			</p>
			<p class="mb-4">
				Two other requests need an AI model to see the photo. Editing what is in the picture uses
				Google. Extending a photo uses a model that runs on Cloudflare. Mochify asks you first, and
				nothing is sent or charged until you agree. It remembers your answer, and you can change it
				in your dashboard.
			</p>
			<GlassInfoBox type="warning" title="Selling something?">
				Don't use an AI edit to change the item's color, condition or shape. Some marketplaces also
				require a real or unedited photo, and an AI-edited one doesn't count.
			</GlassInfoBox>
		</section>

		<section id="pdfs" class="scroll-mt-24">
			<SectionHeading>PDFs</SectionHeading>
			<p class="mb-4">Add a PDF instead of a photo and the same box works on documents.</p>
			{@render promptTable(pdfPrompts)}
			<p class="mb-4">
				Compressing a PDF or taking its images out is free up to 10 pages. Splitting it or turning
				its pages into images needs a Day Pass or a paid plan. Going the other way is on every plan: add your photos and type <a href={flowHref('combine into one PDF, A4')}>
					combine into one PDF, A4
				</a>. The free plan takes up to 3 images per PDF.
			</p>
		</section>

		<section id="video" class="scroll-mt-24">
			<SectionHeading>Video and audio</SectionHeading>
			<p class="mb-4">
				Video and audio files are converted in your browser, so they never leave your device. Speed
				depends on your computer, and long clips take a while.
			</p>
			{@render promptTable(videoPrompts)}
		</section>

		<section id="better-prompts" class="scroll-mt-24">
			<SectionHeading>How to get what you meant</SectionHeading>
			<ul class="my-4 list-disc space-y-3 pl-6">
				<li>
					<strong>Name the format if it matters.</strong> Otherwise you usually get back the format you
					put in. "Best for the web" makes a web-friendly file but doesn't switch a JPEG to WebP.
				</li>
				<li>
					<strong>Say "upscale" if you want it bigger.</strong> "Resize to 2000px" never enlarges a smaller
					photo on its own. Mochify keeps the original size and offers to upscale it.
				</li>
				<li>
					<strong>Give a file size, not a quality number.</strong> If an upload form says 2 MB, type "under
					2 MB". Mochify tests the real size for each picture.
				</li>
				<li>
					<strong>Say what a crop must keep.</strong> "Crop to 4:5, keep the full body" and "square, crop
					to the face" give different results.
				</li>
				<li>
					<strong>Say "without cropping" to keep everything.</strong> "800x500" on its own crops to that
					shape. "800x500 without cropping" shrinks the whole picture to fit.
				</li>
				<li>
					<strong>Put it all in one sentence.</strong> "Remove the background, square, 1600px, JPG" is
					one request, not four.
				</li>
			</ul>
		</section>

		<section id="limits" class="scroll-mt-24">
			<SectionHeading>What it can't do</SectionHeading>
			<ul class="my-4 list-disc space-y-3 pl-6">
				<li>
					<strong>Hide a number plate, address or name.</strong> It can find faces, but not other
					private details. Our guide to
					<a href="/guides/blur-faces-license-plate-ai-assistant">
						blurring faces and license plates
					</a> shows a way that works.
				</li>
				<li>
					<strong>Change a person.</strong> Requests to alter someone's face or body, or swap their clothes,
					are refused. Changing the color of a garment is fine.
				</li>
				<li><strong>Add your logo, or remove a watermark.</strong></li>
				<li>
					<strong>Bring back lost detail.</strong> Upscaling gives cleaner edges than an ordinary resize,
					but it can't recover what the camera never captured. Check small text closely.
				</li>
				<li>
					<strong>Edit what a PDF or video says.</strong> There is no text recognition, password protection
					or subtitles.
				</li>
			</ul>
			<p class="mb-4">
				If a request makes no difference to the file, Mochify stops before charging you and asks
				whether to compress it anyway.
			</p>
		</section>

		<GlassFAQs items={faqItems} />

		<RelatedGuidesGrid guides={related} />

		<GuideCTA
			heading="Say what you need"
			href="/flow"
			label="Open Magic Flow"
			secondaryHref="/pricing"
			secondaryLabel="See plans"
		>
			Add a photo, a PDF or a video and type it the way you'd say it. Three images a month are free
			without signing up.
		</GuideCTA>
	</div>
</article>
