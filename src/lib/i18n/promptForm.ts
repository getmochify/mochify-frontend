// The localisable strings of PromptFormApp: the ones a visitor reads.
//
// This is a seam, not a framework. There is no message catalogue, no runtime
// locale lookup and no build step: a page that wants another language passes
// the strings it overrides, and everything else falls back to English. The
// alternative was forking the component per locale, which is what CLAUDE.md
// tells us not to do and what forced every change to be made twice last time.
//
// Prompts are deliberately NOT in here. What a visitor types goes to the parser
// as they wrote it, and the chips that pre-write a prompt are copy owned by
// content-ops per locale (see `showSuggestionChips` in PromptFormApp).

export type PromptFormStrings = {
	/** Title of the drop area before any file is chosen. */
	uploadButton: string;
	/** Second line of the drop area; hidden on touch screens. */
	dropHint: string;
	/** The same line on touch screens, where there is nothing to drag. Empty shows none. */
	touchHint: string;
	/** Shown once files are in and the box is still empty. */
	nextStep: string;
	/** Rotating placeholders for the compose box, image mode. One entry means no rotation. */
	imagePlaceholders: string[];
	/** The two chips that open a menu rather than filling the box. */
	convertToLabel: string;
	rotateLabel: string;
	/** The three failure messages a visitor can actually hit from the compose box. */
	errorParse: string;
	errorServer: string;
	errorConnection: (fileName: string) => string;
	/**
	 * The prompt chips: a label and the prompt it writes into the box. Both are
	 * copy, and the prompt is copy that gets parsed, so a locale supplies its own
	 * rather than having the English one translated at the last moment. The dot
	 * colour is presentational and shared.
	 */
	imageSuggestions: { label: string; prompt: string; dot: string }[];
	/** The attachment line before anything is attached. */
	noFilesYet: string;
	/**
	 * Follows `noFilesYet` for a guest or free account, so the batch cap is
	 * known before a whole folder is selected.
	 */
	freeBatchHint: string;
	/** Replaces `freeBatchHint` once the count is known. */
	leftGuest: (left: number, of: number) => string;
	leftAccount: (left: number) => string;
	/**
	 * The notice above the send bar when there are not enough images left. A
	 * guest's are counted per connection, so the copy never says "you used".
	 */
	limitGuest: (of: number) => string;
	limitAccount: string;
	limitOver: (files: number, left: number) => string;
	limitOffer: (quota: number) => string;
	limitVideo: string;
	limitSignUp: string;
	limitPlans: string;
	/** The Day Pass offer to a free account with nothing left. Prices arrive formatted. */
	passHeading: (quota: number) => string;
	passBody: (ops: number, price: string, batch: number) => string;
	passButton: (price: string) => string;
	passOnce: string;
	/**
	 * The help tooltip behind the `?` beside the send button.
	 *
	 * The format lists are NOT in here. JPG, WebP, MP4 and the rest are product
	 * nouns that read the same in every language, like the tier names in the
	 * pricing set; only the sentences around them are copy.
	 *
	 * The "how it works" body deliberately never names a language. The English
	 * original says "in plain English", and the obvious translation would be
	 * "en français" or "日本語で", which is exactly the claim the localised pages
	 * are not allowed to make until the parse test has run (manual §6). Each one
	 * says "in one sentence" instead, which is what the copy sheets themselves
	 * say and is true today.
	 */
	infoHowLabel: string;
	infoHowBody: string;
	infoFormatsLabel: string;
	infoPdfLabel: string;
	infoPdfBody: string;
	infoAvLabel: string;
	/** Follows the codec list, so it opens mid-sentence. */
	infoAvBody: string;
};

export const EN_PROMPT_FORM_STRINGS: PromptFormStrings = {
	uploadButton: 'Add images, PDFs, or video',
	dropHint: 'Click to browse, drop them in this box, or paste an image',
	touchHint: 'Tap to browse, or paste an image below',
	nextStep: 'Now say what you want, or pick one below',
	imagePlaceholders: [
		'remove bg, avif and webp, 1200px, 800px…',
		'Remove background, square crop, shopify…',
		'Put it on a marble counter, soft light…',
		'Upscale to 1600px…',
		'avif and webp, 1200px, 800px, 500px…',
		'Convert to webp, resize width 800px and 600px…',
		'vinted, compress, 1080x1080 and 500px…'
	],
	convertToLabel: 'Convert to…',
	rotateLabel: 'Rotate…',
	errorParse: "Couldn't quite understand that — try again, or rephrase and resubmit.",
	errorServer: 'Something went wrong on our end — please try again in a moment.',
	errorConnection: (fileName: string) =>
		`Lost connection while processing ${fileName} — check your internet and try again.`,
	noFilesYet: 'No files yet',
	freeBatchHint: '3 per batch free, 25 with a Day Pass',
	leftGuest: (left, of) => `${left} of ${of} free images left`,
	leftAccount: (left) => `${left} ${left === 1 ? 'image' : 'images'} left on your free plan`,
	limitGuest: (of) => `The ${of} free images on this connection are used up.`,
	limitAccount: "You've used all your free images for now.",
	limitOver: (files, left) => `That's ${files} files, and there ${left === 1 ? 'is' : 'are'} ${left} free ${left === 1 ? 'image' : 'images'} left.`,
	limitOffer: (quota) => `A free account gives you ${quota} a month.`,
	limitVideo: 'Video and audio still work.',
	limitSignUp: 'Sign up free',
	limitPlans: 'See plans',
	passHeading: (quota) => `You've used your ${quota} free images this month`,
	passBody: (ops, price, batch) =>
		`Still got more to do? Get ${ops} more today for ${price}, in batches of up to ${batch}.`,
	passButton: (price) => `Keep going: ${price}`,
	passOnce: 'One-off payment, not a subscription.',
	infoHowLabel: 'How it works',
	infoHowBody:
		'Describe what you want in plain English, attach your images, then hit send. The AI reads your prompt and processes each file automatically.',
	infoFormatsLabel: 'Accepted formats',
	infoPdfLabel: 'PDF tools',
	infoPdfBody:
		'Compress a PDF or pull the images out of it, free up to 10 pages. Merge, split or turn pages into images with a Day Pass or a paid plan.',
	infoAvLabel: 'Video & audio',
	infoAvBody: '— converted entirely in your browser, nothing uploaded.',
	imageSuggestions: [
		{
			label: 'Remove BG',
			prompt: 'Remove the background and convert to PNG',
			dot: 'bg-purple-400'
		},
		{
			label: 'eBay',
			prompt: 'Optimize for eBay listings — square crop, convert to JPEG',
			dot: 'bg-[#3665F3]'
		},
		{
			label: 'Vinted',
			prompt: 'Optimize for Vinted listings — square crop, compress',
			dot: 'bg-[#007782]'
		},
		{
			label: 'Square crop',
			prompt: 'Smart-crop to square, centering the main subject',
			dot: 'bg-matcha-leaf'
		},
		{
			label: 'PageSpeed',
			prompt: 'Fix my PageSpeed — convert to WebP and compress for fast load times',
			dot: 'bg-[#4285F4]'
		},
		{
			label: 'To PDF',
			prompt: 'Combine into a single PDF',
			dot: 'bg-rose-400'
		}
	]
};
