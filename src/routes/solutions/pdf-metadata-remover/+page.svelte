<script lang="ts">
	import PdfMetadataRemover from '$lib/components/PdfMetadataRemover.svelte';
	import FaqAccordion from '$lib/components/FaqAccordion.svelte';
	import { faqSchema, type FaqItem } from '$lib/faq';

	// Copy: content-ops handoff 2027-01-01-pdf-metadata-remover-copy-and-links.
	// Copy rules (scope of 2026-12-31, section 5, B1): never
	// "removes all metadata" and never "anonymous"; say what is removed and
	// show what is left. "In your browser" is true only because the tool never
	// calls the server: do not add a fallback.

	const metaDescription =
		'Remove metadata from a PDF free online: author name, dates, software and old saved versions. Runs in your browser, nothing is uploaded. No signup.';

	const removed = [
		{
			title: 'Document properties',
			text: 'Title, author, subject, keywords, the software used, dates, and any extra properties an office app added, such as a company name.'
		},
		{
			title: 'XMP metadata',
			text: 'A second copy of the same details, often with an edit history. It is removed from the document and from pictures and other items inside it.'
		},
		{
			title: 'Private app data',
			text: 'Data that apps such as Illustrator or Photoshop store for their own use. The page looks the same without it, but keep your original if you plan to edit the PDF in that app again.'
		},
		{
			title: 'Leftovers from earlier saves',
			text: 'Many apps save changes by adding to the end of a PDF, so an earlier author name can still be inside. The cleaned PDF is written from scratch with only what the current version uses.'
		},
		{
			title: 'Page thumbnails',
			text: 'Small stored previews of the pages, which can show a page as it was before an edit.'
		},
		{
			title: 'File ID',
			text: 'A code that can link two copies of the same document. It is replaced with a new random one.'
		}
	];

	const stays = [
		{
			title: 'Comments and markups',
			text: 'Including the names of the people who wrote them.'
		},
		{ title: 'Attached files', text: 'They can carry metadata of their own.' },
		{ title: 'Filled-in form fields', text: 'Whatever was typed or ticked.' },
		{ title: 'Scripts', text: 'Small programs some forms use.' },
		{
			title: 'Camera and editing data inside pictures',
			text: 'A photo placed in a PDF can keep its own details, such as a location.'
		},
		{
			title: 'Digital signatures',
			text: "The signer's name stays, but the signature stops being valid once the file changes."
		}
	];

	const faqs: FaqItem[] = [
		{
			q: 'Is my PDF uploaded?',
			a: 'No. The PDF is read and cleaned in your browser, on your device. No part of the file is sent anywhere, and neither is its name or anything written in it. We only count things like how many files were cleaned and how many were signed.'
		},
		{
			q: 'Is the PDF metadata remover free?',
			a: 'Yes. It is free with no signup and no monthly allowance. One batch holds up to 50 PDFs or 500 MB, with each PDF up to 100 MB, and you can run as many batches as you like.'
		},
		{
			q: 'How do I remove the author name from a PDF?',
			a: 'Drop the PDF on the box at the top of this page and choose Remove metadata. The author name is taken out of the document properties, out of the second copy many PDFs keep, and out of earlier saves still inside the file. A name typed on a page, in a comment or in a form field is part of the document, so it stays. The tool lists comments and filled-in fields so you can check them.'
		},
		{
			q: 'How can I see who made a PDF?',
			a: 'Drop it on the box above and open Document properties. The tool shows the author, company, title, dates and software it found, before anything is removed. If a property is not listed, the tool did not find one. The author is whatever name the software saved, so it can be wrong or out of date.'
		},
		{
			q: 'How do I anonymize a PDF?',
			a: 'Removing the metadata is the first step, not the whole job. After cleaning, read the list of what is still in the file: comments with names, attached files, filled-in fields, signatures and data inside pictures. Then read the pages themselves for names and other details, because no metadata tool can judge those. Last, check the file name.'
		},
		{
			q: 'Can I remove PDF metadata in Adobe Acrobat instead?',
			a: 'Yes, for the main fields. Open the PDF, choose Menu on Windows or File on a Mac, then Document Properties, clear the fields and save. Adobe also points to an Additional Metadata panel there. This page does it in one step for up to 50 files, and also removes private app data, page thumbnails and leftovers from earlier saves.'
		},
		{
			q: 'Does removing metadata change how the PDF looks?',
			a: 'No. The text, pictures, links, bookmarks and form fields are carried over as they are. Before you get the file, the tool reads it back and checks that it has the same number of pages and the same content.'
		},
		{
			q: 'What is still in the PDF afterwards?',
			a: 'Everything on the pages, plus any comments, attached files, filled-in form fields, scripts and data inside pictures. The tool lists what it finds with a count, before and after cleaning, so you can decide whether to remove it in a PDF editor.'
		},
		{
			q: 'Can a PDF still contain the old author name?',
			a: 'Yes. Many apps save changes by adding to the end of the file, so earlier versions stay inside. This tool writes a new file with only what the current version uses, which leaves those behind.'
		},
		{
			q: 'Can I clean a signed PDF?',
			a: 'You can, but any change breaks a digital signature. The tool warns you and leaves a signed PDF alone unless you tick the box to clean it. If the signature matters, clean the PDF before it is signed.'
		},
		{
			q: 'Can I clean a password-protected PDF?',
			a: 'Not while it is locked. That includes PDFs that open without a password but restrict printing or copying. If you are allowed to, save an unlocked copy in the app that made it, then clean that copy.'
		},
		{
			q: 'Is it safe to use on PDF/A files?',
			a: 'The PDF/A label is kept, and the tool tells you when it finds one. The other details are removed. If the file has to pass a formal PDF/A check, run that check again on the cleaned copy.'
		}
	];

	const softwareLd = {
		'@context': 'https://schema.org',
		'@type': 'SoftwareApplication',
		name: 'PDF Metadata Remover',
		description: metaDescription,
		url: 'https://mochify.app/solutions/pdf-metadata-remover',
		applicationCategory: 'UtilitiesApplication',
		operatingSystem: 'Web',
		offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
		provider: { '@type': 'Organization', name: 'Mochify', url: 'https://mochify.app' }
	};

	const faqLd = {
		'@context': 'https://schema.org',
		'@type': 'FAQPage',
		mainEntity: faqSchema(faqs)
	};

	const linkClass = 'font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors';
</script>

<svelte:head>
	<title>PDF Metadata Remover - Free Online, No Upload | Mochify</title>
	<meta name="description" content={metaDescription} />
	<meta property="og:description" content={metaDescription} />
	<meta name="twitter:description" content={metaDescription} />

	{@html `<script type="application/ld+json">${JSON.stringify(softwareLd)}<\/script>`}
	{@html `<script type="application/ld+json">${JSON.stringify(faqLd)}<\/script>`}
</svelte:head>

<div class="relative mx-auto w-full max-w-5xl flex-grow px-4 pt-7 pb-12 sm:px-6 lg:px-8">
	<div class="mb-12 space-y-6 text-center">
		<h1 class="text-4xl font-black tracking-tight text-cocoa-ink sm:text-5xl">
			PDF
			<span
				class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent"
			>
				Metadata Remover
			</span>
		</h1>
		<p class="mx-auto max-w-2xl text-lg leading-relaxed font-medium text-balance text-cocoa-deep">
			This PDF metadata remover shows what a PDF says about you, then takes it out: the author name,
			dates, software, private app data and leftovers from earlier saves. It happens in your
			browser, so your PDFs are never uploaded.
		</p>
	</div>

	<div class="mb-12">
		<PdfMetadataRemover />
	</div>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">How to remove metadata from a PDF</h2>
		<ol class="list-decimal space-y-2 pl-6 leading-relaxed text-cocoa-deep">
			<li>Drop one or more PDFs on the box above, or tap it to pick them.</li>
			<li>Check what was found in each file, then choose Remove metadata.</li>
			<li>
				Read what is still in the file, then download it, or all of them as one ZIP. Each name ends
				in "-clean", and your originals are not changed.
			</li>
		</ol>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">What metadata is removed from your PDF</h2>
		<dl class="space-y-3">
			{#each removed as s (s.title)}
				<div>
					<dt class="font-bold text-cocoa-ink">{s.title}</dt>
					<dd class="leading-relaxed text-cocoa-deep">{s.text}</dd>
				</div>
			{/each}
		</dl>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">What stays in the PDF, and is listed for you</h2>
		<p class="leading-relaxed text-cocoa-deep">
			These can also identify someone, but they are part of the document, so removing them is your
			decision. The tool counts each one it finds.
		</p>
		<dl class="space-y-3">
			{#each stays as s (s.title)}
				<div>
					<dt class="font-bold text-cocoa-ink">{s.title}</dt>
					<dd class="leading-relaxed text-cocoa-deep">{s.text}</dd>
				</div>
			{/each}
		</dl>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">
			Remove metadata from photos, or shrink the PDF
		</h2>
		<p class="leading-relaxed text-cocoa-deep">
			For photos, the <a href="/solutions/exif-remover" class={linkClass}>EXIF remover</a> does the
			same job on JPG, PNG, WebP, HEIC and AVIF files. If a PDF is too big to email,
			<a href="/solutions/compress-pdf" class={linkClass}>compress the PDF</a>. To get the pictures
			out of one, use
			<a href="/solutions/extract-images-from-pdf" class={linkClass}>extract images from PDF</a>.
		</p>
	</section>

	<section class="mx-auto mt-16 max-w-4xl">
		<h2 class="mb-4 text-2xl font-bold text-cocoa-ink">Frequently asked questions</h2>
		<FaqAccordion {faqs} />
	</section>
</div>
