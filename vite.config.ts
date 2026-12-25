import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
	// Stamped into /llms-full.txt, which states the date its facts were built
	// from. Resolved at build so it is a real deploy date rather than whenever a
	// worker isolate happened to start.
	define: {
		__BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10))
	},
	// The video worker code-splits (lazy mediabunny import), which iife
	// workers cannot do. Module workers match the WebCodecs support baseline.
	worker: {
		format: 'es'
	},
	plugins: [
		tailwindcss(),
		sveltekit(),
		VitePWA({
			registerType: 'prompt',
			injectRegister: null,
			manifest: false,
			// Warn, don't fail, when a file is over maximumFileSizeToCacheInBytes
			// (set below): leaving those out of the precache is the point, and the
			// build log then lists exactly what was excluded.
			showMaximumFileSizeToCacheInBytesWarning: true,
			workbox: {
				navigateFallback: null,
				// Precache only the core shell (manifest, favicons, entry bootstrap, root
				// stylesheet and Latin variable fonts). Previously a broad `**/*.{js,…}`
				// glob precached 325 files (~6.2 MB) on every first visit, including all
				// ~170 route nodes (even `csr = false` guides), lazy libraries (posthog,
				// exifr, jxl) and single-page images. Route chunks and other immutable
				// build assets are cached on demand via runtimeCaching below instead.
				// The install icons are left out: the browser fetches them itself when
				// someone installs the app.
				globPatterns: [
					'site.webmanifest',
					'favicon.ico',
					'favicon-96x96.png',
					'register-sw.js',
					'_app/immutable/entry/*.js',
					// Workers start on demand, the zip one only after a batch has been
					// charged. An open tab must still find its own build's copy after
					// a deploy has removed it from the CDN. The heavy libraries in
					// workers/chunks/ are deliberately not matched.
					'_app/immutable/workers/*.js',
					'_app/immutable/assets/0.*.css',
					'_app/immutable/assets/*-latin-wght-normal*.woff2'
				],
				globIgnores: ['**/*latin-ext*'],
				maximumFileSizeToCacheInBytes: 400 * 1024,
				runtimeCaching: [
					{
						urlPattern: ({ url }) => url.origin === 'https://api.mochify.app',
						handler: 'NetworkOnly'
					},
					{
						urlPattern: ({ url, sameOrigin }) =>
							sameOrigin && url.pathname.startsWith('/_app/immutable/'),
						handler: 'CacheFirst',
						options: {
							cacheName: 'app-immutable',
							expiration: {
								maxEntries: 150,
								maxAgeSeconds: 30 * 24 * 60 * 60
							}
						}
					}
				]
			}
		})
	]
});
