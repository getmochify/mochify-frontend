<script lang="ts">
    import Navigation from '$lib/components/Navigation.svelte';
    import Footer from '$lib/components/Footer.svelte';
    import ComparisonTool from '$lib/components/ComparisonTool.svelte';
</script>

<svelte:head>
    <title>Image Quality Comparison Tool | Mochify</title>
    <meta name="description" content="Compare your original image against Mochify's compressed output with a Squoosh-style slider. Supports WebP, AVIF, JXL and JPG.">
    <meta property="og:description" content="Try the sample or your own photo, then drag to compare. Choose WebP, AVIF, JXL or JPG and see how much space Mochify saves and what it does to the picture.">
    
    <script type="application/ld+json">
        [{
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Mochify Image Comparison Tool",
            "applicationCategory": "MultimediaApplication",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Upload an image and compare the original side-by-side with a compressed version using a drag slider. Supports WebP, AVIF, JPEG XL, and JPG output with optional smart compression, which softens the background and leaves the subject untouched.",
            "url": "https://mochify.app/comparison",
            "featureList": ["WebP compression", "AVIF compression", "JPEG XL compression", "JPG compression", "Side-by-side drag slider comparison", "Smart compression mode", "File size savings display"]
        },
        {
            "@context": "https://schema.org",
            "@type": "HowTo",
            "name": "How to compare image quality before and after compression",
            "description": "Use Mochify's comparison tool to visually compare an original image against its compressed version and see exactly how much file size is saved.",
            "step": [
                {
                    "@type": "HowToStep",
                    "position": 1,
                    "name": "Upload your image",
                    "text": "Drag and drop your image onto the tool or click to browse. Supports JPG, PNG, WebP and AVIF, plus HEIC in browsers that can display it, such as Safari."
                },
                {
                    "@type": "HowToStep",
                    "position": 2,
                    "name": "Choose an output format",
                    "text": "Select your target format: WebP (modern and widely supported), AVIF (best compression ratio), JPEG XL (next-generation), or JPG (universal compatibility)."
                },
                {
                    "@type": "HowToStep",
                    "position": 3,
                    "name": "Compress the image",
                    "text": "Click 'Compare' to send the image to Mochify's compression engine. Optionally enable Smart Compress to soften the background and keep the subject untouched, then drag the slider to see the difference."
                },
                {
                    "@type": "HowToStep",
                    "position": 4,
                    "name": "Drag the slider to compare",
                    "text": "Drag the handle left and right to reveal the original and compressed versions side by side. The stats panel shows original size, compressed size, and percentage saved."
                },
                {
                    "@type": "HowToStep",
                    "position": 5,
                    "name": "Download the compressed image",
                    "text": "Click 'Download' to save the compressed file, or pick another format to compare that one too."
                }
            ]
        }]
    </script>
</svelte:head>

<div class="theme-root min-h-screen bg-mochi-bg flex flex-col relative">

    <!-- Ambient background orbs -->
    <div class="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div class="animate-float absolute -top-40 -right-40 w-[480px] h-[480px] rounded-full bg-pink-200/20 blur-[80px]"></div>
        <div class="animate-float-slow absolute -bottom-56 -left-40 w-[560px] h-[560px] rounded-full bg-rose-100/15 blur-[100px]"></div>
        <div class="animate-float absolute top-1/2 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] rounded-full bg-pink-50/20 blur-[70px]"></div>
    </div>

    <Navigation themeToggle />

    <main class="relative z-10 flex-grow w-full max-w-5xl mx-auto px-4 py-12 sm:px-6 lg:px-8">

        <!-- ── Header ─────────────────────────────────────────────── -->
        <header class="text-center mb-12">
            <div class="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FFE5F0] shadow-sm text-mochi-pink-ink text-sm font-bold border border-pink-100 mb-5">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M8 9l-4 3 4 3M16 9l4 3-4 3"/>
                </svg>
                Quality Comparison
            </div>

            <h1 class="text-5xl md:text-6xl font-black text-cocoa-ink leading-tight mb-4">
                See the
                <span class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent">difference</span>
                for yourself
            </h1>
            <p class="text-cocoa-deep text-base md:text-lg max-w-2xl mx-auto leading-relaxed text-balance">
                Start with our sample, then try your own photo. Pick a format and drag the slider to compare the original with the compressed version.
            </p>
        </header>

        <!-- ── Glass card wrapping the whole tool ───────────────── -->
        <div class="bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl border border-mochi-strawberry overflow-hidden">
            <div class="p-5 sm:p-8 lg:p-12">

                <ComparisonTool />
            </div>
        </div>

    </main>

    <div class="mt-16 md:mt-24">
        <Footer />
    </div>
</div>
