<script lang="ts">
    import { page } from '$app/state';
    import Navigation from '$lib/components/Navigation.svelte';
    import Footer from '$lib/components/Footer.svelte';
    import Breadcrumb from '$lib/components/Breadcrumb.svelte';
    import LocaleBanner from '$lib/components/LocaleBanner.svelte';

    const { children } = $props();

    const slugNames: Record<string, string> = {
        'remove-background-avif': 'AVIF Background Remover',
        'remove-background-webp': 'WebP Background Remover',
        'hif-to-avif': 'HIF to AVIF',
        'hif-to-jpg': 'HIF to JPG',
        'heif-to-jpg': 'HEIF to JPG',
        'heif-to-pdf': 'HEIC and HEIF to PDF',
        'jxl-to-pdf': 'JXL to PDF',
        'webp-to-pdf': 'WebP to PDF',
        'compress-pdf': 'Compress PDF',
        'extract-images-from-pdf': 'Extract Images from PDF',
        'jfif-to-pdf': 'JFIF to PDF',
        'png-to-jxl': 'PNG to JXL',
        'jpegli-compressor': 'jpegli JPEG Compressor',
        'jxl-to-jpg': 'JXL to JPG',
        'webp-to-jpg': 'WebP to JPG',
        'webp-to-png': 'WebP to PNG',
        'jfif-to-jpg': 'JFIF to JPG',
        'jfif-to-png': 'JFIF to PNG',
        'svg-to-avif': 'SVG to AVIF',
        'svg-to-webp': 'SVG to WebP',
        'svg-to-jxl': 'SVG to JXL',
        'svg-to-png': 'SVG to PNG',
        'svg-to-jpg': 'SVG to JPG',
        'mov-to-mp4': 'MOV to MP4',
        'mov-to-mp3': 'MOV to MP3',
        'mp4-to-webm': 'MP4 to WebM',
        'webm-to-mp4': 'WebM to MP4',
        'extract-audio-from-video': 'Extract Audio from Video',
        'ebay-image-converter': 'eBay Image Resizer and Converter',
        'compress-product-photos': 'Compress Product Photos',
        'enlarge-product-photos': 'Enlarge Product Photos',
        'remove-jpeg-artifacts': 'Remove JPEG Artifacts',
        'youtube-thumbnail-resizer': 'YouTube Thumbnail Resizer',
        'bulk-ai-square-cropper': 'Bulk Square Cropper',
        'sdr-to-hdr': 'SDR to HDR',
        'reduce-image-size-in-kb': 'Reduce Image Size in KB',
        'compress-image-to-20kb': 'Compress Image to 20KB',
        'compress-image-to-50kb': 'Compress Image to 50KB',
        'compress-image-to-100kb': 'Compress Image to 100KB',
        'compress-image-to-200kb': 'Compress Image to 200KB',
        'exif-viewer': 'EXIF Viewer',
        'exif-remover': 'EXIF Remover',
        'pdf-metadata-remover': 'PDF Metadata Remover',
    };

    function formatSlug(slug: string): string {
        return slugNames[slug] ?? slug
            .split('-')
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');
    }

    const segments = $derived(page.url.pathname.split('/').filter(Boolean));
    const isChildPage = $derived(segments.length > 1);
    const pageName = $derived(isChildPage ? formatSlug(segments[1]) : '');

    const breadcrumbItems = $derived(
        isChildPage
            ? [
                  { name: 'Home', href: '/' },
                  { name: 'Solutions', href: '/solutions' },
                  { name: pageName },
              ]
            : []
    );

    // The hub gets a two-item trail of its own; only the visible Breadcrumb
    // below is child-page-only.
    const breadcrumbLd = $derived(
        JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://mochify.app' },
                { '@type': 'ListItem', position: 2, name: 'Solutions', item: 'https://mochify.app/solutions' },
                ...(isChildPage
                    ? [{ '@type': 'ListItem', position: 3, name: pageName, item: `https://mochify.app${page.url.pathname}` }]
                    : []),
            ],
        })
    );
</script>

<svelte:head>
    {@html `<script type="application/ld+json">${breadcrumbLd}<\/script>`}
</svelte:head>

<!-- The dark-mode trial (see $lib/theme): every solutions page and the hub.
     hif-to-jpg went first, the rest followed the same day (2026-11-23). -->
<div class="theme-root flex-1 bg-mochi-bg min-h-screen flex flex-col">
    <Navigation themeToggle />
    <LocaleBanner
        offers={[
            { href: '/fr/flow', label: 'Voir cette page en français', lang: 'fr', when: 'fr' },
            { href: '/es/flow', label: 'Ver esta página en español', lang: 'es', when: 'es' },
            { href: '/ja/flow', label: 'このページを日本語で見る', lang: 'ja', when: 'ja' },
            { href: '/pt-br/flow', label: 'Ver esta página em português', lang: 'pt-BR', when: 'pt' }
        ]}
    />
    {#if isChildPage}
        <div class="max-w-5xl mx-auto w-full pt-6 md:px-4">
            <Breadcrumb items={breadcrumbItems} />
        </div>
    {/if}
    {@render children()}
    <div class="mt-16 md:mt-40">
        <Footer />
    </div>
</div>
