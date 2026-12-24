<script lang="ts">
    import { faqParts, type FaqItem } from '$lib/faq';

    // The question is an <h3> inside the <summary> so the accordion contributes
    // to the page's heading outline instead of being a flat run of <span>s
    // (design-specs/mochify-guides-html-spec.md 4.5). Answers render inside the
    // <details>, so they are in the served HTML rather than injected on click.
    // `class` replaces the default stack entirely. `twoColumns` is two separate
    // stacks side by side, not a grid or CSS columns: grid rows left a hole beside
    // every open or two-line question, and CSS columns would move questions to the
    // other side when one opens. The first half goes left, so a phone, where the
    // stacks sit one above the other, keeps the written order.
    let {
        faqs,
        class: className = 'space-y-4',
        twoColumns = false
    }: { faqs: FaqItem[]; class?: string; twoColumns?: boolean } = $props();
    const half = $derived(Math.ceil(faqs.length / 2));
</script>

{#snippet list(items: FaqItem[])}
    {#each items as faq}
        <details class="group bg-white border border-pink-50 rounded-2xl shadow-sm hover:shadow-md open:shadow-md transition-all">
            <summary class="flex items-center justify-between p-6 cursor-pointer list-none select-none gap-4">
                <h3 class="m-0 text-base font-bold text-cocoa-ink">{faq.q}</h3>
                <span class="text-[#7E685E] transition-transform duration-300 group-open:rotate-180 shrink-0">
                    <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" /></svg>
                </span>
            </summary>
            <div class="px-6 pb-6 text-base text-cocoa-deep leading-relaxed">
                {#each faqParts(faq.a) as part}{#if typeof part === 'string'}{part}{:else}<a href={part.href} class="font-bold text-mochi-pink hover:text-mochi-pink-deep transition-colors">{part.label}</a>{/if}{/each}
            </div>
        </details>
    {/each}
{/snippet}

{#if twoColumns}
    <div class="grid items-start gap-4 md:grid-cols-2">
        <div class="min-w-0 space-y-4">{@render list(faqs.slice(0, half))}</div>
        <div class="min-w-0 space-y-4">{@render list(faqs.slice(half))}</div>
    </div>
{:else}
    <div class={className}>{@render list(faqs)}</div>
{/if}

<style>
    summary::-webkit-details-marker {
        display: none;
    }
</style>
