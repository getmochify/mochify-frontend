// Card data for the /solutions index, and the source the /llms-full.txt
// endpoint lists the tool pages from.
//
// This lived inside `src/routes/solutions/+page.svelte` until /llms-full.txt
// needed the same list. Copying it would have created a second place to add a
// tool page and a first chance for the two to disagree, so the page imports it
// from here instead.

/** Group headings on the /solutions hub, in the order the page renders them. */
export const solutionCategories = [
	'Convert photos',
	'Compress and edit',
	'Web formats',
	'Product and marketplace',
	'PDF',
	'Video'
] as const;

export type SolutionCategory = (typeof solutionCategories)[number];

export type SolutionTool = {
	name: string;
	slug: string;
	/** One line for the hub card, about 35 characters. */
	short: string;
	/** The full sentence, for /llms-full.txt and WebMCP. */
	desc: string;
	iconPaths: string[];
	/** Everyday words the filter box should find this tool by. Never shown. */
	keywords: string;
	/** Which hub group the card sits under. Mirrors the "Which tool do I need?"
	 *  section, so a tool named there and a card on the page agree. */
	category: SolutionCategory;
};

export const imageTools: SolutionTool[] = [
	{
		name: 'WebP Background Remover',
		slug: 'solutions/remove-background-webp',
		short: 'Transparent cutouts',
		desc: 'Cut out the subject and download a transparent WebP: AI removal, full alpha, smaller than PNG.',
		iconPaths: [
			'M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42'
		],
		keywords: 'remove background removal bg transparent cutout cut out product photo ai',
		category: 'Product and marketplace'
	},
	{
		name: 'AVIF Background Remover',
		slug: 'solutions/remove-background-avif',
		short: 'Smaller transparent cutouts',
		desc: 'Cut out the subject and download a transparent AVIF, with full alpha in a smaller file than PNG.',
		iconPaths: [
			'M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42'
		],
		keywords: 'remove background removal bg transparent cutout cut out product photo ai',
		category: 'Product and marketplace'
	},
	{
		name: 'WebP to PDF',
		slug: 'solutions/webp-to-pdf',
		short: 'Images into one PDF',
		desc: 'Combine WebP (and PNG, JPG or AVIF) images into one multi-page PDF, a page per image.',
		iconPaths: [
			'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
		],
		keywords: 'combine merge join document png jpg avif',
		category: 'PDF'
	},
	{
		name: 'Compress PDF',
		slug: 'solutions/compress-pdf',
		short: 'Smaller file, text untouched',
		desc: 'Reduce PDF file size for email and upload forms. Pictures shrink, text stays sharp and searchable, and nothing is stored.',
		iconPaths: [
			'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
		],
		keywords: 'compress reduce shrink pdf file size smaller email private',
		category: 'PDF'
	},
	{
		name: 'Extract Images from PDF',
		slug: 'solutions/extract-images-from-pdf',
		short: 'Every picture in one ZIP',
		desc: 'Pull every picture out of a PDF into one ZIP, at original quality or as JPG, PNG, WebP or AVIF.',
		iconPaths: [
			'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
		],
		keywords: 'extract get save pull pictures photos images out of pdf zip',
		category: 'PDF'
	},
	{
		name: 'PDF Metadata Remover',
		slug: 'solutions/pdf-metadata-remover',
		short: 'Strip the author, dates and old saves',
		desc: 'See and remove the author, dates, software and leftovers of earlier saves in a PDF, in your browser.',
		iconPaths: [
			'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
		],
		keywords: 'metadata author properties xmp clean delete privacy pdf',
		category: 'PDF'
	},
	{
		name: 'JXL to PDF',
		slug: 'solutions/jxl-to-pdf',
		short: 'JPEG XL images into one PDF',
		desc: 'Combine up to 20 JXL images into one PDF, a page per image, stored as standard JPEG so it opens anywhere.',
		iconPaths: [
			'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
		],
		keywords: 'jpeg xl combine merge join document',
		category: 'PDF'
	},
	{
		name: 'HEIC and HEIF to PDF',
		slug: 'solutions/heif-to-pdf',
		short: 'iPhone photos into one PDF',
		desc: 'Bundle iPhone and iPad photos into one shareable PDF, a page per photo.',
		iconPaths: [
			'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
		],
		keywords: 'iphone ipad combine merge join document',
		category: 'PDF'
	},
	{
		name: 'JFIF to PDF',
		slug: 'solutions/jfif-to-pdf',
		short: '.jfif images into one PDF',
		desc: 'Combine .jfif images saved from the web into one PDF, a page per image, for forms that want a PDF.',
		iconPaths: [
			'M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z'
		],
		keywords: 'combine merge join document form',
		category: 'PDF'
	},
	{
		name: 'Bulk Square Cropper',
		slug: 'solutions/bulk-ai-square-cropper',
		short: 'Centered on the subject',
		desc: 'Crop a batch of images to a perfect square; AI finds the subject in each one and centers the crop on it.',
		iconPaths: [
			'M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15'
		],
		keywords: 'crop resize 1:1 batch product photo marketplace instagram ai',
		category: 'Product and marketplace'
	},
	{
		name: 'eBay Image Resizer and Converter',
		slug: 'solutions/ebay-image-converter',
		short: '1600px JPEGs for eBay',
		desc: "Resize to eBay's 1600px and convert any photo to JPEG.",
		iconPaths: [
			'M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z'
		],
		keywords: 'resize shrink smaller 1600 1600px marketplace listing jpg jpeg heic webp',
		category: 'Product and marketplace'
	},
	{
		name: 'HEIC to JPG',
		slug: 'heic-to-jpeg',
		short: 'iPhone and iPad photos',
		desc: 'Instant iPhone photo conversion for universal compatibility.',
		iconPaths: [
			'M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 9l1.5 1.5 3-3.75'
		],
		keywords: 'iphone ipad apple ios heif jpeg',
		category: 'Convert photos'
	},
	{
		name: 'JPG to JXL',
		slug: 'jpg-to-jpegxl',
		short: 'Smaller files for the web',
		desc: 'Re-encode JPEGs as JPEG XL, one high-quality path. Chrome 155, Firefox 158 and Safari decode JXL; serve it with a fallback.',
		iconPaths: [
			'M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z'
		],
		keywords: 'jpeg xl jpegxl compress compressor smaller next-gen',
		category: 'Web formats'
	},
	{
		name: 'AVIF to JXL',
		slug: 'avif-to-jpegxl',
		short: 'One modern format to another',
		desc: 'Decode AVIF and re-encode as JPEG XL, one high-quality path. Standard-range output.',
		iconPaths: ['M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5'],
		keywords: 'jpeg xl jpegxl next-gen',
		category: 'Web formats'
	},
	{
		name: 'HIF to JPG Converter',
		slug: 'solutions/hif-to-jpg',
		short: 'Canon, Sony and Fujifilm photos',
		desc: 'Convert Fuji, Canon & Sony HIF photos to universally compatible JPEGs.',
		iconPaths: [
			'M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z',
			'M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z'
		],
		keywords: 'canon sony fuji fujifilm camera raw 10-bit heif jpeg photography',
		category: 'Convert photos'
	},
	{
		name: 'HEIF to JPG Converter',
		slug: 'solutions/heif-to-jpg',
		short: '.heif, .heic and .hif together',
		desc: 'Convert any HEIF variant to JPG: .heif, .heic and .hif, mixed in one batch.',
		iconPaths: [
			'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z'
		],
		keywords: 'heic hif iphone samsung camera mixed jpeg',
		category: 'Convert photos'
	},
	{
		name: 'AVIF to JPG Converter',
		slug: 'avif-to-jpg',
		short: 'Opens in every app',
		desc: 'Turn modern AVIF files into high-quality JPEGs that work with every app and device.',
		iconPaths: [
			'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z'
		],
		keywords: 'jpeg web',
		category: 'Convert photos'
	},
	{
		name: 'JXL to JPG Converter',
		slug: 'solutions/jxl-to-jpg',
		short: 'Opens in every app',
		desc: 'Turn JPEG XL files that will not open into JPEGs that work in every app, email and upload form.',
		iconPaths: [
			'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z'
		],
		keywords: 'jpeg xl jpegxl web',
		category: 'Convert photos'
	},
	{
		name: 'WebP to JPG Converter',
		slug: 'solutions/webp-to-jpg',
		short: 'Images saved from the web',
		desc: 'Turn .webp images saved from the web into JPEGs that every app, form and print service accepts.',
		iconPaths: [
			'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z'
		],
		keywords: 'jpeg google chrome',
		category: 'Convert photos'
	},
	{
		name: 'WebP to PNG Converter',
		slug: 'solutions/webp-to-png',
		short: 'Keeps the transparent background',
		desc: 'Convert WebP logos, stickers and cut-outs to PNG with the transparent background kept, pixel for pixel.',
		iconPaths: [
			'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z'
		],
		keywords: 'transparent transparency sticker logo',
		category: 'Convert photos'
	},
	{
		name: 'JFIF to JPG Converter',
		slug: 'solutions/jfif-to-jpg',
		short: 'Accepted by every form',
		desc: 'Turn .jfif images saved from the web into standard .jpg files that every form and upload box accepts.',
		iconPaths: [
			'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z'
		],
		keywords: 'jpeg chrome windows upload',
		category: 'Convert photos'
	},
	{
		name: 'JFIF to PNG Converter',
		slug: 'solutions/jfif-to-png',
		short: 'Lossless PNG copies',
		desc: 'Convert .jfif images to lossless PNGs for apps and forms that ask for PNG, or for editing without adding compression.',
		iconPaths: [
			'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z'
		],
		keywords: 'lossless chrome windows upload',
		category: 'Convert photos'
	},
	{
		name: 'HIF to AVIF Converter',
		slug: 'solutions/hif-to-avif',
		short: 'Keeps the 10-bit color',
		desc: 'Convert Fuji, Canon & Sony HIF photos to AVIF while preserving 10-bit quality.',
		iconPaths: [
			'M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z',
			'M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z'
		],
		keywords: 'canon sony fuji fujifilm camera 10-bit heif photography',
		category: 'Convert photos'
	},
	{
		name: 'SVG to WebP Converter',
		slug: 'solutions/svg-to-webp',
		short: 'Transparency kept',
		desc: 'Rasterize SVG assets to WebP with transparency kept: smaller than PNG and supported by every modern browser.',
		iconPaths: [
			'M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42'
		],
		keywords: 'vector logo icon rasterize transparent design',
		category: 'Web formats'
	},
	{
		name: 'SVG to AVIF Converter',
		slug: 'solutions/svg-to-avif',
		short: 'Usually much smaller than PNG',
		desc: 'Rasterize SVG files to AVIF with full transparency, usually much smaller than PNG.',
		iconPaths: [
			'M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42'
		],
		keywords: 'vector logo icon rasterize transparent design',
		category: 'Web formats'
	},
	{
		name: 'SVG to JPEG XL Converter',
		slug: 'solutions/svg-to-jxl',
		short: 'Transparency kept',
		desc: 'Rasterize SVG files to JPEG XL with full transparency and strong compression.',
		iconPaths: [
			'M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z'
		],
		keywords: 'jpegxl vector logo icon rasterize transparent design',
		category: 'Web formats'
	},
	{
		name: 'SVG to PNG Converter',
		slug: 'solutions/svg-to-png',
		short: 'Pixel-exact copies',
		desc: 'Rasterize SVG files to pixel-exact PNG with transparency kept, for anywhere that will not take an SVG.',
		iconPaths: [
			'M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42'
		],
		keywords: 'vector logo icon rasterize transparent design',
		category: 'Web formats'
	},
	{
		name: 'SVG to JPG Converter',
		slug: 'solutions/svg-to-jpg',
		short: 'On a white background',
		desc: 'Rasterize SVG files to JPG at any size, with transparent areas filled white, for places that only take JPEG.',
		iconPaths: [
			'M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42'
		],
		keywords: 'jpeg vector logo icon rasterize design',
		category: 'Web formats'
	},
	{
		name: 'PNG to JXL',
		slug: 'solutions/png-to-jxl',
		short: 'With a lossless option',
		desc: 'Re-encode PNG files as JPEG XL: high-quality compressed by default, pixel-exact lossless on request.',
		iconPaths: [
			'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z'
		],
		keywords: 'jpeg xl jpegxl lossless compress compressor smaller next-gen',
		category: 'Web formats'
	},
	{
		name: 'Reduce Image Size in KB',
		slug: 'solutions/reduce-image-size-in-kb',
		short: 'Any limit you type in',
		desc: 'Enter a limit such as 50KB and get back a JPG at or under it, for forms and upload limits.',
		iconPaths: ['M3 4.5h14.25M3 9h9.75M3 13.5h9.75m4.5-4.5v12m0 0l-3.75-3.75M17.25 21L21 17.25'],
		keywords:
			'compress compressor compression shrink resize smaller file size mb kilobytes limit form upload jpg',
		category: 'Compress and edit'
	},
	{
		name: 'Compress Image to 100KB',
		slug: 'solutions/compress-image-to-100kb',
		short: 'For forms with a size limit',
		desc: 'Get a JPG at or under 100KB from a photo, for forms and upload limits.',
		iconPaths: ['M3 4.5h14.25M3 9h9.75M3 13.5h9.75m4.5-4.5v12m0 0l-3.75-3.75M17.25 21L21 17.25'],
		keywords:
			'100kb 100 kb compressor compression shrink reduce resize smaller file size limit form upload jpg',
		category: 'Compress and edit'
	},
	{
		name: 'Compress Image to 50KB',
		slug: 'solutions/compress-image-to-50kb',
		short: 'For stricter upload limits',
		desc: 'Get a JPG at or under 50KB from a photo, for forms and upload limits.',
		iconPaths: ['M3 4.5h14.25M3 9h9.75M3 13.5h9.75m4.5-4.5v12m0 0l-3.75-3.75M17.25 21L21 17.25'],
		keywords:
			'50kb 50 kb compressor compression shrink reduce resize smaller file size limit form upload jpg',
		category: 'Compress and edit'
	},
	{
		name: 'Compress Image to 200KB',
		slug: 'solutions/compress-image-to-200kb',
		short: 'For larger upload limits',
		desc: 'Get a JPG at or under 200KB from a photo, for forms and upload limits.',
		iconPaths: ['M3 4.5h14.25M3 9h9.75M3 13.5h9.75m4.5-4.5v12m0 0l-3.75-3.75M17.25 21L21 17.25'],
		keywords:
			'200kb 200 kb compressor compression shrink reduce resize smaller file size limit form upload jpg',
		category: 'Compress and edit'
	},
	{
		name: 'Compress Image to 20KB',
		slug: 'solutions/compress-image-to-20kb',
		short: 'For the smallest limits',
		desc: 'Get a JPG at or under 20KB from a photo, for forms and upload limits.',
		iconPaths: ['M3 4.5h14.25M3 9h9.75M3 13.5h9.75m4.5-4.5v12m0 0l-3.75-3.75M17.25 21L21 17.25'],
		keywords:
			'20kb 20 kb compressor compression shrink reduce resize smaller file size limit form upload jpg',
		category: 'Compress and edit'
	},
	{
		name: 'jpegli JPEG Compressor',
		slug: 'solutions/jpegli-compressor',
		short: 'Smaller files, still .jpg',
		desc: "Shrink JPEGs with Google's jpegli encoder and keep them standard .jpg files that open everywhere.",
		iconPaths: ['M13 10V3L4 14h7v7l9-11h-7z'],
		keywords: 'jpg compress compression shrink reduce smaller file size optimize',
		category: 'Compress and edit'
	},
	{
		name: 'Compress Product Photos',
		slug: 'solutions/compress-product-photos',
		short: 'Softens the background to save space',
		desc: 'Shrink product photos for an online store. Finds the product and gently softens the background so the JPG is smaller.',
		iconPaths: [
			'M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25'
		],
		keywords:
			'smart compress compressor compression shrink reduce smaller file size optimize shopify etsy store ecommerce listing jpg',
		category: 'Compress and edit'
	},
	{
		name: 'Enlarge Product Photos',
		slug: 'solutions/enlarge-product-photos',
		short: 'Up to twice the size',
		desc: 'Make a photo that is too small for a listing up to 2x bigger, or set its long edge to 1,000 or 1,600 pixels.',
		iconPaths: [
			'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607zM10.5 7.5v6m3-3h-6'
		],
		keywords: 'resize upscale upscaler enlarger enlarge bigger increase 2x small product photo ai',
		category: 'Compress and edit'
	},
	{
		name: 'Remove JPEG Artifacts',
		slug: 'solutions/remove-jpeg-artifacts',
		short: 'Fix blocky, over-compressed images',
		desc: 'Clean up blocks and speckles in WhatsApp photos, screenshots and low-quality JPEGs, and keep the original size.',
		iconPaths: [
			'M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z'
		],
		keywords:
			'jpeg jpg artifacts artefacts remover fix compressed blocky pixelated mosquito noise whatsapp restore clean denoise',
		category: 'Compress and edit'
	},
	{
		name: 'YouTube Thumbnail Resizer',
		slug: 'solutions/youtube-thumbnail-resizer',
		short: 'Crop to 16:9 and save in 4K',
		desc: 'Crop an image to 16:9 for a YouTube thumbnail, see the timestamp area, and save it at 3840 x 2160, 1920 x 1080 or 1280 x 720.',
		iconPaths: [
			'M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 19.5h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25z'
		],
		keywords:
			'youtube yt thumbnail resize resizer crop cropper 16:9 1280x720 1920x1080 3840x2160 4k 2mb video cover',
		category: 'Compress and edit'
	},
	{
		name: 'EXIF Remover',
		slug: 'solutions/exif-remover',
		short: 'Strip location and camera data',
		desc: 'Remove the location, camera details and AI labels from many photos at once, in your browser.',
		iconPaths: [
			'M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0'
		],
		keywords: 'metadata location gps camera strip delete clean privacy ai prompt',
		category: 'Compress and edit'
	},
	{
		name: 'EXIF Viewer',
		slug: 'solutions/exif-viewer',
		short: 'See what a photo gives away',
		desc: 'See and remove the location, camera, dates and AI labels stored in a photo, in your browser.',
		iconPaths: ['M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z'],
		keywords: 'metadata location gps camera date check read ai prompt',
		category: 'Compress and edit'
	},
	{
		name: 'SDR to HDR Converter',
		slug: 'solutions/sdr-to-hdr',
		short: 'Ultra HDR highlights for any photo',
		desc: 'Give any photo an Ultra HDR gain map - preserved when your camera captured one, generated when it did not.',
		iconPaths: [
			'M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z'
		],
		keywords: 'ultra hdr ultrahdr jpg jpeg gain map brighter',
		category: 'Compress and edit'
	}
];

export const videoTools: SolutionTool[] = [
	{
		name: 'MOV to MP4',
		slug: 'solutions/mov-to-mp4',
		short: 'iPhone videos that play anywhere',
		desc: 'Convert iPhone and camera MOV videos to H.264 MP4 that plays everywhere, entirely in your browser: nothing uploaded, free.',
		iconPaths: [
			'M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z'
		],
		keywords: 'video iphone quicktime h264',
		category: 'Video'
	},
	{
		name: 'MP4 to WebM',
		slug: 'solutions/mp4-to-webm',
		short: 'Smaller video for websites',
		desc: 'Convert MP4 to smaller, web-friendly WebM, entirely in your browser: nothing uploaded, free.',
		iconPaths: [
			'M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z'
		],
		keywords: 'video compress compressor shrink smaller web',
		category: 'Video'
	},
	{
		name: 'WebM to MP4',
		slug: 'solutions/webm-to-mp4',
		short: 'Plays on iPhone, Mac and Windows',
		desc: 'Convert WebM to H.264 MP4 that plays on iPhone, Mac and Windows, entirely in your browser: nothing uploaded, free.',
		iconPaths: [
			'M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z'
		],
		keywords: 'video iphone h264 play',
		category: 'Video'
	},
	{
		name: 'MOV to MP3',
		slug: 'solutions/mov-to-mp3',
		short: 'The sound of an iPhone video',
		desc: 'Save the sound of an iPhone, Mac or camera MOV as an MP3, entirely in your browser: nothing uploaded, free.',
		iconPaths: [
			'M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z'
		],
		keywords: 'video audio sound music iphone quicktime',
		category: 'Video'
	},
	{
		name: 'Extract Audio from Video',
		slug: 'solutions/extract-audio-from-video',
		short: 'Any video to MP3',
		desc: 'Save the sound of an MP4, MOV, WebM or MKV as an MP3, entirely in your browser: nothing uploaded, free.',
		iconPaths: [
			'M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z'
		],
		keywords: 'video audio sound music mp3 mp4 to mp3 extract',
		category: 'Video'
	}
];
