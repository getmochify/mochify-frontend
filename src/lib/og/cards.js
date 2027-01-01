// Source of truth for build-time Open Graph cards.
//
// Each entry renders to `static/og/<slug>.png` (1200x630) via `bun run og`
// (see scripts/generate-og.js). The same list drives the <meta og:image> tag
// injected from the root layout, so the set of paths here is exactly the set
// of pages that get a bespoke card. Everything else falls back to the generic
// `static/og/default.png`.
//
// Titles are display copy for the card, not the page <title>. They are seeded
// from each page's og:title but may be trimmed for the card. House style: no
// em dashes.
//
// An entry with `image` (a site path) uses that file instead of a generated
// card, with its own `width` and `height`; the generator skips it. For pages
// whose best share image already exists, e.g. a store screenshot.
export const cards = [
	{
		path: '/',
		eyebrow: 'BUILT FOR AI-NATIVE WORKFLOWS',
		title: 'Compress images, video, and PDFs with plain language.',
		strap: 'Web · CLI · MCP · API · Zero retention'
	},
	{ path: '/about', eyebrow: 'MOCHIFY', title: 'About Mochify' },
	{
		path: '/avif-to-jpegxl',
		eyebrow: 'CONVERTER',
		title: 'AVIF to JXL Converter',
		alt: 'Mochify AVIF to JXL converter'
	},
	{
		path: '/avif-to-jpg',
		eyebrow: 'CONVERTER',
		title: 'AVIF to JPG Converter',
		alt: 'Mochify AVIF to JPG converter'
	},
	{
		path: '/chrome-extension',
		image: '/img/chrome-extension/store-01-convert-to-1280x800.png',
		width: 1280,
		height: 800,
		alt: "Chrome's right-click menu on an image, with the Mochify entry expanded to show Send to Mochify and a Convert to submenu listing JPG, WebP, AVIF, JPEG XL, PNG and PDF."
	},
	{
		path: '/comparison',
		eyebrow: 'MOCHIFY',
		title: 'Image Comparison Tool – See the savings in real time'
	},
	{ path: '/contact', eyebrow: 'MOCHIFY', title: 'Contact Mochify' },
	// Text card until the erase pair (handoff 2026-10-19-mcp-page A5, pair 4) is
	// shot; then switch to its "after" image like /chrome-extension.
	{ path: '/mcp', eyebrow: 'MCP SERVER', title: 'Edit Images From Your AI Assistant' },
	{ path: '/docs', eyebrow: 'MOCHIFY', title: 'API Documentation' },
	{
		path: '/flow',
		eyebrow: 'WEB APP',
		title: 'Convert, Resize and Compress Images, Video and PDFs'
	},

	// Localised surfaces. Each takes its own page's og:title, trimmed of the
	// "| Mochify" suffix the way the English cards are, and its own strap: a card
	// shared into a French or Japanese feed should not carry an English tagline.
	// The Japanese titles need CJK glyphs, which generate-og.js loads per card
	// from Noto Sans JP rather than from the latin subsets the others use.
	{
		path: '/fr/flow',
		eyebrow: 'APPLICATION WEB',
		title: 'Compresser une image en ligne, gratuit',
		strap: 'Rapide · Confidentiel · Zéro rétention',
		alt: 'Mochify, compression et conversion d\u2019images en ligne'
	},
	{
		path: '/fr/pricing',
		eyebrow: 'MOCHIFY',
		title: 'Des tarifs simples et honnêtes',
		strap: 'Rapide · Confidentiel · Zéro rétention',
		alt: 'Tarifs de Mochify'
	},
	{
		path: '/es/flow',
		eyebrow: 'APLICACIÓN WEB',
		title: 'Convierte HEIC, WebP y PNG a JPG, comprime y recorta',
		strap: 'Rápido · Privado · Sin retención de datos',
		alt: 'Mochify, conversión y compresión de imágenes online'
	},
	{
		path: '/es/pricing',
		eyebrow: 'MOCHIFY',
		title: 'Precios claros y honestos',
		strap: 'Rápido · Privado · Sin retención de datos',
		alt: 'Precios de Mochify'
	},
	{
		path: '/ja/flow',
		eyebrow: 'MOCHIFY',
		title: 'HEIC・WebP・PNGをJPGに変換、圧縮、背景透過もまとめて',
		strap: '高速・プライバシー重視・データ保持なし',
		alt: 'Mochify（画像の変換・圧縮）'
	},
	{
		path: '/ja/pricing',
		eyebrow: 'MOCHIFY',
		title: 'わかりやすい料金プラン',
		strap: '高速・プライバシー重視・データ保持なし',
		alt: 'Mochifyの料金プラン'
	},
	{
		path: '/ebay-seller',
		eyebrow: 'FOR SELLERS',
		title: 'Better eBay Photos. More Sales. Higher Prices.'
	},
	{ path: '/guides', eyebrow: 'GUIDES', title: 'Image Optimization Guides' },
	{
		path: '/guides/enlarge-photo-without-losing-quality',
		eyebrow: 'GUIDE',
		title: 'How to Enlarge a Photo Without Losing Quality'
	},
	{
		path: '/guides/should-you-blur-product-photo-background',
		eyebrow: 'GUIDE',
		title: 'Should You Blur the Background in Product Photos?'
	},
	{
		path: '/guides/why-did-my-upload-fail',
		eyebrow: 'GUIDE',
		title: 'Why Did My Upload Fail? Every Mochify Error, Explained'
	},
	{
		path: '/guides/jxl-vs-png-for-screenshots',
		eyebrow: 'GUIDE',
		title: 'JPEG XL vs PNG for Screenshots'
	},
	{
		path: '/guides/2026-guide-next-gen-formats',
		eyebrow: 'GUIDE',
		title: 'WebP vs AVIF vs JPEG XL: 2026 Comparison Guide'
	},
	{
		path: '/guides/ai-agent-workflow-automation-photographers',
		eyebrow: 'GUIDE',
		title: 'AI Agent Workflow Automation for Photographers: Save Hours with Claude and Mochify'
	},
	{
		path: '/guides/ai-image-compression-conversion',
		eyebrow: 'GUIDE',
		title: 'AI Image Compression and Conversion: Describe the Result, Skip the Settings'
	},
	{
		path: '/guides/ai-image-compression-natural-language-2026',
		eyebrow: 'GUIDE',
		title: 'AI Image Compression in Plain English: What You Can Ask Mochify to Do'
	},
	{
		path: '/guides/avif-to-jpg',
		eyebrow: 'GUIDE',
		title: 'How to Convert AVIF to JPG on Windows 11, Mac or Online'
	},
	{
		path: '/guides/bring-your-own-bucket-s3-r2',
		eyebrow: 'GUIDE',
		title: 'Bring Your Own Bucket: Processed Images Straight to Your S3 or R2'
	},
	{
		path: '/guides/can-safari-open-heic-images',
		eyebrow: 'GUIDE',
		title: 'Can Safari Open HEIC Images on the Web?'
	},
	{
		path: '/guides/can-wordpress-7-1-optimize-images-without-a-plugin',
		eyebrow: 'GUIDE',
		title: 'Can WordPress 7.1 Optimize Images Without a Plugin?'
	},
	{
		path: '/guides/chrome-145-jpeg-xl-default',
		eyebrow: 'GUIDE',
		title: 'Does Chrome 145 Enable JPEG XL by Default?'
	},
	{
		path: '/guides/compress-optimize-ai-generated-images',
		eyebrow: 'GUIDE',
		title: 'How to Compress and Optimize AI-Generated Images (in Automated and Agent Workflows)'
	},
	{
		path: '/guides/converting-images-to-jpeg-xl',
		eyebrow: 'GUIDE',
		title: 'Converting Images to JPEG XL: The Practical Guide for 2026'
	},
	{
		path: '/guides/cross-listing-marketplace-photo-requirements',
		eyebrow: 'GUIDE',
		title: 'Cross-Listing for Resellers: One Set of Photos, Every Marketplace'
	},
	{
		path: '/guides/do-journaling-apps-compress-images',
		eyebrow: 'GUIDE',
		title: 'Do Journaling Apps Compress Images? Avoid Storage Bloat.'
	},
	{
		path: '/guides/do-marketplace-product-images-need-to-be-square',
		eyebrow: 'GUIDE',
		title: 'Do Marketplace Product Images Need to Be Square?'
	},
	{
		path: '/guides/does-heif-heic-work-with-client-galleries',
		eyebrow: 'GUIDE',
		title: 'Does HEIF/HEIC Work With Client Gallery Platforms Like Pixieset and SmugMug?'
	},
	{
		path: '/guides/does-stripping-exif-data-improve-wordpress-image-seo',
		eyebrow: 'GUIDE',
		title: 'Does Stripping EXIF Data Improve WordPress Image SEO?'
	},
	{
		path: '/guides/does-hif-to-jpg-lose-quality',
		eyebrow: 'GUIDE',
		title: 'Does Converting HIF to JPG Reduce Quality?'
	},
	{
		path: '/guides/ebay-image-file-not-supported',
		eyebrow: 'GUIDE',
		title: 'Why Does eBay Say My Image File Is Not Supported?'
	},
	{
		path: '/guides/ecommerce-product-photo-workflow-resize-convert',
		eyebrow: 'GUIDE',
		title: 'Ecommerce Product Photo Workflow: Resize & Convert in One Prompt'
	},
	{
		path: '/guides/etsy-listing-photo-size-guide',
		eyebrow: 'GUIDE',
		title: 'Etsy Listing Photo Size: The Complete Guide'
	},
	{
		path: '/guides/european-alternative-tinypng-gdpr-compliant-image-compression',
		eyebrow: 'GUIDE',
		title: 'A European Alternative to TinyPNG: Privacy-First, Zero-Retention Image Compression'
	},
	{
		path: '/guides/exif-data-risks-image-compression-2026',
		eyebrow: 'GUIDE',
		title: 'EXIF Data Risks: Strip Image Metadata for Global Privacy'
	},
	{
		path: '/guides/fetchpriority-vs-preload-lcp-image',
		eyebrow: 'GUIDE',
		title: 'Should I Use fetchpriority or rel="preload" for My LCP Image?'
	},
	{
		path: '/guides/fujifilm-hif-to-jpg',
		eyebrow: 'GUIDE',
		title: 'Fuji HIF Files Explained: How to Convert X‑T5 / X‑H2 / X100VI / X‑T50 HIF to JPEG'
	},
	{
		path: '/guides/heic-to-jpeg-or-webp-wordpress',
		eyebrow: 'GUIDE',
		title: 'Should I convert HEIC to JPEG or WebP for WordPress uploads?'
	},
	{
		path: '/guides/heic-to-pdf-iphone-photos',
		eyebrow: 'GUIDE',
		title: 'How to Convert iPhone Photos (HEIC) to PDF'
	},
	{
		path: '/guides/heif-to-jpeg-workflow-photographers-guide',
		eyebrow: 'GUIDE',
		title: 'HIF/HEIF to JPEG for Professional Photographers: A Privacy-First Workflow Guide'
	},
	{
		path: '/guides/heif-to-jpg-complete-guide',
		eyebrow: 'GUIDE',
		title: 'HEIF to JPG: The Complete Conversion Guide'
	},
	{
		path: '/guides/hif-to-jpg-canon-sony-fujifilm',
		eyebrow: 'GUIDE',
		title: 'HIF to JPG: Convert Canon, Sony & Fujifilm Photos to Shareable JPEGs'
	},
	{
		path: '/guides/history-image-compression-2026',
		eyebrow: 'GUIDE',
		title: 'The History of Image Compression: From BMP to AVIF & Jpegli (2026 Guide)'
	},
	{
		path: '/guides/how-the-mochify-mcp-server-works',
		eyebrow: 'GUIDE',
		title: 'How the Mochify MCP Server Works: Hosted vs Local, with Worked Examples'
	},
	{
		path: '/guides/image-compression-claude-code-cli-mcp',
		eyebrow: 'GUIDE',
		title: 'Image Compression Inside Claude Code: The Mochify CLI + MCP Guide'
	},
	{
		path: '/guides/is-jpeg-xl-ready-for-shopify-product-images',
		eyebrow: 'GUIDE',
		title: 'Is JPEG XL Ready for Shopify Product Images in 2026?'
	},
	{
		path: '/guides/is-reselling-worth-it',
		eyebrow: 'GUIDE',
		title: 'Is Reselling Worth It in 2026? The Honest Math'
	},
	{
		path: '/guides/jpeg-in-2026-jpegli',
		eyebrow: 'GUIDE',
		title: 'Jpegli vs MozJPEG: Which JPEG Encoder to Use in 2026'
	},
	{
		path: '/guides/jpegli-shopify-product-images',
		eyebrow: 'GUIDE',
		title: 'How to Use Jpegli for Shopify Product Images'
	},
	{
		path: '/guides/llm-image-token-costs',
		eyebrow: 'GUIDE',
		title: 'LLM Image Token Costs: How Many Tokens Does an Image Use?'
	},
	{
		path: '/guides/mochify-mcp-image-compression-agent-2026',
		eyebrow: 'GUIDE',
		title: 'How to Self-Host an Image Optimization API with Docker'
	},
	{
		path: '/guides/mochify-vs-tinypng',
		eyebrow: 'GUIDE',
		title: 'Mochify vs TinyPNG - An Honest 2026 Comparison'
	},
	{
		path: '/guides/convert-website-images-to-webp-and-avif',
		eyebrow: 'GUIDE',
		title: 'Convert Website Images to WebP and AVIF, and Keep Them That Way'
	},
	{
		path: '/guides/html-picture-tag',
		eyebrow: 'GUIDE',
		title: 'The HTML Picture Tag: Format Fallbacks and Art Direction'
	},
	{
		path: '/guides/css-background-image-webp-fallback',
		eyebrow: 'GUIDE',
		title: 'How to Give a CSS Background Image a WebP or AVIF Fallback'
	},
	{
		path: '/guides/remove-objects-from-photo-ai-assistant',
		eyebrow: 'GUIDE',
		title: 'How to Remove Objects From a Photo With an AI Assistant'
	},
	{
		path: '/guides/blur-faces-license-plate-ai-assistant',
		eyebrow: 'GUIDE',
		title: 'How to Blur Faces or a License Plate in a Photo, with Your AI Assistant'
	},
	{
		path: '/guides/can-chatgpt-compress-images',
		eyebrow: 'GUIDE',
		title: 'Can ChatGPT Compress a Photo? We Measured What Comes Back'
	},
	{
		path: '/guides/compress-pdf-on-mac',
		eyebrow: 'GUIDE',
		title: 'How to Compress a PDF on Mac Without Losing Quality'
	},
	{
		path: '/guides/jpeg-xl-chrome-support',
		eyebrow: 'GUIDE',
		title: 'JPEG XL Is in Chrome: What Changes for Your Images'
	},
	{
		path: '/guides/lossless-image-formats',
		eyebrow: 'GUIDE',
		title: 'Lossless Image Formats: Which to Use, and When Not To'
	},
	{
		path: '/guides/mp4-to-webm-web-video-guide',
		eyebrow: 'GUIDE',
		title: 'Convert MP4 to WebM for the Web: Smaller Files, Faster Pages, No Upload Required'
	},
	{
		path: '/guides/next-gen-image-formats-wordpress',
		eyebrow: 'GUIDE',
		title: 'Fix “Improve Image Delivery” in WordPress Without a Plugin'
	},
	{
		path: '/guides/on-device-ai-agents-image-optimization',
		eyebrow: 'GUIDE',
		title: 'On-Device AI Agents - Image and PDF Optimization for Local Workflows'
	},
	{
		path: '/guides/open-heif-files-on-windows',
		eyebrow: 'GUIDE',
		title: 'How to Open HEIF Files on Windows (or Convert Them to JPG)'
	},
	{
		path: '/guides/optimizing-hero-images',
		eyebrow: 'GUIDE',
		title: 'Hero Image Size: Dimensions, File Size and a Fast LCP'
	},
	{
		path: '/guides/photo-file-too-large-to-upload',
		eyebrow: 'GUIDE',
		title: 'Photo File Too Large to Upload? Why Free Tools Reject Camera Files'
	},
	{
		path: '/guides/product-image-requirements-marketplace-guide',
		eyebrow: 'GUIDE',
		title: 'Product Image Requirements for Every Major Marketplace'
	},
	{
		path: '/guides/preload-avif-hero-images-wordpress-lcp',
		eyebrow: 'GUIDE',
		title: 'How Do I Preload AVIF Hero Images in WordPress to Pass the LCP Threshold?'
	},
	{
		path: '/guides/privacy-image-optimization',
		eyebrow: 'GUIDE',
		title: 'Secure Your Images with Zero-Retention Optimization'
	},
	{
		path: '/guides/self-hosting-image-optimization-docker',
		eyebrow: 'GUIDE',
		title: 'Self-Host Your Own Image Optimizer: Mochify-Lite on Docker'
	},
	{
		path: '/guides/should-i-optimize-images-before-upload',
		eyebrow: 'GUIDE',
		title: 'Should I Optimize My Images Before I Upload Them?'
	},
	{
		path: '/guides/should-i-shoot-heif-or-jpeg-mirrorless-camera',
		eyebrow: 'GUIDE',
		title: 'Should I Shoot HEIF or JPEG on My Mirrorless Camera?'
	},
	{
		path: '/guides/should-my-product-images-be-avif-or-webp-in-2026',
		eyebrow: 'GUIDE',
		title: 'Should My Product Images Be AVIF or WebP in 2026?'
	},
	{
		path: '/guides/sony-hif-to-jpg',
		eyebrow: 'GUIDE',
		title: 'How Do I Convert Sony HIF Files to JPG?'
	},
	{
		path: '/guides/svg-conversion-guide-vector-vs-raster',
		eyebrow: 'GUIDE',
		title: 'SVG Conversion Guide: When to Keep Vector and When to Rasterize'
	},
	{
		path: '/guides/top-5-secure-image-compressors-2026',
		eyebrow: 'GUIDE',
		title: 'Top 5 Secure Image Compressors - Privacy & Performance Comparison (2026)'
	},
	{
		path: '/guides/agent-built-website-image-optimization',
		eyebrow: 'GUIDE',
		title: 'Your AI Agent Built Your Website: Make Its Images Fast'
	},
	{
		path: '/guides/vinted-background-removal-rules',
		eyebrow: 'GUIDE',
		title: 'Vinted Photo Backgrounds: What the Rules Allow'
	},
	{
		path: '/guides/vinted-photos-that-sell',
		eyebrow: 'GUIDE',
		title: 'How to Take Vinted Photos That Sell'
	},
	{
		path: '/guides/what-automatic-image-optimization-actually-does',
		eyebrow: 'GUIDE',
		title: 'What Automatic Image Optimization Actually Does'
	},
	{
		path: '/guides/what-image-format-should-i-use-for-product-photos',
		eyebrow: 'GUIDE',
		title: 'What Image Format Should I Use for Product Photos?'
	},
	{
		path: '/guides/batch-crop-photos-to-square',
		eyebrow: 'GUIDE',
		title: 'How to Batch Crop Images to Square'
	},
	{
		path: '/guides/save-image-as-type-alternative',
		eyebrow: 'GUIDE',
		title: 'Save Image as Type Is Gone: How to Replace It Safely'
	},
	{
		path: '/guides/reduce-photo-file-size-iphone',
		eyebrow: 'GUIDE',
		title: 'How to Reduce Photo File Size on iPhone'
	},
	{
		path: '/guides/save-webp-as-jpg-chrome',
		eyebrow: 'GUIDE',
		title: 'How to Save a WebP as JPG in Chrome'
	},
	{
		path: '/guides/webp-avif-transparency',
		eyebrow: 'GUIDE',
		title: 'Do WebP and AVIF Support Transparency?'
	},
	{
		path: '/guides/does-jpeg-support-hdr',
		eyebrow: 'GUIDE',
		title: 'Does JPEG Support HDR?'
	},
	{
		path: '/guides/how-to-make-any-photo-ultra-hdr',
		eyebrow: 'GUIDE',
		title: 'How to Make Any Photo Ultra HDR'
	},
	{
		path: '/guides/why-hdr-photos-look-flat-when-shared',
		eyebrow: 'GUIDE',
		title: 'Why HDR Photos Look Flat When You Share Them'
	},
	{
		path: '/guides/what-is-a-hif-file',
		eyebrow: 'GUIDE',
		title: 'What Is a HIF File? (And How to Open One)'
	},
	{
		path: '/guides/what-is-a-jxl-file',
		eyebrow: 'GUIDE',
		title: 'What Is a JXL File? How to Open, Convert, and Share JPEG XL'
	},
	{
		path: '/guides/remove-metadata-from-photo',
		eyebrow: 'GUIDE',
		title: 'Remove Metadata From a Photo: Windows, Mac, iPhone, Android'
	},
	{
		path: '/guides/what-is-a-jfif-file',
		eyebrow: 'GUIDE',
		title: 'What Is a JFIF File? Why Windows Saves .jfif and the Fix'
	},
	{
		path: '/guides/what-is-a-webp-file',
		eyebrow: 'GUIDE',
		title: 'What Is a WebP File? (And How to Open One)'
	},
	{
		path: '/guides/what-is-an-avif-file',
		eyebrow: 'GUIDE',
		title: 'What Is an AVIF File? (And How to Open One)'
	},
	{
		path: '/guides/what-should-i-use-in-2026-webp-avif-or-jpeg-xl',
		eyebrow: 'GUIDE',
		title: 'What Should I Use in 2026: WebP, AVIF, or JPEG XL?'
	},
	{
		path: '/guides/why-we-relaxed-zero-retention-for-mcp',
		eyebrow: 'GUIDE',
		title: 'Why We Relaxed Our Zero-Retention Policy for MCP Server Compressions'
	},
	{
		path: '/guides/extract-images-from-pdf-agent-workflows',
		eyebrow: 'GUIDE',
		title: 'Extract Images from PDF in AI Agent Workflows - Split & Convert'
	},
	{
		path: '/heic-to-jpeg',
		eyebrow: 'CONVERTER',
		title: 'HEIC to JPG Converter',
		alt: 'Mochify HEIC to JPG converter'
	},
	{
		path: '/jpg-to-jpegxl',
		eyebrow: 'CONVERTER',
		title: 'JPG to JXL Converter',
		alt: 'Mochify JPG to JXL converter'
	},
	{ path: '/pricing', eyebrow: 'MOCHIFY', title: 'Simple, Honest Pricing' },
	{
		path: '/solutions',
		eyebrow: 'TOOLS',
		title: 'Free Image Converters and Tools',
		alt: 'Mochify image converters and tools'
	},
	{
		path: '/solutions/bulk-ai-square-cropper',
		eyebrow: 'TOOL',
		title: 'Bulk Square Crop - Crop Images to Square',
		alt: 'Mochify bulk square image cropper'
	},
	{
		path: '/solutions/compress-product-photos',
		eyebrow: 'TOOL',
		title: 'Product Image Compressor for Shopify - Free Online',
		alt: 'Mochify product image compressor'
	},
	{
		path: '/solutions/enlarge-product-photos',
		eyebrow: 'TOOL',
		title: 'Enlarge Product Photos up to 2x - Free',
		alt: 'Mochify product photo enlarger'
	},
	{
		path: '/solutions/remove-jpeg-artifacts',
		eyebrow: 'TOOL',
		title: 'Remove JPEG Artifacts Online - Free, No Signup',
		alt: 'Mochify JPEG artifact remover'
	},
	{
		path: '/solutions/youtube-thumbnail-resizer',
		eyebrow: 'TOOL',
		title: 'YouTube Thumbnail Resizer - Free 4K 16:9 Crop',
		alt: 'Mochify YouTube thumbnail resizer'
	},
	{
		path: '/solutions/ebay-image-converter',
		eyebrow: 'TOOL',
		title: 'eBay Image Resizer and Converter - 1600px JPEG',
		alt: 'Mochify eBay image resizer and converter'
	},
	{
		path: '/solutions/heif-to-pdf',
		eyebrow: 'TOOL',
		title: 'HEIC and HEIF to PDF Converter',
		alt: 'Mochify HEIC and HEIF to PDF converter'
	},
	{
		path: '/solutions/heif-to-jpg',
		eyebrow: 'TOOL',
		title: 'HEIF to JPG - Convert .heif, .heic and .hif Files',
		alt: 'Mochify HEIF to JPG converter'
	},
	{ path: '/solutions/hif-to-avif', eyebrow: 'TOOL', title: 'Convert HIF to AVIF (Fuji/Canon)' },
	{ path: '/solutions/hif-to-jpg', eyebrow: 'TOOL', title: 'Convert HIF to JPG (Fuji/Canon)' },
	{
		path: '/solutions/jxl-to-pdf',
		eyebrow: 'TOOL',
		title: 'JXL to PDF Converter',
		alt: 'Mochify JXL to PDF converter'
	},
	{
		path: '/solutions/extract-audio-from-video',
		eyebrow: 'TOOL',
		title: 'Extract Audio from Video - Free Video to MP3'
	},
	{
		path: '/solutions/mov-to-mp3',
		eyebrow: 'TOOL',
		title: 'MOV to MP3 Converter - Free, No Upload'
	},
	{
		path: '/solutions/mov-to-mp4',
		eyebrow: 'TOOL',
		title: 'MOV to MP4 - Free & Private In-Browser Converter'
	},
	{
		path: '/solutions/mp4-to-webm',
		eyebrow: 'TOOL',
		title: 'MP4 to WebM - Free & Private In-Browser Converter'
	},
	{
		path: '/solutions/webm-to-mp4',
		eyebrow: 'TOOL',
		title: 'WebM to MP4 - Free & Private In-Browser Converter'
	},
	{
		path: '/solutions/webp-to-jpg',
		eyebrow: 'TOOL',
		title: 'WebP to JPG Converter',
		alt: 'Mochify WebP to JPG converter'
	},
	{
		path: '/solutions/webp-to-png',
		eyebrow: 'TOOL',
		title: 'WebP to PNG Converter - Transparency Kept',
		alt: 'Mochify WebP to PNG converter'
	},
	{
		path: '/solutions/jfif-to-jpg',
		eyebrow: 'TOOL',
		title: 'JFIF to JPG Converter',
		alt: 'Mochify JFIF to JPG converter'
	},
	{
		path: '/solutions/jfif-to-pdf',
		eyebrow: 'TOOL',
		title: 'JFIF to PDF Converter - Combine JFIF Images Into One PDF',
		alt: 'Mochify JFIF to PDF converter'
	},
	{
		path: '/solutions/jfif-to-png',
		eyebrow: 'TOOL',
		title: 'JFIF to PNG Converter - Lossless',
		alt: 'Mochify JFIF to PNG converter'
	},
	{
		path: '/solutions/jxl-to-jpg',
		eyebrow: 'TOOL',
		title: 'JXL to JPG Converter',
		alt: 'Mochify JXL to JPG converter'
	},
	{
		path: '/solutions/jpegli-compressor',
		eyebrow: 'TOOL',
		title: 'Compress JPEG with jpegli',
		alt: 'Mochify jpegli JPEG compressor'
	},
	{
		path: '/solutions/png-to-jxl',
		eyebrow: 'TOOL',
		title: 'PNG to JXL Converter',
		alt: 'Mochify PNG to JXL converter'
	},
	{
		path: '/solutions/remove-background-avif',
		eyebrow: 'TOOL',
		title: 'AVIF Background Remover - Transparent AVIF in One Step',
		alt: 'Mochify AVIF background remover'
	},
	{
		path: '/solutions/remove-background-webp',
		eyebrow: 'TOOL',
		title: 'WebP Background Remover - Transparent WebP in One Step',
		alt: 'Mochify WebP background remover'
	},
	{
		path: '/solutions/sdr-to-hdr',
		eyebrow: 'TOOL',
		title: 'SDR to HDR Photo Converter - Ultra HDR JPEG',
		alt: 'Side-by-side of the same sunlit lobby photo as standard JPEG and Ultra HDR JPEG'
	},
	{
		path: '/solutions/svg-to-avif',
		eyebrow: 'TOOL',
		title: 'Convert SVG to AVIF - Free, Private & Instant'
	},
	{
		path: '/solutions/svg-to-jxl',
		eyebrow: 'TOOL',
		title: 'Convert SVG to JPEG XL (JXL) - Free, Private & Instant'
	},
	{
		path: '/solutions/svg-to-png',
		eyebrow: 'TOOL',
		title: 'SVG to PNG Converter - Free, Keeps Transparency'
	},
	{
		path: '/solutions/svg-to-jpg',
		eyebrow: 'TOOL',
		title: 'SVG to JPG Converter - Free, Any Size'
	},
	{
		path: '/solutions/reduce-image-size-in-kb',
		eyebrow: 'TOOL',
		title: 'Reduce Image Size in KB - Free'
	},
	{
		path: '/solutions/compress-image-to-20kb',
		eyebrow: 'TOOL',
		title: 'Compress Image to 20KB - Free'
	},
	{
		path: '/solutions/compress-image-to-50kb',
		eyebrow: 'TOOL',
		title: 'Compress Image to 50KB - Free'
	},
	{
		path: '/solutions/compress-image-to-100kb',
		eyebrow: 'TOOL',
		title: 'Compress Image to 100KB - Free'
	},
	{
		path: '/solutions/compress-image-to-200kb',
		eyebrow: 'TOOL',
		title: 'Compress Image to 200KB - Free'
	},
	{
		path: '/solutions/exif-viewer',
		eyebrow: 'TOOL',
		title: 'EXIF Viewer - Photo Metadata Viewer, Free Online'
	},
	{
		path: '/solutions/exif-remover',
		eyebrow: 'TOOL',
		title: 'EXIF Remover - Photo Metadata Remover, No Upload'
	},
	{
		path: '/solutions/svg-to-webp',
		eyebrow: 'TOOL',
		title: 'Convert SVG to WebP - Free, Private & Instant'
	},
	{
		path: '/solutions/compress-pdf',
		eyebrow: 'TOOL',
		title: 'Compress PDF - Free PDF Compressor, No Signup'
	},
	{
		path: '/solutions/pdf-metadata-remover',
		eyebrow: 'TOOL',
		title: 'PDF Metadata Remover - Free Online, No Upload'
	},
	{
		path: '/solutions/extract-images-from-pdf',
		eyebrow: 'TOOL',
		title: 'Extract Images from PDF Online - Free, No Signup',
		alt: 'Mochify PDF image extractor'
	},
	{
		path: '/solutions/webp-to-pdf',
		eyebrow: 'TOOL',
		title: 'WebP to PDF Converter - Combine WebP Images Into One PDF',
		alt: 'Mochify WebP to PDF converter'
	},
	{ path: '/sustainability', eyebrow: 'MOCHIFY', title: 'Sustainability' },
	{
		path: '/v2launch',
		eyebrow: 'MOCHIFY',
		title: 'Image, video & PDF compression for AI-native workflows'
	},
	{
		path: '/vinted-seller',
		eyebrow: 'FOR SELLERS',
		title: 'Better Vinted Photos. More Likes. Faster Sales.'
	}
];

const ORIGIN = 'https://mochify.app';

/**
 * Filename stem for a route's card, e.g. '/guides/foo' -> 'guides-foo', '/' -> 'home'.
 * @param {string} path
 */
export function slugFor(path) {
	if (path === '/') return 'home';
	return path.replace(/^\/+/, '').replace(/\/+$/, '').replace(/\//g, '-');
}

const byPath = new Map(cards.map((c) => [c.path, c]));

/**
 * Absolute OG image URL for a route. Pages with a bespoke card get their own
 * PNG; everything else gets the generic default card.
 * @param {string} pathname
 */
export function ogImageFor(pathname) {
	const clean = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
	const card = byPath.get(clean);
	if (card?.image) return `${ORIGIN}${card.image}`;
	return card ? `${ORIGIN}/og/${slugFor(clean)}.png` : `${ORIGIN}/og/default.png`;
}

/**
 * Pixel size of a route's OG image: 1200x630 for generated cards, or the
 * entry's own size when it supplies an `image`.
 * @param {string} pathname
 */
export function ogSizeFor(pathname) {
	const clean = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
	const card = byPath.get(clean);
	return card?.image ? { width: card.width, height: card.height } : { width: 1200, height: 630 };
}

/**
 * Alt text for a route's OG image. Falls back to 'Mochify' for cards that
 * don't set a bespoke `alt` (matches the pre-existing default in the root
 * layout's og:image:alt meta tag).
 * @param {string} pathname
 */
export function ogAltFor(pathname) {
	const clean = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
	return byPath.get(clean)?.alt ?? 'Mochify';
}
