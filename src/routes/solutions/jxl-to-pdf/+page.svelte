<script lang="ts">
    import ImagesToPdf from '$lib/components/ImagesToPdf.svelte';
    import FaqAccordion from '$lib/components/FaqAccordion.svelte';
    import { faqSchema, type FaqItem } from '$lib/faq';

    const metaDescription =
        'Combine JXL images into one PDF online, a page per image in upload order. Each image is stored as a standard JPEG so it opens anywhere. Free, no signup.';

    const faqs: FaqItem[] = [
        {
            q: 'Is this JXL to PDF converter free?',
            a: [
                'Yes. Without an account or on a free account, you can build a PDF from up to 3 images. A paid plan, or a $2.99 Day Pass with no signup, takes up to 20 images per PDF; the ',
                { href: '/pricing', label: 'pricing page' },
                ' has the plans.'
            ]
        },
        {
            q: 'Do I need an account?',
            a: 'No. The page works without signing up, within the same free limits as any other Mochify conversion, and a PDF can hold up to 3 images. A free account gives you more conversions each month, not more pages per PDF; a paid plan or a Day Pass takes up to 20 images per PDF.'
        },
        {
            q: 'Does converting to PDF reduce the quality of my JXL images?',
            a: 'Slightly, by design. PDF readers cannot show JPEG XL data, so each image is re-encoded as a high-quality standard JPEG and placed on its own page. The pages look the same on screen and print cleanly, but they are not the original JXL pixels, and transparency or extra bit depth is not carried across. Keep the JXL files if you need them preserved.'
        },
        {
            q: 'Are the JXL files embedded as JXL inside the PDF?',
            a: 'No. Each image is stored as a standard JPEG so the PDF opens in every reader today. JPEG XL inside PDF is not something readers support yet, which is exactly why this page exists.'
        },
        {
            q: 'Can I mix JXL with other formats?',
            a: 'Yes. Add .jxl, PNG, JPG, WebP, AVIF and HEIC files together; each becomes one page, in the order you add them.'
        },
        {
            q: 'How many images can I combine?',
            a: 'Up to 20 per PDF on any paid plan, Growth included, and on a Day Pass. The free plan takes 3, with or without a free account. Each image becomes one page, in the order you add them.'
        },
        {
            q: 'How do I open a JXL file without converting it?',
            a: [
                'Browsers now read JXL (Chrome 155, Firefox 158, Safari), but mail clients, document tools and many image viewers still do not, which is what this page is for. ',
                { href: '/guides/what-is-a-jxl-file', label: 'What is a JXL file?' },
                ' lists what opens one today, and the ',
                { href: '/jpg-to-jpegxl', label: 'JPG to JXL converter' },
                ' goes the other way if you want to make JXL files.'
            ]
        },
        {
            q: 'What happens to my files?',
            a: 'They travel over HTTPS to api.mochify.app, the PDF is built in memory, and everything is wiped as soon as your download is ready. Nothing is written to disk and no logs contain your image data.'
        }
    ];

    const softwareLd = {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'Mochify JXL to PDF Converter',
        url: 'https://mochify.app/solutions/jxl-to-pdf',
        applicationCategory: 'MultimediaApplication',
        applicationSubCategory: 'Image Converter',
        operatingSystem: 'Web',
        description: metaDescription,
        offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
            availability: 'https://schema.org/InStock'
        },
        featureList: [
            'Combine up to 20 JXL images into one PDF',
            'One page per image, in upload order',
            'Also accepts PNG, JPG, WebP, AVIF and HEIC',
            'Images stored as standard JPEG so the PDF opens anywhere',
            'Built in memory, never saved to disk',
            'No signup for the first PDF'
        ],
        softwareRequirements: 'Modern Web Browser'
    };

    const faqLd = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqSchema(faqs)
    };
</script>

<svelte:head>
    <title>JXL to PDF Converter - Free, Online, No Signup | Mochify</title>
    <meta name="description" content={metaDescription}>
    <meta property="og:description" content={metaDescription} />

    {@html `<script type="application/ld+json">${JSON.stringify(softwareLd)}<\/script>`}
    {@html `<script type="application/ld+json">${JSON.stringify(faqLd)}<\/script>`}
</svelte:head>

<div class="relative max-w-5xl mx-auto px-4 pt-7 pb-12 sm:px-6 lg:px-8 w-full flex-grow">

        <div class="text-center mb-12 space-y-6">
            <div class="flex flex-wrap justify-center gap-3">
                <span class="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl deep-chip-violet text-xs font-bold tracking-wide uppercase">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>
                    Images to PDF
                </span>
                <span class="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl deep-chip-amber text-xs font-bold tracking-wide uppercase">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    Opens anywhere
                </span>
                <span class="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl deep-chip-pink text-xs font-bold tracking-wide uppercase">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                    Never Saved to Disk
                </span>
            </div>

            <h1 class="text-4xl sm:text-5xl font-black text-cocoa-ink tracking-tight">
                Convert
                <span class="bg-gradient-to-r from-amber-400 to-orange-500 bg-clip-text text-transparent">
                    JXL
                </span>
                to
                <span class="bg-gradient-to-r from-[#C4B5FD] to-[#7C3AED] bg-clip-text text-transparent">
                    PDF
                </span>
            </h1>

            <p class="text-lg text-cocoa-deep font-medium max-w-2xl mx-auto leading-relaxed text-balance">
                Drop JPEG XL images here and get one PDF back, a page per image in the order you added them, up to 20 files at a time on a paid plan or Day Pass (3 on the free plan). Each image is stored in the PDF as a standard JPEG, so the document opens in any PDF reader, mail client or print shop, including the many that cannot open a .jxl file at all. The PDF is built in memory at api.mochify.app and wiped as soon as your download is ready.
            </p>
        </div>

        <div class="mb-16">
            <ImagesToPdf
                accept=".jxl,.jpg,.jpeg,.jfif,.pjpeg,.pjp,.png,.webp,.avif,.heic,.heif,.hif,image/jxl,image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
                formatLabel="JPEG XL"
                downloadName="mochified.pdf"
            />
        </div>

        <!-- How it works -->
        <section class="mt-20 max-w-4xl mx-auto">
            <h2 class="text-2xl font-bold text-cocoa-ink mb-6">How it works</h2>
            <div class="grid sm:grid-cols-3 gap-4">
                {#each [
                    { n: '1', t: 'Add your images', d: 'Drop in JXL files, or mix in PNG, JPG, WebP, AVIF and HEIC; each becomes one page, in the order you add them.' },
                    { n: '2', t: 'Let it run', d: 'There is almost nothing to set: this page does one job, images to a single PDF. Pages fit each image exactly by default; choose A4 or Letter if the PDF is headed for a printer.' },
                    { n: '3', t: 'Download the PDF', d: 'One file, ready to send.' },
                ] as step}
                    <div class="bg-white p-6 rounded-2xl border border-pink-50 shadow-sm">
                        <span class="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-amber-50 text-amber-600 font-black text-sm mb-4">{step.n}</span>
                        <h3 class="font-bold text-cocoa-ink text-sm mb-1.5">{step.t}</h3>
                        <p class="text-sm text-cocoa-deep leading-relaxed opacity-90">{step.d}</p>
                    </div>
                {/each}
            </div>
        </section>

        <section class="mt-20 max-w-4xl mx-auto">
            <div class="grid md:grid-cols-2 gap-12 items-start">

                <div class="space-y-8">
                    <div class="space-y-4">
                        <h2 class="text-2xl font-bold text-cocoa-ink">What is in the PDF</h2>
                        <p class="leading-relaxed text-cocoa-deep">
                            PDF readers cannot display JPEG XL data yet, so this page does not embed your .jxl files as they are. Each image is decoded and re-encoded as a baseline JPEG at high quality, then placed on its own page. That is a lossy step: the pages look the same on screen and print cleanly, but they are not the original JXL pixels, and features JPEG cannot hold, such as an alpha channel or more than 8 bits per channel, are not carried into the PDF. If you need the JXL files themselves preserved, send them alongside the PDF; the PDF is the version everyone can open. Our <a href="/guides/jpeg-in-2026-jpegli" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">jpegli guide</a> explains why a modern JPEG encode holds up so well, and <a href="/guides/what-is-a-jxl-file" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">What is a JXL file?</a> covers the format the pages started as.
                        </p>
                    </div>

                    <div class="space-y-4">
                        <h2 class="text-2xl font-bold text-cocoa-ink">When JXL to PDF is the right move</h2>
                        <p class="leading-relaxed text-cocoa-deep">
                            Outside a current browser (Chrome 155, Firefox 158, Safari) almost nothing opens a .jxl file: mail clients, print shops, document tools and most operating-system viewers will not. Wrapping a set of JXL images in a PDF gives them universal reach in one file that keeps its page order. Typical uses: sending JXL exports from a photo tool to a client, a portable single-file version of an image set, proofs for a printer, screenshots or UI captures bundled into one document, and anything a recipient cannot open as JXL. Prefer a JPEG per image instead of a document? Convert back with the CLI or API, described below.
                        </p>
                    </div>

                    <div class="space-y-4">
                        <h2 class="text-2xl font-bold text-cocoa-ink">Limits, bulk and automation</h2>
                        <p class="leading-relaxed text-cocoa-deep">
                            Your first PDF needs no account. Without an account or on a free account, a PDF can hold up to 3 images; every paid plan, Growth included, and the Day Pass take up to 20 images per PDF on this page. The same in-memory model applies to the CLI (<code class="px-1.5 py-px rounded bg-mochi-blush text-mochi-pink-ink text-sm">mochify</code>, sign in once with <code class="px-1.5 py-px rounded bg-mochi-blush text-mochi-pink-ink text-sm">mochify auth login</code>), the hosted and local MCP servers and the REST API, which also handle PDF work through <code class="px-1.5 py-px rounded bg-mochi-blush text-mochi-pink-ink text-sm">POST /v1/pdf</code>; full reference in the <a href="/docs" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">API documentation</a>. Every route converts at api.mochify.app in memory, keeps nothing on disk and writes no logs containing your data.
                        </p>
                        <p class="leading-relaxed text-cocoa-deep">
                            To build the same PDF from a script, send the images to the PDF endpoint with <code class="px-1.5 py-px rounded bg-mochi-blush text-mochi-pink-ink text-sm">op=create</code>; each image becomes one page, in the order you send them:
                        </p>
                        <pre class="overflow-x-auto rounded-2xl bg-[#2F2320] text-[#F6EDE8] text-sm p-5 leading-relaxed"><code>curl -X POST "https://api.mochify.app/v1/pdf?op=create&amp;page=a4" \
  -H "Authorization: Bearer $MOCHIFY_KEY" \
  -F "images=@photo1.jxl" \
  -F "images=@photo2.jxl" \
  -F "images=@photo3.jxl" \
  --output photos.pdf</code></pre>
                        <p class="leading-relaxed text-cocoa-deep">
                            Leave out <code class="px-1.5 py-px rounded bg-mochi-blush text-mochi-pink-ink text-sm">page=a4</code> to fit each page to its image, or use <code class="px-1.5 py-px rounded bg-mochi-blush text-mochi-pink-ink text-sm">page=letter</code>. Building a PDF from images works on every plan, including Free.
                        </p>
                    </div>
                </div>

                <div>
                    <h2 class="text-2xl font-bold text-cocoa-ink mb-4">Frequently asked questions</h2>
                    <FaqAccordion {faqs} />
                </div>
            </div>
        </section>

        <!-- Also available -->
        <section class="mt-16 max-w-4xl mx-auto">
            <p class="text-xs font-black text-cocoa-milk uppercase tracking-widest mb-4">Also available</p>
            <div class="grid sm:grid-cols-3 gap-4">
                <a href="/solutions/webp-to-pdf" class="flex items-center gap-4 bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl deep-tile">
                        <svg aria-hidden="true" class="h-[18px] w-[18px] text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>
                    </span>
                    <div>
                        <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">WebP to PDF →</p>
                        <p class="text-xs text-cocoa-milk">Combine WebP images into a single multi-page PDF</p>
                    </div>
                </a>
                <a href="/solutions/heif-to-pdf" class="flex items-center gap-4 bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl deep-tile">
                        <svg aria-hidden="true" class="h-[18px] w-[18px] text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 9l1.5 1.5 3-3.75" /></svg>
                    </span>
                    <div>
                        <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">HEIC to PDF →</p>
                        <p class="text-xs text-cocoa-milk">Bundle iPhone photos into one PDF</p>
                    </div>
                </a>
                <a href="/solutions/png-to-jxl" class="flex items-center gap-4 bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl deep-tile">
                        <svg aria-hidden="true" class="h-[18px] w-[18px] text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" /></svg>
                    </span>
                    <div>
                        <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">PNG to JXL →</p>
                        <p class="text-xs text-cocoa-milk">One high-quality JPEG XL encode per PNG</p>
                    </div>
                </a>
                <a href="/solutions/compress-pdf" class="flex items-center gap-4 bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl deep-tile">
                        <svg aria-hidden="true" class="h-[18px] w-[18px] text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>
                    </span>
                    <div>
                        <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">Compress PDF →</p>
                        <p class="text-xs text-cocoa-milk">Make a finished PDF small enough to email</p>
                    </div>
                </a>
            </div>
        </section>

    </div>
