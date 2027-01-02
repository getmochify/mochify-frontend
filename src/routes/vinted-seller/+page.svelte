<script lang="ts">
    import Navigation from '$lib/components/Navigation.svelte';
    import Footer from '$lib/components/Footer.svelte';
    import { faqParts, faqSchema, type FaqItem } from '$lib/faq';

    // The visible accordion and the FAQPage schema are built from this one
    // array, so the two cannot drift. The page previously hand-wrote a
    // three-question schema against six visible questions, one of which was
    // never on the page at all (handoff 2026-09-23).
    const faqs = [
        {
            q: 'What is the best photo size for Vinted?',
            a: ["Vinted does not publish a recommended photo size, so there is no official answer. What its layout rewards is portrait: 3:4 at 1080×1440px fills the frame without letterboxing or unwanted cropping. Mochify automatically resizes and smart-crops your photos to 1080×1440px so your item fills the frame perfectly. If your photo is smaller than that, the ", { href: '/solutions/enlarge-product-photos', label: 'product photo enlarger' }, " can make it up to twice as big first."]
        },
        {
            q: 'What are Vinted\'s image requirements in 2026?',
            a: "Vinted's catalog rules require that photos show the actual item as it is: taken by you, no stock, advert or watermarked images, and no editing that changes how the item looks. Vinted has said background removal is allowed where the photo stays an accurate representation and the listing carries real photos. Its help pages also advise a clean, neutral background and natural light so buyers can judge the item clearly. Vinted publishes no file size, format or minimum resolution for listing photos, so treat any specific figure you read elsewhere as someone's observation rather than a rule."
        },
        {
            q: 'How do I take better photos for Vinted?',
            a: "Natural light, a plain background, and a portrait crop are the three biggest improvements most sellers can make. Lay flat on a white surface for small items, or hang clothing against a plain wall. Then let Mochify handle the 3:4 crop, background clean-up, and resizing so every photo looks consistent and professional."
        },
        {
            q: 'Does removing the background help sell on Vinted?',
            a: [
                "It can, as an additional photo. Vinted has said background removal is allowed as long as the photo remains an accurate representation of the item and the listing carries real photos, so put a real, unedited photo first and use the white cut-out behind it. A clean background removes distractions; never edit the item itself. ",
                { href: '/guides/vinted-background-removal-rules', label: "Our guide to Vinted's background rules" },
                ' has the details.'
            ]
        },
        {
            q: 'Can I optimize multiple Vinted photos at once?',
            a: "Yes. Free takes 3 photos at a time, and a Day Pass or any paid plan takes up to 25. You get a ZIP file ready to upload to your listing, useful when you're photographing a whole wardrobe clear-out in one session."
        },
        {
            q: 'Are my photos private?',
            a: "Completely. Photos are processed in memory and discarded the moment your download is ready. They are never stored, logged, or seen by anyone."
        }
    ] satisfies FaqItem[];

    const faqLd = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqSchema(faqs)
    });
</script>

<svelte:head>
    <title>Vinted Photo Optimization for Sellers | Mochify</title>
    <meta name="description" content="Better Vinted photos get more likes, messages and faster sales. Mochify resizes to a 3:4 portrait, removes backgrounds and makes your listings stand out.">
    <meta name="keywords" content="Vinted photo size, optimize images for Vinted, Vinted image requirements, best photos for Vinted, Vinted listing photos">
    <meta property="og:description" content="Mochify gets your Vinted photos to the perfect size with clean backgrounds, so buyers stop scrolling and start buying.">

    {@html `<script type="application/ld+json">${faqLd}<\/script>`}
</svelte:head>

<div class="theme-root flex-1 bg-mochi-bg min-h-screen flex flex-col">
    <Navigation themeToggle />

    <!-- Hero -->
    <section class="relative max-w-5xl mx-auto px-4 pt-16 pb-12 sm:px-6 lg:px-8 w-full text-center">
        <div class="flex flex-wrap justify-center gap-3 mb-8">
            <span class="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl deep-chip-pink text-xs font-bold tracking-wide uppercase">
                Vinted Photo Requirements
            </span>
            <span class="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl deep-chip-violet text-xs font-bold tracking-wide uppercase">
                3:4 Portrait Crop
            </span>
            <span class="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl deep-chip-matcha text-xs font-bold tracking-wide uppercase">
                Background Removal
            </span>
        </div>

        <h1 class="text-4xl sm:text-6xl font-black text-cocoa-ink tracking-tight leading-tight mb-6">
            Your closet deserves<br>
            <span class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent">
                photos that sell.
            </span>
        </h1>

        <p class="text-xl text-cocoa-deep font-medium max-w-2xl mx-auto leading-relaxed mb-10 text-balance">
            Vinted is a scroll. Buyers decide in a glance. Mochify turns your casual phone shots into clean, portrait-cropped listing photos at the size Vinted's layout actually rewards, so your items get clicked, not skipped.
        </p>

        <a href="/auth/register" class="inline-flex items-center gap-2 bg-mochi-pink hover:bg-mochi-pink-hot text-white font-bold px-8 py-4 rounded-2xl text-lg shadow-lg hover:shadow-xl transition-all duration-200">
            Try it free, no card needed
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"/>
            </svg>
        </a>
        <p class="text-sm text-[#7E685E] mt-3">25 free optimizations per month. No credit card.</p>
    </section>

    <!-- Benefits grid -->
    <section class="relative max-w-5xl mx-auto px-4 py-12 sm:px-6 lg:px-8 w-full">
        <h2 class="text-2xl sm:text-3xl font-extrabold text-cocoa-ink text-center mb-10">
            What makes a Vinted photo work.<br>
            <span class="text-mochi-pink">And what makes buyers scroll past.</span>
        </h2>

        <div class="grid sm:grid-cols-3 gap-6">
            {#each [
                {
                    icon: `<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15"/></svg>`,
                    color: 'bg-mochi-blush border-pink-100 text-mochi-pink',
                    title: 'Smart 3:4 Portrait Crop',
                    body: "Vinted publishes no photo spec, but its layout is built for portrait, and 3:4 at 1080×1440px is what fills it cleanly. Photos that don't match get letterboxed or awkwardly cut. Our AI detects where your item is and crops tight around it, centered, portrait, and ready to fill the frame the way Vinted's layout expects."
                },
                {
                    icon: `<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42"/></svg>`,
                    color: 'bg-[#F3E5F5] border-purple-100 text-purple-600',
                    title: 'Clean Backgrounds',
                    body: "A messy bedroom or patterned floor behind your item screams casual listing. Our AI isolates your clothing or item and places it on a clean white background, for free. Vinted allows it as long as the photo stays an accurate representation of the item, so keep a real photo first."
                },
                {
                    icon: `<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75"/></svg>`,
                    color: 'bg-[#F1F8E9] border-[#DCEDC8] text-matcha-ink',
                    title: 'Faster Offers, Better Prices',
                    body: "Buyers on Vinted make snap judgements. A listing that looks like a brand's own photo signals quality and care, and buyers pay more for items that look well-presented. Better photos mean fewer lowball offers and faster sales."
                }
            ] as benefit}
                <div class="bg-white rounded-2xl border border-pink-50 shadow-sm p-8 space-y-4">
                    <div class="w-12 h-12 rounded-2xl {benefit.color} border flex items-center justify-center">
                        {@html benefit.icon}
                    </div>
                    <h3 class="font-bold text-cocoa-ink text-lg">{benefit.title}</h3>
                    <p class="text-cocoa-deep text-sm leading-relaxed">{benefit.body}</p>
                </div>
            {/each}
        </div>
    </section>

    <!-- Conversion angle -->
    <section class="relative max-w-5xl mx-auto px-4 py-12 sm:px-6 lg:px-8 w-full">
        <div class="bg-gradient-to-br from-mochi-strawberry to-mochi-blush rounded-3xl border border-pink-100 p-10 text-center space-y-6">
            <h2 class="text-2xl sm:text-3xl font-extrabold text-cocoa-ink">
                The Vinted feed rewards good photos.
            </h2>
            <p class="text-cocoa-deep max-w-2xl mx-auto leading-relaxed">
                When a buyer searches for a hoodie or a pair of trainers, they see a grid of portrait thumbnails. The listings with clean, bright, correctly-proportioned photos get favorited first. The ones with dark, cropped-off, or cluttered shots get ignored, even if the item is identical. Your photo is your shop window.
            </p>
            <div class="grid sm:grid-cols-3 gap-6 pt-4">
                {#each [
                    { stat: '1080×1440', label: 'Recommended portrait size for sharp Vinted photos' },
                    { stat: '20 photos', label: 'Per listing, show every angle, perfectly optimized' },
                    { stat: 'Optimized', label: "Small enough for any upload, without visible quality loss" }
                ] as item}
                    <div class="bg-white rounded-2xl border border-pink-100 p-6 space-y-2">
                        <div class="text-3xl font-black text-mochi-pink">{item.stat}</div>
                        <div class="text-sm text-cocoa-deep leading-snug">{item.label}</div>
                    </div>
                {/each}
            </div>
        </div>
    </section>

    <!-- How it works -->
    <section class="relative max-w-5xl mx-auto px-4 py-12 sm:px-6 lg:px-8 w-full">
        <div class="bg-white rounded-2xl border border-pink-50 shadow-sm p-8">
            <h2 class="text-xl font-extrabold text-cocoa-ink mb-8 text-center">From phone photo to Vinted listing in seconds</h2>
            <div class="grid sm:grid-cols-3 gap-8 relative">
                {#each [
                    { n: 1, title: 'Upload', body: 'Drop in your photos straight from your camera roll, 3 at a time on Free and up to 25 at once on Seller and Pro. JPEG, HEIC from iPhone, PNG, all supported.' },
                    { n: 2, title: 'Optimize', body: 'We smart-crop to a 3:4 portrait, center your item, remove the background, and compress it hard while keeping quality sharp.' },
                    { n: 3, title: 'List', body: 'Download your optimized photos and upload to your Vinted listing. The whole batch takes seconds.' }
                ] as step}
                    <div class="text-center relative z-10">
                        <div class="w-10 h-10 mx-auto mb-4 rounded-full bg-mochi-strawberry border border-pink-100 text-mochi-pink flex items-center justify-center font-black text-sm">
                            {step.n}
                        </div>
                        <h3 class="font-bold text-cocoa-ink text-sm uppercase tracking-widest mb-2">{step.title}</h3>
                        <p class="text-cocoa-deep text-sm leading-relaxed opacity-90">{step.body}</p>
                    </div>
                {/each}
                <div class="hidden sm:block absolute top-5 left-[16.66%] right-[16.66%] h-px bg-pink-100 -z-0"></div>
            </div>
        </div>
    </section>

    <!-- FAQ -->
    <section class="relative max-w-5xl mx-auto px-4 py-12 sm:px-6 lg:px-8 w-full">
        <h2 class="text-2xl font-extrabold text-cocoa-ink mb-6 text-center">Vinted Photo Questions, Answered</h2>
        <div class="space-y-3 max-w-3xl mx-auto">
            {#each faqs as faq}
                <details class="group bg-white border border-pink-50 rounded-2xl shadow-sm hover:shadow-md transition-all">
                    <summary class="flex items-center justify-between p-6 cursor-pointer font-bold text-cocoa-ink list-none select-none">
                        <h3 class="m-0 text-base font-bold text-cocoa-ink">{faq.q}</h3>
                        <span class="text-[#7E685E] transition-transform duration-300 group-open:rotate-180 flex-shrink-0 ml-4">
                            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M19 9l-7 7-7-7"/></svg>
                        </span>
                    </summary>
                    <div class="px-6 pb-6 text-sm text-cocoa-deep leading-relaxed">{#each faqParts(faq.a) as part}{#if typeof part === 'string'}{part}{:else}<a href={part.href} class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">{part.label}</a>{/if}{/each}</div>
                </details>
            {/each}
        </div>
    </section>

    <!-- Final CTA -->
    <section class="relative max-w-5xl mx-auto px-4 py-16 sm:px-6 lg:px-8 w-full text-center">
        <div class="bg-gradient-to-br from-mochi-pink to-mochi-pink-hot rounded-3xl p-12 space-y-6 shadow-xl">
            <h2 class="text-3xl sm:text-4xl font-extrabold text-white leading-tight">
                Start selling more on Vinted.
            </h2>
            <p class="text-white/90 text-lg max-w-xl mx-auto leading-relaxed">
                Get 25 optimizations a month free with an account, or try 3 with no signup at all. No credit card, just better photos and faster sales.
            </p>
            <div class="flex flex-col sm:flex-row gap-4 justify-center">
                <a href="/auth/register" class="inline-flex items-center justify-center gap-2 bg-white text-mochi-pink font-black px-8 py-4 rounded-2xl text-lg shadow-lg hover:shadow-xl hover:scale-105 transition-all duration-200">
                    Start optimizing free
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"/>
                    </svg>
                </a>
                <a href="/" class="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white font-bold px-8 py-4 rounded-2xl text-lg border border-white/20 transition-all duration-200">
                    Try without signing up
                </a>
            </div>
            <p class="text-white/70 text-sm">25 free per month · No credit card · Cancel any time</p>
        </div>
    </section>

    <Footer />
</div>
