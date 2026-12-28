<script lang="ts">
    import ExtractPdfImages from '$lib/components/ExtractPdfImages.svelte';
    import FaqAccordion from '$lib/components/FaqAccordion.svelte';
    import { faqSchema, type FaqItem } from '$lib/faq';

    const metaDescription =
        'Free PDF image extractor: get every picture from a PDF in one ZIP, at original quality or as JPG, PNG or WebP. Up to 10 pages, no signup.';

    const faqs: FaqItem[] = [
        {
            q: 'Is it free to extract images from a PDF?',
            a: [
                'Yes, for PDFs up to 10 pages and 20 MB. You get 3 a month without signing up, or 25 a month with a free account. A $2.99 Day Pass or any paid plan takes PDFs up to 200 pages and 100 MB; the ',
                { href: '/pricing', label: 'pricing page' },
                ' has the plans.'
            ]
        },
        {
            q: 'Do the images lose quality?',
            a: 'Not with the format set to Original and the width set to Full size. Photos stored as JPEG are copied out exactly as they are, with no re-encoding, and other images are saved as lossless PNG. Choosing JPG, WebP or AVIF, or a smaller width, makes a new, usually smaller file.'
        },
        {
            q: 'How do I extract PNG images from a PDF?',
            a: 'Choose PNG as the format, and every picture in the ZIP is a PNG. If you leave it on Original, JPEG photos stay as JPEGs and the other pictures come out as PNG. Turning a JPEG photo into a PNG makes a bigger file but does not add quality.'
        },
        {
            q: 'How many images can I get from one PDF?',
            a: 'There is no set number. A 10-page brochure with 60 photos gives you all 60, and the whole PDF counts as one image against your allowance. A PDF holding an exceptionally large amount of image data may need a smaller width.'
        },
        {
            q: 'Why are some images missing?',
            a: 'Usually for one of four reasons. Images under 64 pixels on either side are skipped, because they are mostly spacers and bullets. An image repeated on several pages comes out once. Charts and logos drawn as shapes are not images, so there is no picture file to extract. And a few storage types, such as JPEG 2000 and some black-and-white scans, are not supported yet.'
        },
        {
            q: 'Can I extract images from a scanned PDF?',
            a: 'Often, yes. Many scanners store each page as a JPEG, and you get those scans back untouched. Black-and-white scans stored with fax-style compression are not supported yet.'
        },
        {
            q: 'Is this the same as converting a PDF to JPG?',
            a: 'No. Converting a PDF to JPG takes a picture of each whole page, text included. Extracting gives you the separate pictures placed inside the document, at the size they were stored.'
        },
        {
            q: 'Does it work with password-protected PDFs?',
            a: 'Not if the PDF needs a password to open. Save a copy without the password first, then extract the images from that.'
        },
        {
            q: 'What happens to my PDF?',
            a: 'It is sent to api.mochify.app, read in memory, and discarded once your ZIP is returned. Nothing is written to disk, no logs contain your data, and your files are never used to train AI.'
        }
    ];

    const softwareLd = {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'PDF Image Extractor',
        description:
            'Extract the images inside a PDF into one ZIP, at original quality or converted to JPG, PNG, WebP or AVIF. Free up to 10 pages, no signup, processed in memory.',
        url: 'https://mochify.app/solutions/extract-images-from-pdf',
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
    <title>Extract Images from PDF Online - Free, No Signup | Mochify</title>
    <meta name="description" content={metaDescription}>
    <meta property="og:description" content={metaDescription} />
    <meta name="twitter:description" content={metaDescription} />

    {@html `<script type="application/ld+json">${JSON.stringify(softwareLd)}<\/script>`}
    {@html `<script type="application/ld+json">${JSON.stringify(faqLd)}<\/script>`}
</svelte:head>

<div class="relative max-w-5xl mx-auto px-4 pt-7 pb-12 sm:px-6 lg:px-8 w-full flex-grow">

        <div class="text-center mb-12 space-y-6">
            <div class="flex flex-wrap justify-center gap-3">
                <span class="inline-flex items-center px-4 py-2 rounded-2xl deep-chip-violet text-xs font-bold tracking-wide uppercase">PDF → ZIP</span>
                <span class="inline-flex items-center px-4 py-2 rounded-2xl deep-chip-green text-xs font-bold tracking-wide uppercase">Original quality</span>
                <span class="inline-flex items-center px-4 py-2 rounded-2xl deep-chip-pink text-xs font-bold tracking-wide uppercase">Never Saved to Disk</span>
            </div>

            <h1 class="text-4xl sm:text-5xl font-black text-cocoa-ink tracking-tight">
                Extract
                <span class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent">
                    Images
                </span>
                from
                <span class="bg-gradient-to-r from-[#C4B5FD] to-[#7C3AED] bg-clip-text text-transparent">
                    PDF
                </span>
            </h1>

            <p class="text-lg text-cocoa-deep font-medium max-w-2xl mx-auto leading-relaxed text-balance">
                Drop in a PDF and get every picture inside it back in one ZIP. Keep the photos at their original quality, or get them as JPG, PNG, WebP or AVIF at the size you need. Free up to 10 pages, with no signup.
            </p>
        </div>

        <div class="mb-16">
            <ExtractPdfImages />
        </div>

        <section class="mt-20 max-w-4xl mx-auto">
            <h2 class="text-2xl font-bold text-cocoa-ink mb-6">How to extract images from a PDF</h2>
            <div class="grid sm:grid-cols-3 gap-4">
                {#each [
                    { n: '1', t: 'Add your PDF', d: 'Drop in one PDF: a brochure, catalog, report, portfolio or scan.' },
                    { n: '2', t: 'Pick a format and width', d: 'Leave it on Original and Full size to get the pictures as they were stored, or choose a web format and a maximum width.' },
                    { n: '3', t: 'Download the ZIP', d: 'Every file is named with the page it came from, such as page-004-image-012.jpg.' },
                ] as step}
                    <div class="bg-white p-6 rounded-2xl border border-pink-50 shadow-sm">
                        <span class="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#F3F0FF] text-[#6D28D9] font-black text-sm mb-4">{step.n}</span>
                        <h3 class="font-bold text-cocoa-ink text-sm mb-1.5">{step.t}</h3>
                        <p class="text-sm text-cocoa-deep leading-relaxed opacity-90">{step.d}</p>
                    </div>
                {/each}
            </div>
        </section>

        <section class="mt-20 max-w-4xl mx-auto">
            <div class="grid md:grid-cols-2 gap-12 items-start">
                <div class="space-y-4">
                    <h2 class="text-2xl font-bold text-cocoa-ink">What you get</h2>
                    <ul class="space-y-3">
                <li class="flex gap-3 text-cocoa-deep leading-relaxed">
                    <span class="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#C4B5FD] shrink-0"></span>
                    <span><strong class="text-cocoa-ink">The stored picture, not a screenshot.</strong> A photo shown small on the page is often stored much larger. You get the full stored size.</span>
                </li>
                <li class="flex gap-3 text-cocoa-deep leading-relaxed">
                    <span class="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#C4B5FD] shrink-0"></span>
                    <span><strong class="text-cocoa-ink">Photos copied exactly.</strong> With Original and Full size, JPEG photos come out byte for byte. Other images are saved as lossless PNG.</span>
                </li>
                <li class="flex gap-3 text-cocoa-deep leading-relaxed">
                    <span class="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#C4B5FD] shrink-0"></span>
                    <span><strong class="text-cocoa-ink">Transparency kept.</strong> A cut-out placed in the PDF with a transparent background comes out transparent. Choosing JPG removes it, because JPG cannot store transparency.</span>
                </li>
                <li class="flex gap-3 text-cocoa-deep leading-relaxed">
                    <span class="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#C4B5FD] shrink-0"></span>
                    <span><strong class="text-cocoa-ink">No duplicates.</strong> A logo repeated on every page appears in the ZIP once.</span>
                </li>
                    </ul>
                </div>

                <div class="space-y-4">
                    <h2 class="text-2xl font-bold text-cocoa-ink">Which format to choose</h2>
                    <ul class="space-y-3">
                <li class="flex gap-3 text-cocoa-deep leading-relaxed">
                    <span class="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#C4B5FD] shrink-0"></span>
                    <span><strong class="text-cocoa-ink">Original</strong> if you want to edit, print or archive the pictures.</span>
                </li>
                <li class="flex gap-3 text-cocoa-deep leading-relaxed">
                    <span class="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#C4B5FD] shrink-0"></span>
                    <span><strong class="text-cocoa-ink">JPG</strong> if they need to open anywhere, such as in an email or an upload form.</span>
                </li>
                <li class="flex gap-3 text-cocoa-deep leading-relaxed">
                    <span class="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#C4B5FD] shrink-0"></span>
                    <span><strong class="text-cocoa-ink">PNG</strong> for logos, diagrams and anything with transparency.</span>
                </li>
                <li class="flex gap-3 text-cocoa-deep leading-relaxed">
                    <span class="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#C4B5FD] shrink-0"></span>
                    <span><strong class="text-cocoa-ink">WebP or AVIF</strong> if they are going on a website. Pair either with a 1200px or 2000px width for much lighter files.</span>
                </li>
                    </ul>
                </div>
            </div>
        </section>

        <section class="mt-20 max-w-3xl mx-auto space-y-4">
            <h2 class="text-2xl font-bold text-cocoa-ink">When there are no images to extract</h2>
            <p class="leading-relaxed text-cocoa-deep">
                Some PDFs look full of pictures but hold none. Charts, icons and logos are often drawn as shapes, and text is text, so there is no image file inside to pull out. For those, turn the whole page into an image instead: attach the PDF in <a href="/flow" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">Magic Flow</a> and ask for "each page as a PNG". That one needs a paid plan or a Day Pass.
            </p>
        </section>

        <section class="mt-20 max-w-4xl mx-auto space-y-4">
            <h2 class="text-2xl font-bold text-cocoa-ink">Longer PDFs, several files and automation</h2>
            <p class="leading-relaxed text-cocoa-deep">
                Free covers PDFs up to 10 pages and 20 MB. The Day Pass and every paid plan take up to 200 pages and 100 MB per PDF. Each PDF counts as one image against your allowance, however many pictures come out. To do several PDFs in one go, attach them in <a href="/flow" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">Magic Flow</a> and ask for the images.
            </p>
            <p class="leading-relaxed text-cocoa-deep">
                Developers can do the same with <code class="px-1.5 py-px rounded bg-mochi-blush text-mochi-pink-ink text-sm">POST /v1/pdf</code>, on every plan including Free. The full reference is in the <a href="/docs" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">API documentation</a>, and <a href="/guides/extract-images-from-pdf-agent-workflows" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">Extract images from PDF in AI agent workflows</a> covers using it from an AI assistant.
            </p>
            <pre class="overflow-x-auto rounded-2xl bg-[#2F2320] text-[#F6EDE8] text-sm p-5 leading-relaxed"><code>curl -X POST "https://api.mochify.app/v1/pdf?op=extract&type=webp&maxWidth=1200" \
  -H "Authorization: Bearer $MOCHIFY_KEY" \
  -H "Content-Type: application/pdf" \
  --data-binary @brochure.pdf \
  --output images.zip</code></pre>
        </section>

        <section class="mt-20 max-w-4xl mx-auto">
            <h2 class="text-2xl font-bold text-cocoa-ink mb-6">Frequently asked questions</h2>
            <FaqAccordion {faqs} twoColumns />
        </section>

        <section class="mt-16 max-w-4xl mx-auto">
            <p class="text-xs font-black text-cocoa-milk uppercase tracking-widest mb-4">Also available</p>
            <div class="grid sm:grid-cols-2 gap-4">
                <a href="/solutions/webp-to-pdf" class="bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">WebP to PDF →</p>
                    <p class="text-xs text-cocoa-milk">Go the other way: combine images into one PDF</p>
                </a>
                <a href="/solutions/compress-pdf" class="bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">Compress a PDF →</p>
                    <p class="text-xs text-cocoa-milk">Make the PDF itself smaller, with the text untouched</p>
                </a>
                <a href="/solutions/reduce-image-size-in-kb" class="bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">Reduce image size in KB →</p>
                    <p class="text-xs text-cocoa-milk">Get a picture under a file size limit</p>
                </a>
                <a href="/solutions/enlarge-product-photos" class="bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">Enlarge product photos →</p>
                    <p class="text-xs text-cocoa-milk">Make a small extracted picture up to twice the size</p>
                </a>
            </div>
        </section>

    </div>
