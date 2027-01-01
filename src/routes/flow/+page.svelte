<script lang="ts">
    import PromptFormApp from '$lib/components/PromptFormApp.svelte';
    import Navigation from '$lib/components/Navigation.svelte';
    import Footer from '$lib/components/Footer.svelte';
    import LocaleBanner from '$lib/components/LocaleBanner.svelte';
    import Hreflang from '$lib/components/Hreflang.svelte';
    import { page } from '$app/state';

    // Solution pages link here with ?prompt= (FlowCta), so the visitor lands with
    // the example request already typed. Read once: the box is theirs after that.
    // Capped so a hand-made URL cannot stuff the compose bar.
    const linkedPrompt = (page.url.searchParams.get('prompt') ?? '').trim().slice(0, 300);

    // Bound so the example rows below can load themselves into the compose bar
    // instead of just sitting there looking like buttons that do nothing.
    let form: ReturnType<typeof PromptFormApp> | undefined = $state();

    // Icon paths are inline rather than an icon component: three uses, one file.
    const exampleCards = [
        {
            title: 'Images',
            kind: 'image',
            icon: 'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
            examples: [
                'Convert to WebP and AVIF at 1200px and 500px',
                'Remove the background, transparent PNG',
                'Put it on a marble counter in soft morning light',
                'Upscale to 1600px for eBay'
            ]
        },
        {
            title: 'PDFs',
            kind: 'pdf',
            icon: 'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z',
            examples: [
                'Split into individual pages',
                'Turn each page into a PNG',
                'Turn each page into a JPG, print quality',
                'Compress this PDF'
            ]
        },
        {
            title: 'Video and audio',
            kind: 'video',
            icon: 'M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z',
            examples: [
                'Convert to WebM for the web',
                'Extract the audio as MP3',
                'Compress this for sharing',
                'Convert audio to AAC'
            ]
        }
    ] as const;
</script>

<svelte:head>
    <title>Convert, Resize and Compress Images Online, Free | Mochify</title>
    <meta name="description" content="Drop images or PDFs and say what you need in plain English: convert, resize, crop, remove the background or compress. Free to try, no sign-up.">

    <!-- canonical, og:image and twitter:image are injected by the root layout. -->
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://mochify.app/flow" />
    <meta property="og:description" content="Say what you need in plain English and Mochify does it: convert, resize, upscale, remove or replace backgrounds, turn PDF pages into images. No format pickers, no sliders." />

    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:description" content="Say what you need in plain English and Mochify does it: convert, resize, upscale, remove or replace backgrounds, turn PDF pages into images. No format pickers, no sliders." />

</svelte:head>

<Hreflang base="/flow" />

<div class="theme-root min-h-screen flex flex-col relative">

    <Navigation themeToggle />

    <LocaleBanner
        offers={[
            { href: '/fr/flow', label: 'Voir cette page en français', lang: 'fr', when: 'fr' },
            { href: '/es/flow', label: 'Ver esta página en español', lang: 'es', when: 'es' },
            { href: '/ja/flow', label: 'このページを日本語で見る', lang: 'ja', when: 'ja' },
            { href: '/pt-br/flow', label: 'Ver esta página em português', lang: 'pt-BR', when: 'pt' }
        ]}
    />

    <main class="relative z-10 flex-grow w-full max-w-5xl mx-auto px-4 pt-6 pb-12 sm:px-6 md:pt-8 lg:px-8 flex flex-col items-center justify-center">

        <header class="text-center mb-8">
            <p class="text-xs font-bold tracking-[0.18em] uppercase text-mochi-pink/80 mb-4">Images · Video · PDFs</p>
            <h1 class="font-heading text-4xl md:text-6xl font-black text-cocoa-ink leading-tight tracking-tight text-balance max-w-3xl mx-auto mb-3">Drop your files<span class="text-mochi-pink">.</span> <span class="text-mochi-pink md:block">Tell us what you need<span class="text-cocoa-deep">.</span></span></h1>
            <p class="text-base md:text-lg text-cocoa-milk max-w-2xl mx-auto leading-relaxed text-balance">Just describe it: convert, resize, upscale, swap a background, split a PDF.</p>
        </header>

        <PromptFormApp bind:this={form} rememberPrompts pasteAnywhere initialPrompt={linkedPrompt} />

        <!-- Capability / trust strip -->
        <div class="mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 text-sm text-cocoa-deep">
            <span class="flex items-center gap-1.5">
                <svg class="w-4 h-4 text-mochi-pink" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"/></svg>
                <span class="font-bold">Private by default</span>
            </span>
            <span class="text-pink-200" aria-hidden="true">·</span>
            <span class="flex items-center gap-1.5">
                <svg class="w-4 h-4 text-mochi-pink" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z"/></svg>
                <span class="font-bold">3 free, 25 a month with a free account</span>
            </span>
            <span class="text-pink-200" aria-hidden="true">·</span>
            <span class="font-bold">AVIF · JPEG XL · WebP · PDF · WebM</span>
        </div>

        <!-- In the HTML for every visitor. The locale banner above renders only
             for a matching browser preference, which Googlebot does not send, so
             these are the crawlable links from the English tool to its
             translations (handoff 2026-09-24, Change 1). Below the box and out of
             quotation marks: above it they read as example prompts. -->
        <p class="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm">
            <a href="/fr/flow" hreflang="fr" lang="fr" class="font-semibold text-cocoa-milk hover:text-mochi-pink hover:underline">En français</a>
            <a href="/es/flow" hreflang="es" lang="es" class="font-semibold text-cocoa-milk hover:text-mochi-pink hover:underline">En español</a>
            <a href="/ja/flow" hreflang="ja" lang="ja" class="font-semibold text-cocoa-milk hover:text-mochi-pink hover:underline">日本語で見る</a>
            <a href="/pt-br/flow" hreflang="pt-BR" lang="pt-BR" class="font-semibold text-cocoa-milk hover:text-mochi-pink hover:underline">Em português</a>
        </p>


        <!-- Capability examples · the page is prompt-driven, so the only way a
             first-time visitor (or a crawler) learns the range is to show it.
             Sits below the form so the app itself stays above the fold.
             Each row is a real example you can click: it loads into the compose
             bar and scrolls back up. They used to carry the same pink-pill
             styling as the live suggestion chips above the fold while being
             inert, so one visual language meant two things on one page.
             The lists are auto-rows-fr grids rather than stacks: the cards are
             equal-height grid cells, so every row in every card resolves to the
             same height. Wrapping rows no longer leave dead space under the
             shorter cards, and the rows line up across all three. -->
        <section class="mt-16 w-full max-w-4xl">
            <h2 class="text-center font-heading font-extrabold text-2xl md:text-3xl leading-tight text-cocoa-ink mb-2">Compression is just one thing you can ask for</h2>
            <p class="text-center text-cocoa-milk mb-8 max-w-xl mx-auto">Type it the way you would say it. Mochify works out the formats, sizes and settings. Tap any example to load it.</p>
            <div class="grid sm:grid-cols-3 gap-5">
                {#each exampleCards as card (card.title)}
                    <div class="mochi-card flex h-full flex-col rounded-3xl bg-white p-6">
                        <div class="flex items-center gap-3 mb-4">
                            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl deep-tile">
                                <svg class="h-[18px] w-[18px] text-white" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d={card.icon} /></svg>
                            </span>
                            <h3 class="font-heading font-bold text-lg text-cocoa-ink">{card.title}</h3>
                        </div>
                        <ul class="grid flex-1 auto-rows-fr list-none gap-2 p-0">
                            {#each card.examples as example (example)}
                                <li class="flex">
                                    <button
                                        type="button"
                                        onclick={() => form?.useExample(example, card.kind)}
                                        aria-label="Use this example: {example}"
                                        class="mochi-row flex h-full w-full cursor-pointer items-center rounded-2xl px-4 py-2.5 text-left text-sm font-medium leading-snug text-balance text-cocoa-deep"
                                    >{example}</button>
                                </li>
                            {/each}
                        </ul>
                    </div>
                {/each}
            </div>
            <p class="mx-auto max-w-2xl text-balance text-center text-sm text-cocoa-deep/75 mt-6">
                Image and video tools work on the free plan; AI-generated images and AI edits need a free account. Compressing a PDF is free up to 10 pages; splitting, merging or converting one needs a Day Pass or a paid plan. <a href="/pricing" class="text-mochi-pink font-semibold hover:underline">Paid plans</a> raise the monthly allowance, file size and batch size.
            </p>
        </section>

    </main>

    <div class="mt-12">
        <Footer minimal />
    </div>

</div>

<style>
    /* The example rows were a flat #FFF0F3 fill with a flat 1px border: the only
       pink surfaces on the page with no inner light, which is what made them
       read as unfinished next to the compose bar. These borrow the
       `.liquid-bubble` treatment the app already uses for file thumbnails —
       highlight along the top edge, soft shade below, pink-tinted lift — and a
       16px radius, so the contents are no longer squarer than their 24px card. */
    .mochi-row {
        background: linear-gradient(160deg, #fff5f8 0%, #ffe7ee 100%);
        border: 1px solid rgba(240, 98, 146, 0.12);
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.9),
            inset 0 -2px 4px rgba(240, 98, 146, 0.07),
            0 1px 2px rgba(240, 98, 146, 0.06);
        transition:
            transform 0.2s cubic-bezier(0.16, 1, 0.3, 1),
            box-shadow 0.2s ease,
            background 0.2s ease;
    }

    .mochi-row:hover {
        background: linear-gradient(160deg, #ffffff 0%, #ffeef3 100%);
        transform: translateY(-2px);
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 1),
            0 8px 18px -6px rgba(240, 98, 146, 0.28);
    }

    /* Squish on press, matching .btn-mochi. */
    .mochi-row:active {
        transform: translateY(0) scale(0.99);
        box-shadow:
            inset 0 2px 5px rgba(240, 98, 146, 0.16),
            0 1px 2px rgba(240, 98, 146, 0.06);
    }

    .mochi-row:focus-visible {
        outline: 2px solid #f06292;
        outline-offset: 2px;
    }

    /* shadow-sm pulled too tight on a 24px radius and made the corners look
       clipped rather than lifted; this matches the compose bar's pink shadow. */
    .mochi-card {
        border: 1px solid rgba(240, 98, 146, 0.14);
        box-shadow:
            0 2px 4px -2px rgba(108, 63, 49, 0.05),
            0 14px 32px -14px rgba(240, 98, 146, 0.24);
    }

    @media (prefers-reduced-motion: reduce) {
        .mochi-row,
        .mochi-row:hover,
        .mochi-row:active {
            transform: none;
            transition: none;
        }
    }
</style>
