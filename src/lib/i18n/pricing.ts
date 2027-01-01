// The pricing page's copy, so /pricing and /fr/pricing can be one component
// instead of two pages that drift (see PricingPage.svelte, and CLAUDE.md on why
// PromptFormApp was un-forked).
//
// Feature bullets and two table labels carry <strong> mid-sentence, so they are
// authored HTML rendered with {@html} — the same footing as StepList's step
// bodies and FaqAccordion's answers: copy we write, never user input.
//
// Tier names (Free, Seller, Pro, Growth, Day Pass) and format names are product
// nouns and are NOT in here: they read the same in every locale.

export type PricingStrings = {
	eyebrow: string;
	h1Before: string;
	h1Accent: string;
	h1After: string;
	heroSub: string;
	/**
	 * Shown when /api/checkout could not open Polar and sent the buyer here.
	 * Optional: that redirect only ever goes to the English page.
	 */
	checkoutError?: string;
	surfaces: string;
	billingMonthly: string;
	billingYearly: string;
	/** Savings badge when every tier's annual discount agrees. */
	saveExact: (pct: number) => string;
	mostPopular: string;
	perMonth: string;
	perYear: string;
	perForever: string;
	oneTime: string;
	or: string;
	perYearInline: (price: string) => string;
	billedAnnually: (monthly: string) => string;
	everythingInSeller: string;
	everythingInPro: string;
	sellerFeatures: string[];
	proFeatures: string[];
	growthFeatures: string[];
	freeFeatures: string[];
	/** Day Pass card: the first feature line, for whichever size the switch is on. */
	dayPassImages: (n: number) => string;
	/** The size switch's options ("100 images") and its accessible name. */
	dayPassOption: (n: number) => string;
	dayPassSizeLabel: string;
	/** The remaining Day Pass features, shared by both sizes. */
	dayPassFeatures: string[];
	/** One line under the cards: what an "image" is, lifted from the first FAQ. */
	opsNote: string;
	ctaSeller: string;
	ctaPro: string;
	ctaGrowth: string;
	ctaFree: string;
	ctaDayPass: (price: string, name: string) => string;
	noSignupLink: string;
	flowHref: string;
	privacyLead: string;
	privacyBody: string;
	privacyHref: string;
	learnMore: string;
	orNoSubscription: string;
	fullComparison: string;
	tblFeature: string;
	tblMonthlyImages: string;
	tblMaxFileSize: string;
	/** Max-file-size cells. A unit, so it is copy: MB in English, Mo in French. */
	tblSizeFree: string;
	tblSizePaid: string;
	tblHeicUpload: string;
	tblResizeRotateCrop: string;
	tblBackgroundRemoval: string;
	tblUpscale: string;
	tblMagicFlow: string;
	tblEraseRecolor: string;
	tblAiBackgrounds: string;
	tblMcpApi: string;
	tblBatchUpload: string;
	tblQueue: string;
	tblPdfTools: string;
	tblOwnStorage: string;
	tblPerMonth: (n: number) => string;
	tblFiles: (n: number) => string;
	tblQueueStandard: string;
	tblQueuePriority: string;
	tblQueueTop: string;
	/** The 'not on this plan' cell. */
	tblNotIncluded: string;
	tblPdfFree: string;
	tblPdfUnlimited: string;
	faqHeading: string;
	faqSub: string;
	faqs: (dayPassPrice: string) => { q: string; a: string }[];
	ctaHeading: string;
	ctaBody: string;
	ctaCreateAccount: string;
	ctaTryFree: string;
	ctaContactBefore: string;
	ctaContactAfter: string;
	/** Head of the route that renders this page. */
	metaTitle: string;
	metaDescription: string;
	/** Canonical URL of this locale's pricing page, for the WebPage node's @id. */
	schemaUrl: string;
	/** WebPage `description`. Shorter than metaDescription, which lists the Day Pass. */
	schemaDescription: string;
	schemaOffers: SchemaOffer[];
};

/**
 * One `Offer` in the page's SoftwareApplication schema.
 *
 * `plan` keys into the same price map the cards render from, so the schema quotes
 * the price the visitor is actually shown. The old English block hardcoded USD,
 * which told Google $24.99 on a page displaying 21,99 £ — the same class of
 * defect as the per-image figures the 2026-09-24 handoff removed from the FAQ.
 *
 * `description` therefore takes the formatted price rather than embedding one.
 * The annual descriptions used to end "Save 17% versus monthly"; that figure is
 * per currency too (13% on Pro in GBP), so it is gone rather than derived: the
 * cards and the toggle already carry it, exactly.
 */
export type SchemaOffer = {
	/** Key into $lib/currency's price map, or null for the free tier. */
	plan: string | null;
	name: string;
	description: (price: (plan: string) => string) => string;
	/** MON or ANN. Omitted for the free tier and the one-off Day Pass. */
	unitCode?: 'MON' | 'ANN';
};

export const EN_PRICING: PricingStrings = {
	eyebrow: 'The image toolkit that works where you work',
	h1Before: 'Simple,',
	h1Accent: 'honest',
	h1After: 'pricing',
	heroSub: 'No subscriptions required to get started. Jump in free, upgrade when you need more.',
	checkoutError:
		"We couldn't open the checkout, and you have not been charged. Please try again in a minute, or email hello@mochify.app.",
	surfaces: 'Web · CLI · Chrome extension · MCP · API',
	billingMonthly: 'Monthly',
	billingYearly: 'Yearly',
	saveExact: (pct) => `Save ${pct}%`,
	mostPopular: 'Most popular',
	perMonth: '/ month',
	perYear: '/ year',
	perForever: '/ forever',
	oneTime: 'one-time',
	or: 'Or',
	perYearInline: (price) => `${price} / year`,
	billedAnnually: (monthly) => `${monthly} / mo, billed annually`,
	everythingInSeller: 'Everything in Seller, plus:',
	everythingInPro: 'Everything in Pro, plus:',
	sellerFeatures: [
		'<strong>300 images</strong> per month',
		'<strong>Erase &amp; recolor</strong> objects <span class="text-cocoa-deep/50">(beta)</span>',
		'<strong>Full PDF toolkit:</strong> compress, extract, split',
		'Save straight to <strong>Google Drive</strong> or your own bucket',
		'<strong>75MB</strong> files, <strong>25</strong> per batch',
		'<strong>Priority</strong> processing'
	],
	proFeatures: [
		'<strong>1,200 images</strong> per month',
		'<strong>4x the images</strong> for 3x the price',
		'<strong>Top priority</strong> queue',
		'Priority email support'
	],
	growthFeatures: [
		'<strong>5,000 images</strong> per month',
		'<strong>Every PDF tool up to 200 pages</strong> <span class="text-cocoa-deep/50">(others 10, or 200 to compress or extract images)</span>',
		'<strong>Build PDFs from 200 images</strong> <span class="text-cocoa-deep/50">(via API, others cap at 20)</span>'
	],
	freeFeatures: [
		'<strong>25 images</strong> per month',
		'<strong>Magic Flow:</strong> say what you want in plain English',
		'<strong>Every format:</strong> AVIF, WebP, JPEG XL and more',
		'Background removal',
		'<strong>API, MCP &amp; CLI</strong> included',
		'<strong>20MB</strong> files, up to <strong>3</strong> per batch'
	],
	dayPassImages: (n) => `<strong>${n} images</strong> within 24 hours`,
	dayPassOption: (n) => `${n} images`,
	dayPassSizeLabel: 'Day Pass size',
	dayPassFeatures: [
		'<strong>Erase, recolor &amp; PDF tools</strong> included',
		'<strong>75MB</strong> per file &amp; larger batches',
		'No subscription, no signup needed'
	],
	opsNote: 'One image out = one image used, however many edits you make to it. AI images use 6.',
	ctaSeller: 'Get Seller',
	ctaPro: 'Get Pro',
	ctaGrowth: 'Get Growth',
	ctaFree: 'Start for free',
	ctaDayPass: (price, name) => `Get ${name}: ${price}`,
	noSignupLink: '3 images, no sign-up',
	flowHref: '/flow',
	privacyLead: 'Private by design.',
	privacyBody: 'Your images are processed in memory and never stored, or used to train AI. AI blends and edits send that photo to Google, only if you allow it.',
	privacyHref: '/privacy',
	learnMore: 'Learn more →',
	orNoSubscription: 'Or, no subscription',
	fullComparison: 'Full comparison',
	tblFeature: 'Feature',
	tblMonthlyImages: 'Monthly images',
	tblMaxFileSize: 'Max file size',
	tblSizeFree: '20MB',
	tblSizePaid: '75MB',
	tblHeicUpload: 'HEIC upload',
	tblResizeRotateCrop: 'Resize, rotate & crop',
	tblBackgroundRemoval: 'Background removal',
	tblUpscale: '2x upscaling',
	tblMagicFlow: 'Magic Flow (plain-English prompts)',
	tblEraseRecolor: 'Erase & recolor objects (beta)',
	tblAiBackgrounds: 'AI images, backgrounds & edits',
	tblMcpApi: 'MCP & API access',
	tblBatchUpload: 'Batch upload',
	tblQueue: 'Processing queue',
	tblPdfTools:
		'PDF tools <span class="text-cocoa-deep/50 text-xs">(compress, extract images, pages→images, split, merge, images→PDF)</span>',
	tblOwnStorage:
		'Save to your own storage <span class="text-cocoa-deep/50 text-xs">(Google Drive, or S3 / R2 / S3-compatible)</span>',
	tblPerMonth: (n) => `${n.toLocaleString('en-US')} / month`,
	tblFiles: (n) => `${n} files`,
	tblQueueStandard: 'Standard',
	tblQueuePriority: 'Priority',
	tblQueueTop: 'Top priority',
	// Was an em dash. content-ops proposed 'n/a' in handoff spec Appendix B-4 so
	// that a whole-page em-dash scan would mean something, nobody objected, and it
	// sat unapplied until handoff 2026-09-24 E3 asked for zero em dashes in this
	// page's rendered HTML. Applied now, which is what makes that scan pass.
	tblNotIncluded: 'n/a',
	tblPdfFree: 'compress, extract images (10 pages), images→PDF (3 pages)',
	tblPdfUnlimited: '✓ all up to 200 pages',
	faqHeading: 'Common questions',
	faqSub: 'Limits, billing, and what changes when you upgrade.',
	faqs: (dayPassPrice) => [
		{
			q: 'What counts as one image?',
			a: 'Each image we hand back uses one from your monthly allowance. Compressing, converting, resizing, or any combination of those on a single file is one image. Asking for several formats or sizes of the same file returns several images, so each one counts: WebP and AVIF at two widths is four. Batch uploads count one per file. AI is the exception: a new AI image, an AI background or an AI edit uses 5 extra, so 6 for one file.'
		},
		{
			q: 'Do unused images roll over?',
			a: 'No. Free resets on a rolling 30-day cycle from when you start using it; Seller, Pro and Growth reset on your billing date. Unused images do not roll over.'
		},
		{
			q: 'Is Pro worth it over Seller?',
			a: 'It depends on volume. Pro gives you four times the images for a little over three times the price, so each image works out around 22% cheaper, on monthly and annual billing alike. Pro also puts you at the front of the processing queue and gets priority email support. If you are comfortably inside 300 images a month, Seller is the better buy.'
		},
		{
			q: 'Can I use the API on the free tier?',
			a: 'Yes, all tiers have full MCP and API access. The same monthly limit applies.'
		},
		{
			q: 'How does the Day Pass work?',
			a: `Pay ${dayPassPrice} and you are in straight away: 100 image uploads within 24 hours, 75MB files and larger batches. We also email you a link that confirms your email and signs you in on any other device. No signup form, no subscription.`
		},
		{
			q: 'Can I cancel anytime?',
			a: 'Yes. Cancel any time and you keep access until the end of your billing period.'
		}
	],
	ctaHeading: 'Start free, upgrade when you outgrow it',
	ctaBody:
		'25 images a month on the free plan, no card needed. MCP, CLI and API access on every tier, free included.',
	ctaCreateAccount: 'Create a free account →',
	ctaTryFree: 'Try 3 images, no sign-up',
	ctaContactBefore: 'Still not sure which plan fits? Email',
	ctaContactAfter: '.',
	metaTitle: 'Pricing | Mochify',
	metaDescription:
		'Simple pricing: 3 images free with no signup, 25 a month on a free account, Seller, Pro and Growth from 300 to 5,000 images a month, or a one-off Day Pass.',
	schemaUrl: 'https://mochify.app/pricing',
	schemaDescription:
		'Simple, transparent pricing. Try 3 images free without signing up, or create a free account for 25 images/month. Upgrade to Seller for 300, Pro for 1,200 or Growth for 5,000 images a month.',
	schemaOffers: [
		{
			plan: null,
			name: 'Free',
			description: () =>
				'3 images free without an account. Create a free account for 25 images per month. Includes all formats, resize, rotate, crop, background removal, MCP and API access. Standard processing queue.'
		},
		{
			plan: 'sellerMonthly',
			name: 'Seller Monthly',
			unitCode: 'MON',
			description: () =>
				'300 images per month. Includes all formats, resize, rotate, crop, background removal, MCP and API access. Up to 75MB per file. Priority processing queue.'
		},
		{
			plan: 'proMonthly',
			name: 'Pro Monthly',
			unitCode: 'MON',
			description: () =>
				'1,200 images per month. Includes all formats, resize, rotate, crop, background removal, MCP and API access. Up to 75MB per file. Top priority processing queue.'
		},
		{
			plan: 'growthMonthly',
			name: 'Growth Monthly',
			unitCode: 'MON',
			description: () =>
				'5,000 images per month. Everything in Pro plus every PDF tool up to 200 pages. Save results to your own bucket or Google Drive. Top priority processing queue.'
		},
		{
			plan: 'sellerYearly',
			name: 'Seller Annual',
			unitCode: 'ANN',
			description: (price) =>
				`300 images per month, billed annually at ${price('sellerYearly')}/year. Includes background removal. Up to 75MB per file. Priority processing queue.`
		},
		{
			plan: 'proYearly',
			name: 'Pro Annual',
			unitCode: 'ANN',
			description: (price) =>
				`1,200 images per month, billed annually at ${price('proYearly')}/year. Includes background removal. Up to 75MB per file. Top priority processing queue.`
		},
		{
			plan: 'growthYearly',
			name: 'Growth Annual',
			unitCode: 'ANN',
			description: (price) =>
				`5,000 images per month, billed annually at ${price('growthYearly')}/year. Every PDF tool up to 200 pages. Top priority processing queue.`
		},
		{
			plan: 'dayPass',
			name: 'Day Pass',
			description: () =>
				'24-hour pass, one-time purchase. Upload up to 100 images, files up to 75MB, larger batches. No subscription or signup, active as soon as you pay.'
		}
	]
};
