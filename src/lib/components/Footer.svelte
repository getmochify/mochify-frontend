<script lang="ts">
    import { posthog } from '$lib/analytics';
    import { page } from '$app/state';
    import { LOCALES, localeForPath, localisedPath } from '$lib/i18n/locales';

    // `minimal` drops the brand block and the link columns for surfaces like
    // /flow where the focus is the tool, not routing to content. The bottom
    // section stays, and there it also carries the company links, which live in
    // a column otherwise. `wide` matches Navigation's prop of the same name (the
    // homepage), so the footer lines up with the logo and the content edges.
    let { minimal = false, wide = false }: { minimal?: boolean; wide?: boolean } = $props();

    // "Ask AI about Mochify" row. Plain GET links that hand the visitor a
    // pre-filled, neutrally worded question about Mochify. Only engines that run
    // the question immediately when signed out, with no account, interstitial or
    // caution banner, are listed: Claude (`claude.ai/new?q=`) and Grok are
    // deliberately out because both gate or warn before the prompt runs.
    // The `title` carries the decoded question so the visitor can read it before
    // clicking. Re-test signed out before changing or adding an engine.
    const askAiLinks = [
        {
            id: 'chatgpt',
            label: 'ChatGPT',
            // `hints=search` makes ChatGPT run a live web search rather than
            // answer from memory.
            href: 'https://chatgpt.com/?q=What+is+Mochify+%28mochify.app%29+and+what+does+it+do%3F&hints=search',
            title: 'Opens ChatGPT with the question: What is Mochify (mochify.app) and what does it do?'
        },
        {
            id: 'perplexity',
            label: 'Perplexity',
            // Citation-first engine, so it gets the comparison question.
            href: 'https://www.perplexity.ai/search?q=Mochify+vs+TinyPNG+for+image+compression%3A+formats%2C+privacy+and+API',
            title: 'Opens Perplexity with the question: Mochify vs TinyPNG for image compression: formats, privacy and API'
        },
        {
            id: 'google-ai-mode',
            // Google AI Mode (`udm=50`), not Gemini: `gemini.google.com/app?q=`
            // does not prefill for a signed-out visitor.
            label: 'Google AI Mode',
            href: 'https://www.google.com/search?udm=50&q=How+does+Mochify+%28mochify.app%29+handle+image+privacy+and+data+retention%3F',
            title: 'Opens Google AI Mode with the question: How does Mochify (mochify.app) handle image privacy and data retention?'
        }
    ];

    const companyLinks = [
        { href: '/about', label: 'About' },
        { href: '/contact', label: 'Contact' },
        { href: '/sustainability', label: 'Sustainability' },
        // With the transparency links rather than the legal ones: it is the page
        // that lets someone check the zero-retention claim against the design.
        { href: '/architecture', label: 'Architecture' }
    ];

    const legalLinks = [
        { href: '/service-terms', label: 'Terms of Service' },
        { href: '/privacy', label: 'Privacy Policy' },
        { href: '/terms', label: 'Terms & Conditions' },
        { href: '/dpa', label: 'Data Processing Agreement' }
    ];

    // Four columns: two of tools, one for the product, one for the company. A
    // new link lengthens a column; keep each at eight or fewer.
    const locale = $derived(localeForPath(page.url.pathname));
    const linkColumns = $derived([
        {
            heading: 'Convert',
            links: [
                { href: '/heic-to-jpeg', label: 'HEIC to JPG' },
                { href: '/solutions/hif-to-jpg', label: 'HIF to JPG' },
                { href: '/avif-to-jpg', label: 'AVIF to JPG' },
                { href: '/solutions/webp-to-pdf', label: 'WebP to PDF' },
                { href: '/solutions/extract-images-from-pdf', label: 'Images from PDF' },
                { href: '/solutions/mov-to-mp4', label: 'MOV to MP4' },
                { href: '/solutions/mp4-to-webm', label: 'MP4 to WebM' },
                { href: '/solutions/webm-to-mp4', label: 'WebM to MP4' }
            ]
        },
        {
            heading: 'Compress and edit',
            links: [
                { href: '/solutions/reduce-image-size-in-kb', label: 'Reduce image size' },
                { href: '/solutions/compress-pdf', label: 'Compress PDF' },
                { href: '/solutions/compress-image-to-100kb', label: 'Compress to 100KB' },
                { href: '/solutions/compress-image-to-50kb', label: 'Compress to 50KB' },
                { href: '/solutions/enlarge-product-photos', label: 'Enlarge photos' },
                { href: '/solutions/exif-remover', label: 'EXIF remover' },
                { href: '/solutions/exif-viewer', label: 'EXIF viewer' },
                { href: '/solutions/pdf-metadata-remover', label: 'PDF metadata remover' },
                { href: '/solutions', label: 'All tools' }
            ]
        },
        {
            heading: 'Product',
            links: [
                { href: `${locale.prefix}/flow`, label: 'Magic Flow' },
                { href: `${locale.prefix}/pricing`, label: 'Pricing' },
                { href: '/docs', label: 'API docs' },
                { href: '/chrome-extension', label: 'Chrome extension' },
                { href: '/mcp', label: 'CLI and MCP server' }
            ]
        },
        {
            heading: 'Company',
            links: [
                ...companyLinks,
                { href: '/guides', label: 'Guides' },
                { href: '/comparison', label: 'Quality comparison' }
            ]
        }
    ]);
    const bottomLinks = $derived(minimal ? [...companyLinks, ...legalLinks] : legalLinks);
    const year = new Date().getFullYear();

    const socialLinks = [
        {
            label: 'GitHub',
            href: 'https://github.com/getmochify',
            path: 'M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z'
        },
        {
            label: 'LinkedIn',
            href: 'https://www.linkedin.com/company/mochify/',
            path: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z'
        },
        {
            label: 'YouTube',
            href: 'https://www.youtube.com/@GetMochify',
            path: 'M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z'
        },
        {
            label: 'TikTok',
            href: 'https://www.tiktok.com/@getmochify',
            path: 'M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.78 1.52V6.76a4.85 4.85 0 01-1.01-.07z'
        }
    ];

    // Distinct event so the row can be reported on its own. PostHog adds
    // $pathname, so we only need which assistant was picked.
    function trackAskAi(assistant: string) {
        posthog.capture('ask_ai_click', { assistant });
    }

    // The language switcher.
    //
    // Plain <a> tags in the HTML for every visitor, with no JS gate and no
    // nofollow. That is not a style preference: /fr/flow shipped with no
    // crawlable inbound link at all, because the "Voir cette page" banner renders
    // on the browser's language preference and Googlebot does not send one, so
    // its internal link equity was zero (handoff 2026-09-24, Change 1). These
    // links are the fix. A dropdown that builds its options in JS would quietly
    // undo it.
    //
    // Every language is offered on every page, with the current one marked and
    // not a link. It used to be one-way: English pages offered the three
    // translations, and a translated page offered only English, so a reader on
    // /fr/pricing could not reach /ja/pricing without going via English for no
    // reason a reader would recognise.
    //
    // No flags. A flag is a country, not a language: Español under a Spanish flag
    // excludes Mexico, which is the larger half of that audience and the reason
    // /es/* declares `es` with no region at all. Français has the same problem
    // with Canada and Belgium.
    const localeLinks = $derived(
        LOCALES.map((l) => ({
            ...l,
            href: localisedPath(l, page.url.pathname),
            isCurrent: l.code === locale.code
        }))
    );
</script>

{#snippet social()}
    <ul class="-ml-2 flex items-center">
        {#each socialLinks as link (link.label)}
            <li>
                <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Mochify on {link.label}"
                    class="flex h-9 w-9 items-center justify-center text-cocoa-milk transition-colors hover:text-mochi-pink-deep"
                >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d={link.path} />
                    </svg>
                </a>
            </li>
        {/each}
    </ul>
{/snippet}

<!-- Link padding is the tap target: a bare 12px or 14px line is 16-20px tall,
     under the 24px minimum. -->
<footer class="relative z-10 mx-auto w-full px-4 pb-10 text-left {wide ? 'max-w-6xl sm:px-6' : 'max-w-5xl'}">
    {#if !minimal}
        <div class="grid gap-8 border-t border-pink-100 pt-8 sm:gap-10 sm:pt-12 lg:grid-cols-[13rem_1fr] lg:gap-12">
            <!-- On a phone the social icons share the logo's row. -->
            <div class="flex flex-wrap items-center justify-between lg:block">
                <a href="/" class="inline-flex items-center gap-2">
                    <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-mochi-pink text-xl font-black text-white shadow-sm" aria-hidden="true">M</span>
                    <span class="text-xl font-black tracking-tight text-cocoa-ink">Mochify</span>
                </a>
                <p class="order-last mt-2 w-full text-sm lg:mt-3 leading-relaxed text-cocoa-milk">
                    Convert, compress and edit images. Processed in memory, never saved to disk.
                </p>
                <div class="lg:mt-3">{@render social()}</div>
            </div>

            <nav aria-label="Footer" class="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
                {#each linkColumns as column (column.heading)}
                    <div>
                        <p class="mb-1 text-sm font-extrabold sm:mb-2 text-cocoa-ink">{column.heading}</p>
                        <ul>
                            {#each column.links as link (link.href)}
                                <li>
                                    <a
                                        href={link.href}
                                        class="inline-block py-1 text-sm font-medium text-cocoa-deep transition-colors hover:text-mochi-pink-deep"
                                    >
                                        {link.label}
                                    </a>
                                </li>
                            {/each}
                        </ul>
                    </div>
                {/each}
            </nav>
        </div>
    {/if}

    <div class="space-y-3 border-t border-pink-100 pt-6 text-xs text-cocoa-milk {minimal ? '' : 'mt-8 sm:mt-10'}">
        <div class="flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
            <ul class="flex flex-wrap items-center gap-x-5">
                {#each bottomLinks as link (link.href)}
                    <li>
                        <a
                            href={link.href}
                            class="inline-block py-1.5 text-cocoa-deep transition-colors hover:text-mochi-pink-deep hover:underline"
                        >
                            {link.label}
                        </a>
                    </li>
                {/each}
            </ul>

            <!-- Its own group: navigation between versions of the site, not policy
                 documents. Gaps rather than separator elements, which strand at the
                 end of a line when the row wraps. -->
            <nav aria-label="Language" class="flex flex-wrap items-center gap-x-4">
                {#each localeLinks as link (link.code)}
                    {#if link.isCurrent}
                        <span aria-current="true" lang={link.code} class="py-1.5 font-bold text-cocoa-ink">
                            {link.label}
                        </span>
                    {:else}
                        <a
                            href={link.href}
                            hreflang={link.code}
                            lang={link.code}
                            class="inline-block py-1.5 text-cocoa-deep transition-colors hover:text-mochi-pink-deep hover:underline"
                        >
                            {link.label}
                        </a>
                    {/if}
                {/each}
            </nav>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
            <div class="space-y-1.5">
                <p>&copy; {year} Mochify. Suite RA01, 195-197 Wood Street, London, E17 3NU</p>
                <p>
                    Made with <span aria-hidden="true">💗</span> by
                    <a
                        href="https://github.com/tliesnham"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-block py-1 font-semibold text-mochi-pink-deep hover:underline">tliesnham</a
                    >
                </p>
                <nav class="flex flex-wrap items-center gap-x-3" aria-label="Ask an AI assistant about Mochify">
                    <span>Ask AI about Mochify:</span>
                    {#each askAiLinks as link (link.id)}
                        <a
                            href={link.href}
                            title={link.title}
                            target="_blank"
                            rel="nofollow noopener noreferrer"
                            aria-label={`Ask ${link.label} about Mochify`}
                            onclick={() => trackAskAi(link.id)}
                            class="inline-block py-1 text-cocoa-deep transition-colors hover:text-mochi-pink-deep hover:underline"
                        >
                            {link.label}
                        </a>
                    {/each}
                </nav>
                {#if minimal}{@render social()}{/if}
            </div>

            <!-- Badges are self-hosted in /img rather than hot-linked: each
                 directory's own CDN would otherwise cost a DNS + TLS handshake on
                 every page, and /img/* already carries the one-year immutable
                 Cache-Control from _headers. Both at their true aspect ratio,
                 height-matched. -->
            <div class="flex flex-wrap items-center gap-3">
                <a href="https://theresanaiforthat.com/ai/mochify/?ref=featured&v=10637185" target="_blank" rel="nofollow noopener">
                    <img width="152" height="32" loading="lazy" src="/img/badge-taaft.png" alt="Featured on There's An AI For That" />
                </a>
                <a href="https://alternativeto.net/software/mochify/about/?utm_source=badge&utm_medium=referral" target="_blank" rel="nofollow noopener">
                    <img width="94" height="32" loading="lazy" src="/img/badge-alternativeto.svg" alt="Mochify on AlternativeTo" />
                </a>
            </div>
        </div>
    </div>
</footer>
