<script lang="ts">
    import { imageTools, videoTools, solutionCategories, type SolutionTool } from '$lib/data/solutions';
    import FaqAccordion from '$lib/components/FaqAccordion.svelte';
    import ListFilter from '$lib/components/ListFilter.svelte';
    import LazyMochi from '$lib/components/mochi/LazyMochi.svelte';
    import { matchesQuery } from '$lib/listFilter';
    import { faqSchema, type FaqItem } from '$lib/faq';

    const metaDescription =
        'Free one-job image tools: HEIC, HIF and AVIF to JPG, JPEG XL, background removal, square crop, images to PDF, MP4 to WebM. 3 images a month with no signup.';

    // Cards grouped under a heading each, rather than 20 flat H2s. The order and
    // the group names match the "Which tool do I need?" section below, so a tool
    // named there sits in the group a reader would look for it in.
    const grouped = solutionCategories
        .map((category) => ({
            category,
            tools: [...imageTools, ...videoTools].filter((t) => t.category === category)
        }))
        .filter((g) => g.tools.length > 0);

    // The filter box: a group with nothing left is hidden, heading and all.
    // Matched on names and keywords, not the long descriptions, which mention
    // other tools' words in passing. FILLER is what people type around the word
    // that matters ("heic converter", "compress photo online").
    const FILLER = 'image images photo photos picture pictures file files converter convert online free tool';
    let query = $state('');
    const shown = $derived(
        grouped
            .map((g) => ({
                ...g,
                tools: g.tools.filter((t) => matchesQuery(query, t.name, t.short, t.keywords, t.slug, FILLER))
            }))
            .filter((g) => g.tools.length > 0)
    );
    const shownCount = $derived(shown.reduce((n, g) => n + g.tools.length, 0));

    // "Which tool do I need?": the job first, the tool second. Each entry is a
    // sentence with the links inline, because the answer is usually "this one,
    // unless X", not a bare list of product names.
    const chooser: { heading: string; items: { text: string; links: { href: string; label: string }[] }[] }[] = [
        {
            heading: 'Photos that will not open',
            items: [
                {
                    text: 'A photo from an iPhone or iPad (.HEIC): {0}. Want them in one document: {1}.',
                    links: [
                        { href: '/heic-to-jpeg', label: 'HEIC to JPG' },
                        { href: '/solutions/heif-to-pdf', label: 'HEIC and HEIF to PDF' }
                    ]
                },
                {
                    text: 'A photo from a Canon, Sony or Fujifilm camera (.HIF): {0}, or {1} to keep the 10-bit color.',
                    links: [
                        { href: '/solutions/hif-to-jpg', label: 'HIF to JPG' },
                        { href: '/solutions/hif-to-avif', label: 'HIF to AVIF' }
                    ]
                },
                {
                    text: 'A plain .heif, or a mix of .heif, .heic and .hif: {0}.',
                    links: [{ href: '/solutions/heif-to-jpg', label: 'HEIF to JPG' }]
                },
                {
                    text: 'An AVIF someone sent you: {0}.',
                    links: [{ href: '/avif-to-jpg', label: 'AVIF to JPG' }]
                },
                {
                    text: 'A JPEG XL (.jxl) file that will not open: {0}.',
                    links: [{ href: '/solutions/jxl-to-jpg', label: 'JXL to JPG' }]
                },
                {
                    text: 'A .webp you saved from a website: {0}, or {1} to keep a transparent background.',
                    links: [
                        { href: '/solutions/webp-to-jpg', label: 'WebP to JPG' },
                        { href: '/solutions/webp-to-png', label: 'WebP to PNG' }
                    ]
                },
                {
                    text: 'A .jfif that a form will not accept: {0}, or {1} when it has to be a PNG.',
                    links: [
                        { href: '/solutions/jfif-to-jpg', label: 'JFIF to JPG' },
                        { href: '/solutions/jfif-to-png', label: 'JFIF to PNG' }
                    ]
                }
            ]
        },
        {
            heading: 'Size limits and hidden data',
            items: [
                {
                    text: 'A form that only takes files under a set size: {0}, or go straight to {1} or {2}.',
                    links: [
                        { href: '/solutions/reduce-image-size-in-kb', label: 'Reduce Image Size in KB' },
                        { href: '/solutions/compress-image-to-50kb', label: '50KB' },
                        { href: '/solutions/compress-image-to-100kb', label: '100KB' }
                    ]
                },
                {
                    text: 'A JPEG that has to stay a JPEG, only smaller: {0}.',
                    links: [{ href: '/solutions/jpegli-compressor', label: 'jpegli JPEG Compressor' }]
                },
                {
                    text: 'Product photos that slow your store down: {0}.',
                    links: [{ href: '/solutions/compress-product-photos', label: 'Compress Product Photos' }]
                },
                {
                    text: 'A photo that is too small: {0}.',
                    links: [{ href: '/solutions/enlarge-product-photos', label: 'Enlarge Product Photos' }]
                },
                {
                    text: 'A photo or screenshot that looks blocky after being sent or re-saved: {0}.',
                    links: [{ href: '/solutions/remove-jpeg-artifacts', label: 'Remove JPEG Artifacts' }]
                },
                {
                    text: 'A picture that has to fit a YouTube thumbnail: {0}.',
                    links: [{ href: '/solutions/youtube-thumbnail-resizer', label: 'YouTube Thumbnail Resizer' }]
                },
                {
                    text: 'The location and camera details stored in a photo: {0} to look, {1} to clean a batch.',
                    links: [
                        { href: '/solutions/exif-viewer', label: 'EXIF Viewer' },
                        { href: '/solutions/exif-remover', label: 'EXIF Remover' }
                    ]
                }
            ]
        },
        {
            heading: 'HDR',
            items: [
                {
                    text: 'Give a photo Ultra HDR highlights on HDR screens: {0}.',
                    links: [{ href: '/solutions/sdr-to-hdr', label: 'SDR to HDR' }]
                }
            ]
        },
        {
            heading: 'Modern formats for the web',
            items: [
                {
                    text: 'JPEG XL: {0} (with a lossless option), {1} and {2}. Chrome 155 and Firefox 158 decode JPEG XL by default from October 2026; read {3} before you switch a site over.',
                    links: [
                        { href: '/solutions/png-to-jxl', label: 'PNG to JXL' },
                        { href: '/jpg-to-jpegxl', label: 'JPG to JXL' },
                        { href: '/avif-to-jpegxl', label: 'AVIF to JXL' },
                        {
                            href: '/guides/what-should-i-use-in-2026-webp-avif-or-jpeg-xl',
                            label: 'WebP, AVIF or JPEG XL?'
                        }
                    ]
                },
                {
                    text: 'Logos, icons and illustrations: {0}, {1}, {2}, {3} or {4}.',
                    links: [
                        { href: '/solutions/svg-to-webp', label: 'SVG to WebP' },
                        { href: '/solutions/svg-to-avif', label: 'SVG to AVIF' },
                        { href: '/solutions/svg-to-jxl', label: 'SVG to JPEG XL' },
                        { href: '/solutions/svg-to-png', label: 'SVG to PNG' },
                        { href: '/solutions/svg-to-jpg', label: 'SVG to JPG' }
                    ]
                }
            ]
        },
        {
            heading: 'Product and marketplace photos',
            items: [
                {
                    text: 'A square crop for every photo in a batch, centered on the subject: {0}.',
                    links: [{ href: '/solutions/bulk-ai-square-cropper', label: 'Bulk Square Cropper' }]
                },
                {
                    text: 'A cutout on a transparent background: {0} or {1}. Background removal is on every plan, including Free.',
                    links: [
                        { href: '/solutions/remove-background-webp', label: 'Background Remover (WebP)' },
                        { href: '/solutions/remove-background-avif', label: '(AVIF)' }
                    ]
                },
                {
                    text: 'eBay says "file not supported" or the file is too big: {0}.',
                    links: [{ href: '/solutions/ebay-image-converter', label: 'eBay Image Resizer and Converter' }]
                }
            ]
        },
        {
            heading: 'PDFs',
            items: [
                {
                    text: 'A PDF is too big to email or upload: {0} shrinks the pictures inside and leaves the text alone, free up to 10 pages.',
                    links: [{ href: '/solutions/compress-pdf', label: 'Compress PDF' }]
                },
                {
                    text: 'Get the pictures out of a PDF: {0} returns them in one ZIP, free up to 10 pages.',
                    links: [{ href: '/solutions/extract-images-from-pdf', label: 'Extract Images from PDF' }]
                },
                {
                    text: 'The author name, dates and old saves inside a PDF: {0} shows them and takes them out.',
                    links: [{ href: '/solutions/pdf-metadata-remover', label: 'PDF Metadata Remover' }]
                },
                {
                    text: 'Turn images into one PDF: {0}, {1}, {2} or {3}. The free plan builds a PDF from up to 3 images, and every paid plan and the Day Pass take up to 20.',
                    links: [
                        { href: '/solutions/webp-to-pdf', label: 'WebP to PDF' },
                        { href: '/solutions/jxl-to-pdf', label: 'JXL to PDF' },
                        { href: '/solutions/heif-to-pdf', label: 'HEIC and HEIF to PDF' },
                        { href: '/solutions/jfif-to-pdf', label: 'JFIF to PDF' }
                    ]
                }
            ]
        },
        {
            heading: 'Video',
            items: [
                {
                    text: '{0}, {1}, {2}, {3} and {4} run in your browser; the video never leaves your device.',
                    links: [
                        { href: '/solutions/mov-to-mp4', label: 'MOV to MP4' },
                        { href: '/solutions/mp4-to-webm', label: 'MP4 to WebM' },
                        { href: '/solutions/webm-to-mp4', label: 'WebM to MP4' },
                        { href: '/solutions/mov-to-mp3', label: 'MOV to MP3' },
                        {
                            href: '/solutions/extract-audio-from-video',
                            label: 'Extract Audio from Video'
                        }
                    ]
                }
            ]
        }
    ];

    /** Splits "a {0} b {1} c" into the literal runs between the placeholders. */
    const runs = (text: string) => text.split(/\{\d\}/);

    const faqs: FaqItem[] = [
        {
            q: 'Are these image converters free?',
            a: [
                'Yes, within the free allowance: 3 images a month with no signup and 25 a month with a free account, up to 20MB each and 3 files per batch. A Day Pass gives you 100 uploads in 24 hours for $2.99 with no signup, and the paid plans raise the monthly allowance, file size and batch size; the ',
                { href: '/pricing', label: 'pricing page' },
                ' has the details in your currency.'
            ]
        },
        {
            q: 'Do I need to install anything or sign up?',
            a: 'No. Every tool here runs in your browser on Windows, Mac, Linux, iPhone or Android, and your first 3 images a month need no account. The CLI and MCP server are optional, for people who want to convert from a terminal or an AI agent, and so is the Chrome extension, for images you find on web pages.'
        },
        {
            q: 'Are my files uploaded?',
            a: 'It depends on the tool. Most image and PDF tools send the file over HTTPS to our encoder, process it in memory and discard it when the job finishes, with nothing written to disk. EXIF Remover, EXIF Viewer, PDF Metadata Remover and all the video and audio tools run in your browser, so those files are never uploaded.'
        },
        {
            q: 'Can I convert a whole folder at once?',
            a: 'Up to 3 files per batch on the free plan, and 25 per batch on Seller, Pro and Growth, at up to 75MB each. For a folder of any size, the Mochify CLI converts a whole directory from one prompt.'
        },
        {
            q: 'What if the conversion I need is not listed here?',
            a: [
                'Use ',
                { href: '/flow', label: 'Magic Flow' },
                ': describe what you want, such as a format, a size, a crop or a background removal, and it does the job, several steps at once if you ask. Each tool page is one of those jobs made into a fixed button.'
            ]
        },
        {
            q: 'Which image format should I convert to?',
            a: [
                'JPG when the file has to open everywhere, WebP or AVIF when it is going on a website, and PNG or a lossless format when every pixel must survive. ',
                {
                    href: '/guides/what-should-i-use-in-2026-webp-avif-or-jpeg-xl',
                    label: 'WebP, AVIF or JPEG XL?'
                },
                ' compares them.'
            ]
        }
    ];

    // Every tool, in page order, from the same list as the cards.
    const itemListLd = {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'Mochify image, PDF and video tools',
        itemListElement: grouped
            .flatMap((g) => g.tools)
            .map((t, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                name: t.name,
                url: `https://mochify.app/${t.slug}`
            }))
    };

    const anchor = (category: string) => category.toLowerCase().replaceAll(' ', '-');
    // "HIF to JPG Converter" wraps to three lines on a half-width phone card.
    const cardName = (name: string) => name.replace(/( to .+) Converter$/, '$1');

    const faqLd = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqSchema(faqs)
    };
</script>

<svelte:head>
    <title>Free Image Converters: HEIC, HIF, AVIF, JXL, PDF | Mochify</title>
    <meta name="description" content={metaDescription}>
    <meta property="og:description" content={metaDescription} />
    {@html `<script type="application/ld+json">${JSON.stringify(itemListLd)}<\/script>`}
    {@html `<script type="application/ld+json">${JSON.stringify(faqLd)}<\/script>`}
</svelte:head>
<div class="relative max-w-5xl mx-auto px-4 pt-8 pb-16 sm:px-6 lg:px-8 w-full flex-grow">

        <!-- The lead-in has to earn its place without pushing the first row of
             cards off a phone screen, so it stays one paragraph and the hero
             spacing is tighter than the tool pages'. -->
        <div class="text-center mb-8 space-y-4">
            <h1 class="text-4xl sm:text-5xl md:text-6xl font-black text-cocoa-ink tracking-tight">
                Image Converters and <span class="text-mochi-pink">Tools</span>
            </h1>
            <p class="text-base sm:text-lg text-cocoa-deep font-medium max-w-3xl mx-auto leading-relaxed text-balance">
                Each tool does one job: drop your files in and download the result. Your first three images a month need no signup. Not listed? Describe it in <a href="/flow" class="font-black text-mochi-pink hover:text-mochi-pink-deep transition-colors">Magic Flow</a>.
            </p>
        </div>

        {#snippet toolCard(tool: SolutionTool)}
            <a
                href="/{tool.slug}"
                class="group flex flex-col gap-3 rounded-2xl border border-pink-100 bg-white p-4 shadow-sm transition-all hover:-translate-y-px hover:border-mochi-pink/40 hover:shadow-md sm:flex-row sm:items-center"
            >
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mochi-strawberry">
                    <svg class="h-5 w-5 text-mochi-pink" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2" aria-hidden="true">
                        {#each tool.iconPaths as d}
                            <path stroke-linecap="round" stroke-linejoin="round" {d} />
                        {/each}
                    </svg>
                </span>
                <div class="min-w-0">
                    <h3 class="text-base leading-snug font-bold text-cocoa-ink transition-colors group-hover:text-mochi-pink-deep">
                        {cardName(tool.name)}
                    </h3>
                    <span class="mt-0.5 block text-xs leading-snug text-cocoa-milk">{tool.short}</span>
                </div>
            </a>
        {/snippet}

        <div class="max-w-xl mx-auto mb-5">
            <ListFilter
                bind:value={query}
                results={shownCount}
                surface="solutions"
                label="Search tools"
                placeholder="Search tools, e.g. HEIC, compress, PDF"
            />
        </div>

        {#if !query.trim()}
            <nav aria-label="Tool groups" class="mb-10 flex flex-wrap justify-center gap-2">
                {#each grouped as group (group.category)}
                    <a
                        href="#{anchor(group.category)}"
                        class="rounded-full border border-pink-100 bg-white px-3.5 py-1.5 text-sm font-bold text-cocoa-deep shadow-sm transition-colors hover:border-mochi-pink/40 hover:text-mochi-pink-deep"
                    >
                        {group.category}
                    </a>
                {/each}
            </nav>
        {/if}

        {#if shownCount === 0}
            <div class="mb-16 text-center text-sm text-cocoa-milk">
                <LazyMochi pose="sheepish" size={56} class="mx-auto mb-3" />
                <p class="mb-2 font-bold text-cocoa-ink">No tool page for "{query.trim()}" yet.</p>
                <p class="m-0">
                    <a href="/flow" class="font-bold text-mochi-pink">Magic Flow</a> handles most conversions from a plain sentence, like "convert to JPG under 1MB".
                </p>
            </div>
        {/if}

        {#each shown as group (group.category)}
            <h2 id={anchor(group.category)} class="mb-4 scroll-mt-6 text-2xl font-extrabold text-cocoa-ink">{group.category}</h2>
            <div class="mb-10 grid grid-cols-2 gap-3 lg:grid-cols-3">
                {#each group.tools as tool (tool.slug)}
                    {@render toolCard(tool)}
                {/each}
            </div>
        {/each}

        <section class="mt-8">
            <h2 class="text-3xl font-extrabold text-cocoa-ink mb-8">Which tool do I need?</h2>
            <!-- Columns, not a grid: the boxes differ in height, and grid rows left
                 a hole beside every short one. The order in `chooser` balances the two. -->
            <div class="-mb-6 gap-6 md:columns-2">
                {#each chooser as block (block.heading)}
                    <div class="mb-6 break-inside-avoid bg-white p-7 rounded-2xl border border-pink-50 shadow-sm">
                        <h3 class="font-bold text-cocoa-ink mb-4">{block.heading}</h3>
                        <ul class="space-y-3">
                            {#each block.items as item}
                                <li class="flex gap-3 text-sm text-cocoa-deep leading-relaxed">
                                    <span class="mt-2 w-1.5 h-1.5 rounded-full bg-mochi-pink shrink-0"></span>
                                    <span
                                        >{#each runs(item.text) as run, i}{run}{#if item.links[i]}<a
                                                    href={item.links[i].href}
                                                    class="font-black text-mochi-pink hover:text-mochi-pink-deep transition-colors"
                                                    >{item.links[i].label}</a
                                                >{/if}{/each}</span
                                    >
                                </li>
                            {/each}
                        </ul>
                    </div>
                {/each}
            </div>
        </section>

        <!-- Side by side: at full width the lines would be too long to read, and
             capped they stopped short of the boxes above and below. -->
        <div class="mt-20 grid gap-x-6 gap-y-12 md:grid-cols-2">
            <section class="space-y-4">
                <h2 class="text-2xl font-extrabold text-cocoa-ink">Tool pages, Magic Flow or the API?</h2>
                <p class="leading-relaxed text-cocoa-deep">
                    A tool page is the quickest route when the job matches it: one fixed conversion, nothing to learn. For anything else, <a href="/flow" class="font-black text-mochi-pink hover:text-mochi-pink-deep transition-colors">Magic Flow</a> takes a plain-English instruction such as "Remove the background, transparent PNG" or "Square crop and optimize for eBay" and does the job in one pass. In Chrome, the <a href="/chrome-extension" class="font-black text-mochi-pink hover:text-mochi-pink-deep transition-colors">Mochify extension</a> adds a right-click "Convert to" menu for any image on a web page. For folders and automation, the Mochify CLI, the <a href="https://mochify.app/mcp" class="font-black text-mochi-pink hover:text-mochi-pink-deep transition-colors">hosted and local MCP servers</a> and the REST API run the same encoder; the <a href="/docs" class="font-black text-mochi-pink hover:text-mochi-pink-deep transition-colors">API documentation</a> has every parameter.
                </p>
            </section>

            <section class="space-y-4">
                <h2 class="text-2xl font-extrabold text-cocoa-ink">What happens to your files</h2>
                <p class="leading-relaxed text-cocoa-deep">
                    Most image and PDF tools send your file over HTTPS to api.mochify.app, where it is processed in memory and discarded as soon as the job finishes. EXIF Remover, EXIF Viewer and PDF Metadata Remover are different: they work in your browser and upload nothing. Nothing is written to disk, nothing containing your files is logged, and nothing is used to train AI. Metadata, including GPS location, is stripped by default. Video conversion runs in your browser, so the video never leaves your device. The <a href="/architecture" class="font-black text-mochi-pink hover:text-mochi-pink-deep transition-colors">architecture page</a> has the detail.
                </p>
            </section>
        </div>

        <section class="mt-20">
            <h2 class="text-2xl font-extrabold text-cocoa-ink mb-6">Frequently asked questions</h2>
            <FaqAccordion {faqs} twoColumns />
        </section>

        <div class="mt-16 text-center">
            <a href="/flow" class="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-mochi-blush text-mochi-pink font-black hover:bg-pink-50 transition-all active:scale-95 border border-pink-100 shadow-sm">
                Open Magic Flow
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="3"><path d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
            </a>
        </div>
    </div>
