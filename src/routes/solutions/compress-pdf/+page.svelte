<script lang="ts">
	import CompressPdf from '$lib/components/CompressPdf.svelte';
	import FaqAccordion from '$lib/components/FaqAccordion.svelte';
	import { faqSchema, type FaqItem } from '$lib/faq';

	const metaDescription =
		'Reduce PDF file size for email and uploads, free and online. Text stays sharp and searchable. Up to 10 pages, no signup, and your PDF is never stored.';

	const faqs: FaqItem[] = [
		{
			q: 'Is it free to compress a PDF?',
			a: [
				'Yes, for PDFs up to 10 pages and 20 MB. You get 3 a month without signing up, or 25 a month with a free account. A $2.99 Day Pass or any paid plan takes PDFs up to 200 pages and 100 MB; the ',
				{ href: '/pricing', label: 'pricing page' },
				' has the plans.'
			]
		},
		{
			q: 'What happens to my PDF? Is it stored?',
			a: [
				'It is sent to api.mochify.app over HTTPS, compressed in memory, and discarded once the smaller PDF is returned. It is never written to disk, never logged and never used to train AI. If your business needs a contract that covers this, a ',
				{ href: '/dpa', label: 'GDPR data processing agreement' },
				' is available.'
			]
		},
		{
			q: 'Can I compress a PDF to 1 MB or 2 MB?',
			a: 'Often. Choose Screen / Email, which makes the smallest file, and check the new size shown when it finishes. There is no setting for an exact size, because the result depends on how many pictures the PDF holds and how large they are. If it is still too big, removing pages you do not need is the next thing to try.'
		},
		{
			q: 'What if my PDF is too big to email?',
			a: [
				"Choose Screen / Email and check the new size. Gmail's limit is 25 MB and Outlook.com's is 20 MB, but Exchange business accounts default to 10 MB, so aim below that for a work address. The free plan takes PDFs up to 20 MB. If yours is larger, a Day Pass or a paid plan takes up to 100 MB. If it still will not fit, our guide covers ",
				{ href: '/guides/compress-pdf-on-mac', label: 'other ways to send a large PDF' },
				'.'
			]
		},
		{
			q: 'Will I still be able to select and search the text?',
			a: 'Yes. Only the pictures inside the PDF are recompressed. Text, fonts, drawings and links are left as they were, so text stays sharp at any zoom and can still be searched and copied. Tools that shrink a PDF by turning each page into a picture lose all of that.'
		},
		{
			q: 'Why did my PDF not get any smaller?',
			a: 'Because there was nothing worth shrinking. A PDF made only of text has no pictures to compress, and one that has been compressed before may already be close to its smallest. In that case you get your original back unchanged, never a larger file.'
		},
		{
			q: 'Does it work on scanned PDFs?',
			a: 'Usually. Color and grayscale scans are pictures of pages, so they shrink like any other picture; pick Print quality if the scan has small print. Black-and-white scans stored with fax-style compression are left alone, as they are already small.'
		},
		{
			q: 'Can I compress a password-protected or signed PDF?',
			a: 'Not a protected one: save a copy without the password first. A PDF with a certificate-based digital signature will open, but any change to the file, including compressing it, makes that signature show as invalid. Compress first, then sign.'
		},
		{
			q: 'Can I compress a PDF without losing quality?',
			a: 'The text, fonts and drawings lose nothing, because they are not touched. The pictures are saved again, so they lose a little detail. Print quality keeps the most, which suits photos people will zoom into. Balanced looks sharp on screen.'
		}
	];

	const softwareLd = {
		'@context': 'https://schema.org',
		'@type': 'SoftwareApplication',
		name: 'PDF Compressor',
		description:
			'Compress a PDF by shrinking the images inside it, with text, fonts and links left untouched. Free up to 10 pages, no signup, processed in memory and never stored.',
		url: 'https://mochify.app/solutions/compress-pdf',
		applicationCategory: 'MultimediaApplication',
		operatingSystem: 'Web',
		offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
		provider: { '@type': 'Organization', name: 'Mochify', url: 'https://mochify.app' }
	};

	const faqLd = {
		'@context': 'https://schema.org',
		'@type': 'FAQPage',
		mainEntity: faqSchema(faqs)
	};
</script>

<svelte:head>
	<title>Compress PDF - Free PDF Compressor, No Signup | Mochify</title>
	<meta name="description" content={metaDescription} />
	<meta property="og:description" content={metaDescription} />
	<meta name="twitter:description" content={metaDescription} />

	{@html `<script type="application/ld+json">${JSON.stringify(softwareLd)}<\/script>`}
	{@html `<script type="application/ld+json">${JSON.stringify(faqLd)}<\/script>`}
</svelte:head>

<div class="relative mx-auto w-full max-w-5xl flex-grow px-4 pt-7 pb-12 sm:px-6 lg:px-8">
	<div class="mb-12 space-y-6 text-center">
		<div class="flex flex-wrap justify-center gap-3">
			<span
				class="deep-chip-violet inline-flex items-center rounded-2xl px-4 py-2 text-xs font-bold tracking-wide uppercase"
			>
				Text Untouched
			</span>
			<span
				class="deep-chip-green inline-flex items-center rounded-2xl px-4 py-2 text-xs font-bold tracking-wide uppercase"
			>
				Never Saved to Disk
			</span>
			<span
				class="deep-chip-pink inline-flex items-center rounded-2xl px-4 py-2 text-xs font-bold tracking-wide uppercase"
			>
				No Signup
			</span>
		</div>

		<h1 class="text-4xl font-black tracking-tight text-cocoa-ink sm:text-5xl">
			PDF
			<span
				class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent"
			>
				Compressor
			</span>
		</h1>

		<p class="mx-auto max-w-2xl text-lg leading-relaxed font-medium text-balance text-cocoa-deep">
			Reduce your PDF's file size for email and upload forms. We shrink the pictures inside it and
			leave the text sharp, searchable and exactly where it was. Free up to 10 pages, and never
			stored.
		</p>
	</div>

	<div class="mb-16">
		<CompressPdf />
	</div>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-6 text-2xl font-bold text-cocoa-ink">How to reduce PDF file size</h2>
		<div class="grid gap-4 sm:grid-cols-3">
			{#each [{ n: '1', t: 'Add your PDF', d: 'Drop in one PDF: a report, portfolio, brochure, CV or scan.' }, { n: '2', t: 'Pick a setting', d: 'Balanced suits most files. Screen / Email makes the smallest, and Print quality keeps the most detail.' }, { n: '3', t: 'Download it', d: 'You see the size before and after. If it is still too big, try a smaller setting on the same file.' }] as step}
				<div class="rounded-2xl border border-pink-50 bg-white p-6 shadow-sm">
					<span
						class="mb-4 inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#F3F0FF] text-sm font-black text-[#6D28D9]"
					>
						{step.n}
					</span>
					<h3 class="mb-1.5 text-sm font-bold text-cocoa-ink">{step.t}</h3>
					<p class="text-sm leading-relaxed text-cocoa-deep opacity-90">{step.d}</p>
				</div>
			{/each}
		</div>
	</section>

	<section class="mx-auto mt-20 max-w-4xl">
		<div class="grid items-start gap-12 md:grid-cols-2">
			<div class="space-y-4">
				<h2 class="text-2xl font-bold text-cocoa-ink">What changes, and what doesn't</h2>
				<ul class="space-y-3">
					<li class="flex gap-3 leading-relaxed text-cocoa-deep">
						<span class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C4B5FD]"></span>
						<span>
							<strong class="text-cocoa-ink">Text stays text.</strong> Words, fonts, drawings, links and
							layout are not touched, so the PDF is still searchable and sharp at any zoom.
						</span>
					</li>
					<li class="flex gap-3 leading-relaxed text-cocoa-deep">
						<span class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C4B5FD]"></span>
						<span>
							<strong class="text-cocoa-ink">
								Each picture is judged by the size it is shown at.
							</strong> A huge photo placed in a small box is cut right down. A photo that fills the page
							keeps enough detail to look sharp there.
						</span>
					</li>
					<li class="flex gap-3 leading-relaxed text-cocoa-deep">
						<span class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C4B5FD]"></span>
						<span>
							<strong class="text-cocoa-ink">Better JPEG compression.</strong> Pictures are saved again
							with jpegli, Google's modern JPEG encoder. They are still ordinary JPEGs, so the PDF opens
							everywhere it did before.
						</span>
					</li>
					<li class="flex gap-3 leading-relaxed text-cocoa-deep">
						<span class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C4B5FD]"></span>
						<span>
							<strong class="text-cocoa-ink">Never a larger file.</strong> If we cannot make it smaller,
							you get your original back unchanged.
						</span>
					</li>
				</ul>
			</div>

			<div class="space-y-4">
				<h2 class="text-2xl font-bold text-cocoa-ink">Which setting to choose</h2>
				<ul class="space-y-3">
					<li class="flex gap-3 leading-relaxed text-cocoa-deep">
						<span class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C4B5FD]"></span>
						<span>
							<strong class="text-cocoa-ink">Screen / Email</strong> for attachments, job portals and
							upload forms with a size limit. Pictures are kept at 96 DPI.
						</span>
					</li>
					<li class="flex gap-3 leading-relaxed text-cocoa-deep">
						<span class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C4B5FD]"></span>
						<span>
							<strong class="text-cocoa-ink">Balanced</strong> for almost everything else. Pictures are
							kept at 150 DPI, which looks sharp on screen.
						</span>
					</li>
					<li class="flex gap-3 leading-relaxed text-cocoa-deep">
						<span class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C4B5FD]"></span>
						<span>
							<strong class="text-cocoa-ink">Print quality</strong> for anything going to a printer. Pictures
							are kept at 300 DPI.
						</span>
					</li>
				</ul>
				<p class="text-sm leading-relaxed text-cocoa-deep">
					In our own test, a 7.4 MB PDF holding one full-page photo came out at 498 KB on Balanced.
					PDFs with more text and fewer pictures shrink less.
				</p>
			</div>
		</div>
	</section>

	<section class="mx-auto mt-20 max-w-3xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">A private PDF compressor</h2>
		<p class="leading-relaxed text-cocoa-deep">
			The PDFs people need to shrink are often the ones they least want lying around: contracts, tax
			returns, bank statements, CVs. Many online tools save your file on a server and delete it
			later. Mochify never writes it to disk at all. Your PDF travels over an encrypted connection,
			is compressed in memory, and is gone once the result is sent back. No logs contain what is in
			it, and it is never used to train AI.
		</p>
		<p class="leading-relaxed text-cocoa-deep">
			To take the author name and other hidden details out of a PDF before you share it, use the
			<a
				href="/solutions/pdf-metadata-remover"
				class="font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
			>
				PDF metadata remover
			</a>. Handling documents for clients or customers? A
			<a href="/dpa" class="font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep">
				GDPR data processing agreement
			</a> is available.
		</p>
	</section>

	<section class="mx-auto mt-20 max-w-3xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">What we leave alone</h2>
		<p class="leading-relaxed text-cocoa-deep">
			Some pictures are safer untouched: CMYK images prepared for a printing press, black-and-white
			scans stored with fax-style compression, JPEG 2000 images, and the masks that cut out shapes.
			They pass through exactly as they were, and the result tells you how many pictures were left.
			If most of a PDF is made of these, it will not shrink much.
		</p>
	</section>

	<section class="mx-auto mt-20 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">Longer PDFs, several files and automation</h2>
		<p class="leading-relaxed text-cocoa-deep">
			Free covers PDFs up to 10 pages and 20 MB. The Day Pass and every paid plan take up to 200
			pages and 100 MB per PDF. Each PDF you compress counts as one image against your allowance,
			however many pictures are inside. To do several in one go, attach them in <a
				href="/flow?prompt=Compress%20this%20PDF"
				class="font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
			>
				Magic Flow
			</a>
			and type "compress this PDF". On a Mac,
			<a
				href="/guides/compress-pdf-on-mac"
				class="font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
			>
				our guide to compressing a PDF
			</a> also covers doing it in Preview.
		</p>
		<p class="leading-relaxed text-cocoa-deep">
			Developers can do the same with <code
				class="rounded bg-mochi-blush px-1.5 py-px text-sm text-mochi-pink-ink"
			>
				POST /v1/pdf
			</code>, on every plan including Free. The full reference is in the
			<a
				href="/docs"
				class="font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
			>
				API documentation
			</a>.
		</p>
		<pre
			class="overflow-x-auto rounded-2xl bg-[#2F2320] p-5 text-sm leading-relaxed text-[#F6EDE8]"><code
				>curl -X POST "https://api.mochify.app/v1/pdf?op=optimize&maxDpi=150&quality=75" \
  -H "Authorization: Bearer $MOCHIFY_KEY" \
  -H "Content-Type: application/pdf" \
  --data-binary @report.pdf \
  --output report-small.pdf</code
			></pre>
	</section>

	<section class="mx-auto mt-20 max-w-4xl">
		<h2 class="mb-6 text-2xl font-bold text-cocoa-ink">Frequently asked questions</h2>
		<FaqAccordion {faqs} twoColumns />
	</section>

	<section class="mx-auto mt-16 max-w-4xl">
		<p class="mb-4 text-xs font-black tracking-widest text-cocoa-milk uppercase">Also available</p>
		<div class="grid gap-4 sm:grid-cols-2">
			<a
				href="/solutions/extract-images-from-pdf"
				class="group rounded-2xl border border-pink-50 bg-white px-5 py-4 no-underline shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
			>
				<p
					class="mb-0.5 text-sm font-black text-cocoa-ink transition-colors group-hover:text-mochi-pink"
				>
					Extract images from a PDF →
				</p>
				<p class="text-xs text-cocoa-milk">Get every picture inside a PDF in one ZIP</p>
			</a>
			<a
				href="/solutions/heif-to-pdf"
				class="group rounded-2xl border border-pink-50 bg-white px-5 py-4 no-underline shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
			>
				<p
					class="mb-0.5 text-sm font-black text-cocoa-ink transition-colors group-hover:text-mochi-pink"
				>
					HEIC and HEIF to PDF →
				</p>
				<p class="text-xs text-cocoa-milk">Turn iPhone photos into one PDF</p>
			</a>
			<a
				href="/solutions/webp-to-pdf"
				class="group rounded-2xl border border-pink-50 bg-white px-5 py-4 no-underline shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
			>
				<p
					class="mb-0.5 text-sm font-black text-cocoa-ink transition-colors group-hover:text-mochi-pink"
				>
					WebP to PDF →
				</p>
				<p class="text-xs text-cocoa-milk">Combine images into one PDF</p>
			</a>
			<a
				href="/solutions/reduce-image-size-in-kb"
				class="group rounded-2xl border border-pink-50 bg-white px-5 py-4 no-underline shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
			>
				<p
					class="mb-0.5 text-sm font-black text-cocoa-ink transition-colors group-hover:text-mochi-pink"
				>
					Reduce image size in KB →
				</p>
				<p class="text-xs text-cocoa-milk">Get a picture under a file size limit</p>
			</a>
		</div>
	</section>
</div>
