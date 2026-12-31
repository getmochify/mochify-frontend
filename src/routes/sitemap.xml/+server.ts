import { execFileSync } from 'child_process';

export const prerender = true;

const today = () => new Date().toISOString().split('T')[0];

// Last modified = the file's last git commit date, NOT its filesystem mtime.
// On CI a fresh `git clone` resets every file's mtime to checkout time, which
// would stamp every URL with lastmod = deploy date on every deploy. Bing (and
// Google) distrust sitemaps where everything "changed" at once and start
// ignoring lastmod entirely. The commit date is stable across deploys.
function lastmod(urlPath: string): string {
	const routeDir = urlPath === '' ? '.' : urlPath.slice(1);
	try {
		const file = `src/routes/${routeDir}/+page.svelte`;
		const date = execFileSync('git', ['log', '-1', '--format=%cs', '--', file], {
			encoding: 'utf8'
		}).trim();
		return date || today();
	} catch (e) {
		console.error('[sitemap] git lastmod failed for', urlPath, '-', (e as Error).message);
		return today();
	}
}

export async function GET() {
	const site = 'https://mochify.app';
	const pages = [
		'',
		'/flow',
		'/fr/flow',
		'/es/flow',
		'/ja/flow',
		'/pt-br/flow',
		'/heic-to-jpeg',
		'/avif-to-jpg',
		'/jpg-to-jpegxl',
		'/avif-to-jpegxl',
		'/solutions',
		'/solutions/hif-to-avif',
		'/solutions/ebay-image-converter',
		'/solutions/compress-product-photos',
		'/solutions/enlarge-product-photos',
		'/solutions/remove-jpeg-artifacts',
		'/solutions/youtube-thumbnail-resizer',
		'/solutions/hif-to-jpg',
		'/solutions/heif-to-jpg',
		'/solutions/svg-to-webp',
		'/solutions/svg-to-avif',
		'/solutions/svg-to-jxl',
		'/solutions/svg-to-png',
		'/solutions/svg-to-jpg',
		'/solutions/png-to-jxl',
		'/solutions/jpegli-compressor',
		'/solutions/jxl-to-jpg',
		'/solutions/webp-to-jpg',
		'/solutions/webp-to-png',
		'/solutions/jfif-to-jpg',
		'/solutions/jfif-to-png',
		'/solutions/remove-background-webp',
		'/solutions/remove-background-avif',
		'/solutions/webp-to-pdf',
		'/solutions/compress-pdf',
		'/solutions/extract-images-from-pdf',
		'/solutions/pdf-metadata-remover',
		'/solutions/jxl-to-pdf',
		'/solutions/heif-to-pdf',
		'/solutions/reduce-image-size-in-kb',
		'/solutions/compress-image-to-20kb',
		'/solutions/compress-image-to-50kb',
		'/solutions/compress-image-to-100kb',
		'/solutions/compress-image-to-200kb',
		'/solutions/exif-viewer',
		'/solutions/exif-remover',
		'/solutions/jfif-to-pdf',
		'/solutions/bulk-ai-square-cropper',
		'/solutions/mov-to-mp4',
		'/solutions/mov-to-mp3',
		'/solutions/mp4-to-webm',
		'/solutions/webm-to-mp4',
		'/solutions/extract-audio-from-video',
		'/chrome-extension',
		'/mcp',
		'/solutions/sdr-to-hdr',
		'/guides',
		'/guides/enlarge-photo-without-losing-quality',
		'/guides/should-you-blur-product-photo-background',
		'/guides/convert-website-images-to-webp-and-avif',
		'/guides/html-picture-tag',
		'/guides/css-background-image-webp-fallback',
		'/guides/remove-objects-from-photo-ai-assistant',
		'/guides/blur-faces-license-plate-ai-assistant',
		'/guides/can-chatgpt-compress-images',
		'/guides/compress-pdf-on-mac',
		'/guides/jpeg-xl-chrome-support',
		'/guides/reduce-photo-file-size-iphone',
		'/guides/save-image-as-type-alternative',
		'/guides/lossless-image-formats',
		'/guides/batch-crop-photos-to-square',
		'/guides/save-webp-as-jpg-chrome',
		'/guides/webp-avif-transparency',
		'/guides/how-to-make-any-photo-ultra-hdr',
		'/guides/does-jpeg-support-hdr',
		'/guides/why-did-my-upload-fail',
		'/guides/jxl-vs-png-for-screenshots',
		'/guides/bring-your-own-bucket-s3-r2',
		'/guides/why-hdr-photos-look-flat-when-shared',
		'/guides/what-automatic-image-optimization-actually-does',
		'/guides/can-wordpress-7-1-optimize-images-without-a-plugin',
		'/guides/open-heif-files-on-windows',
		'/guides/should-my-product-images-be-avif-or-webp-in-2026',
		'/guides/what-is-a-jxl-file',
		'/guides/does-stripping-exif-data-improve-wordpress-image-seo',
		'/guides/can-safari-open-heic-images',
		'/guides/fujifilm-hif-to-jpg',
		'/guides/hif-to-jpg-canon-sony-fujifilm',
		'/guides/does-hif-to-jpg-lose-quality',
		'/guides/what-is-a-hif-file',
		'/guides/what-is-an-avif-file',
		'/guides/what-is-a-webp-file',
		'/guides/sony-hif-to-jpg',
		'/guides/privacy-image-optimization',
		'/guides/2026-guide-next-gen-formats',
		'/guides/european-alternative-tinypng-gdpr-compliant-image-compression',
		'/guides/next-gen-image-formats-wordpress',
		'/guides/jpeg-in-2026-jpegli',
		'/guides/exif-data-risks-image-compression-2026',
		'/guides/history-image-compression-2026',
		'/guides/top-5-secure-image-compressors-2026',
		'/guides/self-hosting-image-optimization-docker',
		'/guides/optimizing-hero-images',
		'/guides/ai-image-compression-natural-language-2026',
		'/guides/mochify-mcp-image-compression-agent-2026',
		'/guides/how-the-mochify-mcp-server-works',
		'/guides/on-device-ai-agents-image-optimization',
		'/guides/ai-image-compression-conversion',
		'/guides/llm-image-token-costs',
		'/guides/extract-images-from-pdf-agent-workflows',
		'/guides/jpegli-shopify-product-images',
		'/guides/preload-avif-hero-images-wordpress-lcp',
		'/guides/chrome-145-jpeg-xl-default',
		'/guides/what-should-i-use-in-2026-webp-avif-or-jpeg-xl',
		'/guides/should-i-optimize-images-before-upload',
		'/guides/is-jpeg-xl-ready-for-shopify-product-images',
		'/guides/heif-to-jpeg-workflow-photographers-guide',
		'/guides/should-i-shoot-heif-or-jpeg-mirrorless-camera',
		'/guides/does-heif-heic-work-with-client-galleries',
		'/guides/ai-agent-workflow-automation-photographers',
		'/guides/svg-conversion-guide-vector-vs-raster',
		'/guides/do-journaling-apps-compress-images',
		'/guides/what-image-format-should-i-use-for-product-photos',
		'/guides/ecommerce-product-photo-workflow-resize-convert',
		'/guides/why-we-relaxed-zero-retention-for-mcp',
		'/guides/converting-images-to-jpeg-xl',
		'/guides/mp4-to-webm-web-video-guide',
		'/guides/heic-to-pdf-iphone-photos',
		'/guides/heic-to-jpeg-or-webp-wordpress',
		'/guides/ebay-image-file-not-supported',
		'/guides/fetchpriority-vs-preload-lcp-image',
		'/guides/do-marketplace-product-images-need-to-be-square',
		'/guides/compress-optimize-ai-generated-images',
		'/guides/avif-to-jpg',
		'/guides/heif-to-jpg-complete-guide',
		'/guides/image-compression-claude-code-cli-mcp',
		'/guides/vinted-photos-that-sell',
		'/guides/vinted-background-removal-rules',
		'/guides/agent-built-website-image-optimization',
		'/guides/what-is-a-jfif-file',
		'/guides/remove-metadata-from-photo',
		'/guides/mochify-vs-tinypng',
		'/guides/is-reselling-worth-it',
		'/guides/photo-file-too-large-to-upload',
		'/guides/etsy-listing-photo-size-guide',
		'/guides/cross-listing-marketplace-photo-requirements',
		'/guides/product-image-requirements-marketplace-guide',
		'/pricing',
		'/fr/pricing',
		'/es/pricing',
		'/ja/pricing',
		'/pt-br/pricing',
		'/terms',
		'/privacy',
		'/service-terms',
		'/about',
		'/docs',
		'/comparison',
		'/architecture',
		'/ebay-seller',
		'/vinted-seller',
		'/contact',
		'/sustainability'
	];

	const urlRows = pages
		.map(
			(page) => `
  <url>
    <loc>${site}${page}</loc>
    <lastmod>${lastmod(page)}</lastmod>
  </url>`
		)
		.join('');

	const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urlRows}\n</urlset>`;

	return new Response(sitemap.trim(), {
		headers: {
			'Content-Type': 'application/xml',
			'Cache-Control': 'max-age=0, s-maxage=3600'
		}
	});
}
