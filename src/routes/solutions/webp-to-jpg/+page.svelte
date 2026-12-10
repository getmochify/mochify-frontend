<script lang="ts">
    import FlowCta from '$lib/components/FlowCta.svelte';
    import ImageUpload from '$lib/components/ImageUpload.svelte';
    import FaqAccordion from '$lib/components/FaqAccordion.svelte';
    import { faqSchema, type FaqItem } from '$lib/faq';

    const metaDescription =
        'Convert WebP to JPG online: turn .webp images saved from the web into JPEGs that every app, form and printer accepts. Free, no signup, nothing to install.';

    const faqs: FaqItem[] = [
        {
            q: 'Is this WebP to JPG converter free?',
            a: 'Yes. Convert up to 3 files at a time with no signup, or 25 a month with a free account, at up to 20MB per file. For a bigger folder, a $2.99 Day Pass covers 100 uploads in 24 hours with no signup, and Seller, Pro and Growth plans convert 25 files per batch.'
        },
        {
            q: 'Why did my image save as WebP?',
            a: 'Most websites now serve images as WebP because the files are smaller and pages load faster. When you save an image from a browser, you get the file the site sent, so a picture that looked like a normal photo arrives as a .webp.'
        },
        {
            q: 'Why convert WebP to JPG?',
            a: 'Browsers and current versions of Windows and macOS open WebP, but plenty of other places do not: older editing apps, print and photo services, marketplaces, job and government forms, and many upload boxes that accept only JPG or PNG. A JPG works in all of them.'
        },
        {
            q: 'Will I lose quality converting WebP to JPG?',
            a: "Not visibly. JPG is a lossy format, so the conversion is a fresh encode, but this page encodes at quality 85 with Google's jpegli encoder, which keeps photos looking the same on screen. It cannot add back detail the WebP already discarded, so the JPG will look as good as the WebP, not better."
        },
        {
            q: 'What happens to transparency?',
            a: [
                'JPG has no transparency, so transparent areas come out white. For logos, stickers and cut-outs that need to stay see-through, use ',
                { href: '/solutions/webp-to-png', label: 'WebP to PNG' },
                ' instead.'
            ]
        },
        {
            q: 'Can I convert an animated WebP?',
            a: 'Only as a still: the first frame of an animated WebP becomes the JPG. JPG cannot hold animation.'
        },
        {
            q: 'What happens to my files?',
            a: 'They travel over HTTPS to api.mochify.app, are converted in memory and discarded as soon as your download is ready. Nothing is written to disk and no logs contain your image data. Metadata is stripped by default; switch Strip EXIF off after adding your files to keep it.'
        }
    ];

    const softwareLd = {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'Mochify WebP to JPG Converter',
        url: 'https://mochify.app/solutions/webp-to-jpg',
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
            'Convert WebP to JPG in the browser',
            'Encoded with Google jpegli at quality 85',
            'Up to 3 files with no signup',
            'Batch conversion of up to 25 files on paid plans and the Day Pass',
            'Processed in memory, never saved to disk',
            'Optional metadata stripping'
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
    <title>WebP to JPG Converter - Free, Batch, No Signup | Mochify</title>
    <meta name="description" content={metaDescription}>
    <meta property="og:description" content={metaDescription} />

    {@html `<script type="application/ld+json">${JSON.stringify(softwareLd)}<\/script>`}
    {@html `<script type="application/ld+json">${JSON.stringify(faqLd)}<\/script>`}
</svelte:head>

<div class="relative max-w-5xl mx-auto px-4 pt-7 pb-12 sm:px-6 lg:px-8 w-full flex-grow">

        <div class="text-center mb-12 space-y-6">
            <div class="flex flex-wrap justify-center gap-3">
                <span class="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl deep-chip-matcha text-xs font-bold tracking-wide uppercase">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    Opens Everywhere
                </span>
                <span class="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl deep-chip-pink text-xs font-bold tracking-wide uppercase">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                    Never Saved to Disk
                </span>
            </div>

            <h1 class="text-4xl sm:text-5xl font-black text-cocoa-ink tracking-tight">
                <span class="bg-gradient-to-r from-matcha-green to-[#43A047] bg-clip-text text-transparent">
                    WebP
                </span>
                to
                <span class="bg-gradient-to-r from-[#E0ACD5] to-[#BA68C8] bg-clip-text text-transparent">
                    JPG
                </span>
                Converter
            </h1>

            <p class="text-lg text-cocoa-deep font-medium max-w-2xl mx-auto leading-relaxed text-balance">
                Saved an image and got a .webp that nothing will accept? Drop it here and get a JPG back that works in every app, form and print service. No signup, nothing to install.
            </p>
        </div>

        <div class="mb-16">
            <!-- quality in queryParams (ImageUpload takes no quality prop). 85 rather
                 than core's Q65 default: a WebP has already been through one lossy
                 encode, and a second pass at 65 stacks fresh artifacts on top. -->
            <ImageUpload types=".WEBP" output="jpg" showTypes={false} compact queryParams="quality=85" showExifOption={true} showDayPass={true} />
        </div>

        <section class="mt-10 max-w-4xl mx-auto">
            <h2 class="text-2xl font-extrabold text-cocoa-ink mb-6">How to convert WebP to JPG</h2>
            <ol class="space-y-4">
                <li class="bg-white border border-pink-50 rounded-2xl px-6 py-5 shadow-sm flex gap-4 items-center">
                    <span class="shrink-0 w-8 h-8 rounded-xl deep-tile font-black text-sm flex items-center justify-center">1</span>
                    <p class="leading-relaxed text-cocoa-deep">
                        <strong class="text-cocoa-ink">Drop your .webp files</strong> in the box above, or click browse. Up to 3 files per batch with no signup or on a free account, and 25 per batch on a Day Pass or any paid plan. A whole folder to convert? A <a href="/pricing#day-pass" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">$2.99 Day Pass</a> covers 100 uploads in 24 hours with no signup.
                    </p>
                </li>
                <li class="bg-white border border-pink-50 rounded-2xl px-6 py-5 shadow-sm flex gap-4 items-center">
                    <span class="shrink-0 w-8 h-8 rounded-xl deep-tile font-black text-sm flex items-center justify-center">2</span>
                    <p class="leading-relaxed text-cocoa-deep">
                        <strong class="text-cocoa-ink">Decide what happens to the metadata.</strong> Once your files are in, a Strip EXIF switch appears. It is on by default, so any embedded data is removed unless you switch it off. Each file is then decoded and re-encoded as a JPG with Google's jpegli encoder.
                    </p>
                </li>
                <li class="bg-white border border-pink-50 rounded-2xl px-6 py-5 shadow-sm flex gap-4 items-center">
                    <span class="shrink-0 w-8 h-8 rounded-xl deep-tile font-black text-sm flex items-center justify-center">3</span>
                    <p class="leading-relaxed text-cocoa-deep">
                        <strong class="text-cocoa-ink">Download your JPGs.</strong> More than one file comes back as a single zip. They open in every editor, upload form, print kiosk and email client.
                    </p>
                </li>
            </ol>
        </section>

        <FlowCta heading="Need to resize as well?" prompt="convert to JPG and resize to 1080px" />

        <section class="mt-20 max-w-4xl mx-auto">
            <div class="grid md:grid-cols-2 gap-12 items-start">

                <div class="space-y-8">
                    <div class="space-y-4">
                        <h2 class="text-2xl font-bold text-cocoa-ink">Why is everything WebP now?</h2>
                        <p class="leading-relaxed text-cocoa-deep">
                            WebP makes images noticeably smaller than JPG at the same quality, so websites, shops and image search serve it to make pages load faster. That is good for the site and awkward for you: right-click and save, and the photo you wanted arrives as a .webp that an older editor, a print service or a form that asks for "JPG or PNG" will refuse. Our short explainer, <a href="/guides/what-is-a-webp-file">what a WebP file is and how to open one</a>, covers the format and which apps open it on Windows, Mac and phone before you decide whether to convert at all.
                        </p>
                        <p class="leading-relaxed text-cocoa-deep">
                            Converting gives you a standard JPEG. Mochify encodes it with <strong class="text-[#7E685E]">Google's jpegli</strong>, so it works with all existing tools, with fewer wasted bytes than a typical encoder at the same quality.
                        </p>
                        <p class="leading-relaxed text-cocoa-deep">
                            Doing this often? The <a href="/chrome-extension" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">Mochify Chrome extension</a> lets you right-click any image on a page and save it straight as a JPG, so you never end up with the .webp in the first place. Every other route, including the ones with nothing to install, is in our guide to <a href="/guides/save-webp-as-jpg-chrome" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">saving a WebP as JPG in Chrome</a>.
                        </p>
                    </div>

                    <div class="space-y-4">
                        <h2 class="text-2xl font-bold text-cocoa-ink">JPG or PNG?</h2>
                        <p class="leading-relaxed text-cocoa-deep">
                            JPG for photos: smaller files that open everywhere. PNG for logos, icons, screenshots and anything with a transparent background, since JPG fills transparency with white. For those, use <a href="/solutions/webp-to-png" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">WebP to PNG</a>. Need the images in one document? <a href="/solutions/webp-to-pdf" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">WebP to PDF</a> puts them on pages.
                        </p>
                    </div>
                </div>

                <div>
                    <h2 class="text-2xl font-bold text-cocoa-ink mb-4">Frequently asked questions</h2>
                    <FaqAccordion {faqs} />
                </div>
            </div>
        </section>

        <!-- Bulk / automation -->
        <section class="mt-20 max-w-4xl mx-auto space-y-4">
            <h2 class="text-2xl font-bold text-cocoa-ink">Bulk and automated WebP to JPG</h2>
            <p class="leading-relaxed text-cocoa-deep">
                Seller and Pro accounts convert up to 25 files per batch at up to 75MB each. The same conversion runs from the terminal with the Mochify CLI (<code class="px-1.5 py-px rounded bg-mochi-blush text-mochi-pink-ink text-sm">mochify *.webp -p "convert to jpg"</code>), from an AI agent through the hosted or local MCP server, and from the REST API:
            </p>
            <pre class="overflow-x-auto rounded-2xl bg-[#2F2320] text-[#F6EDE8] text-sm p-5 leading-relaxed"><code>curl -X POST "https://api.mochify.app/v1/squish?type=jpg&amp;quality=85" \
  -H "Authorization: Bearer $MOCHIFY_KEY" \
  --data-binary @image.webp \
  -o image.jpg</code></pre>
            <p class="leading-relaxed text-cocoa-deep">
                Full parameter reference in the <a href="/docs" class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">API documentation</a>.
            </p>
        </section>

        <!-- Also available -->
        <section class="mt-16 max-w-4xl mx-auto">
            <p class="text-xs font-black text-cocoa-milk uppercase tracking-widest mb-4">Also available</p>
            <div class="grid sm:grid-cols-3 gap-4">
                <a href="/solutions/webp-to-png" class="flex items-center gap-4 bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl deep-tile">
                        <svg aria-hidden="true" class="h-[18px] w-[18px] text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5z" /></svg>
                    </span>
                    <div>
                        <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">WebP to PNG →</p>
                        <p class="text-xs text-cocoa-milk">Keeps transparency</p>
                    </div>
                </a>
                <a href="/avif-to-jpg" class="flex items-center gap-4 bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl deep-tile">
                        <svg aria-hidden="true" class="h-[18px] w-[18px] text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" /></svg>
                    </span>
                    <div>
                        <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">AVIF to JPG →</p>
                        <p class="text-xs text-cocoa-milk">The other web format that will not open</p>
                    </div>
                </a>
                <a href="/solutions/webp-to-pdf" class="flex items-center gap-4 bg-white border border-pink-50 rounded-2xl px-5 py-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all no-underline group">
                    <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl deep-tile">
                        <svg aria-hidden="true" class="h-[18px] w-[18px] text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>
                    </span>
                    <div>
                        <p class="font-black text-cocoa-ink text-sm mb-0.5 group-hover:text-mochi-pink transition-colors">WebP to PDF →</p>
                        <p class="text-xs text-cocoa-milk">Put WebP images on pages</p>
                    </div>
                </a>
            </div>
        </section>

    </div>
