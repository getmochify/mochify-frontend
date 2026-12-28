<script lang="ts">
	import VideoConvert from '$lib/components/VideoConvert.svelte';
	import FaqAccordion from '$lib/components/FaqAccordion.svelte';
	import { faqSchema, type FaqItem } from '$lib/faq';

	const metaDescription =
		'Free MOV to MP3 converter for iPhone, Mac and camera videos. Runs in your browser, up to 10 files at once. No signup, and nothing is uploaded.';

	const faqs: FaqItem[] = [
		{
			q: 'Is this MOV to MP3 converter free?',
			a: 'Yes, with no account. It runs on your own device, so it does not use any of your monthly image allowance.'
		},
		{
			q: 'Is my MOV file uploaded?',
			a: 'No. Your browser reads the file from your device, makes the MP3 in the tab and saves it to your downloads. The video and its sound are never sent to Mochify or anyone else.'
		},
		{
			q: 'How do I convert a MOV to MP3 on an iPhone?',
			a: 'Open this page in Safari, tap the box and choose the video. Pick a quality and tap Convert to MP3. The file is saved to your downloads, which you can open in the Files app. You need Safari 26 or later, which comes with iOS 26.'
		},
		{
			q: 'Can I convert a ProRes MOV?',
			a: 'Yes. Only the sound is read, so a picture format your browser cannot play does not matter. ProRes and HEVC MOV files both work.'
		},
		{
			q: 'Will I lose quality?',
			a: 'A little, because MP3 is a lossy format and the sound has to be encoded again. At 192 kbps or above most people will not hear a difference. To keep the original sound exactly, copy it out as an M4A with FFmpeg, as shown above.'
		},
		{
			q: 'Can I convert several MOV files at once?',
			a: 'Yes, up to 10 at a time. They are converted one after another, and each MP3 downloads as soon as it is ready.'
		},
		{
			q: 'My MOV has more than one audio track. Which one do I get?',
			a: 'The first one. An MP3 holds a single track, so the others are left out.'
		},
		{
			q: "Why does it say my browser can't read the sound?",
			a: 'The file uses an audio format your browser has no decoder for. Apple Lossless (ALAC) sound can do this in Chrome. FFmpeg, above, can convert it.'
		},
		{
			q: 'Is there a file size or length limit?',
			a: 'There is no fixed cap. Very long videos need more memory, so a desktop or laptop handles them best.'
		}
	];

	const softwareLd = {
		'@context': 'https://schema.org',
		'@type': 'SoftwareApplication',
		name: 'MOV to MP3 Converter',
		description: metaDescription,
		url: 'https://mochify.app/solutions/mov-to-mp3',
		applicationCategory: 'MultimediaApplication',
		operatingSystem: 'Web',
		offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
		provider: { '@type': 'Organization', name: 'Mochify', url: 'https://mochify.app' }
	};

	const faqLd = {
		'@context': 'https://schema.org',
		'@type': 'FAQPage',
		mainEntity: faqSchema(faqs)
	};
</script>

<svelte:head>
	<title>MOV to MP3 Converter - Free, No Upload | Mochify</title>
	<meta name="description" content={metaDescription} />
	<meta property="og:description" content={metaDescription} />
	<meta name="twitter:description" content={metaDescription} />

	{@html `<script type="application/ld+json">${JSON.stringify(softwareLd)}<\/script>`}
	{@html `<script type="application/ld+json">${JSON.stringify(faqLd)}<\/script>`}
</svelte:head>

<div class="relative mx-auto w-full max-w-5xl flex-grow px-4 pt-7 pb-12 sm:px-6 lg:px-8">
	<div class="mb-12 space-y-6 text-center">
		<div class="flex flex-wrap justify-center gap-3">
			<span
				class="deep-chip-violet inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold tracking-wide uppercase"
			>
				<svg
					class="h-4 w-4"
					fill="none"
					stroke="currentColor"
					viewBox="0 0 24 24"
					stroke-width="2.5"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z"
					/>
				</svg>
				MOV to MP3
			</span>
			<span
				class="deep-chip-green inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold tracking-wide uppercase"
			>
				<svg
					class="h-4 w-4"
					fill="none"
					stroke="currentColor"
					viewBox="0 0 24 24"
					stroke-width="2.5"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
					/>
				</svg>
				100% In-Browser
			</span>
			<span
				class="deep-chip-pink inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold tracking-wide uppercase"
			>
				<svg
					class="h-4 w-4"
					fill="none"
					stroke="currentColor"
					viewBox="0 0 24 24"
					stroke-width="2.5"
				>
					<path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
				</svg>
				Nothing Uploaded
			</span>
		</div>

		<h1 class="text-4xl font-black tracking-tight text-cocoa-ink sm:text-5xl">
			MOV to
			<span
				class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent"
			>
				MP3
			</span>
			Converter
		</h1>

		<p class="mx-auto max-w-2xl text-lg leading-relaxed font-medium text-balance text-cocoa-deep">
			Turn an iPhone clip, a Mac screen recording or a camera file into an MP3 you can play
			anywhere. It is free, needs no signup and runs in your browser, so your video never leaves
			your device.
		</p>
	</div>

	<div class="mb-16">
		<VideoConvert
			output="mp3"
			formatLabel="MP3"
			accept=".mov,video/quicktime"
			audioCodec="mp3"
			audioBitrates={[
				{ kbps: 192, label: 'Standard' },
				{ kbps: 128, label: 'Smaller' },
				{ kbps: 320, label: 'Highest' }
			]}
		/>
	</div>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">How to convert MOV to MP3</h2>
		<ol class="list-decimal space-y-2 pl-6 leading-relaxed text-cocoa-deep">
			<li>
				Drop up to 10 MOV files on the box above, or click to choose them. Nothing is uploaded.
			</li>
			<li>Pick a sound quality. Standard (192 kbps) is right for most videos.</li>
			<li>Each MP3 downloads as soon as it is ready, with the same name as the video.</li>
		</ol>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">On an iPhone or a Mac</h2>
		<p class="leading-relaxed text-cocoa-deep">
			MOV is the file type the iPhone camera and QuickTime use.
		</p>
		<ul class="list-disc space-y-2 pl-6 leading-relaxed text-cocoa-deep">
			<li>
				<strong class="text-cocoa-ink">iPhone:</strong> open this page in Safari, tap the box and choose
				the video from your photo library. The MP3 is saved to your downloads, in the Files app. You need
				iOS 26 or later.
			</li>
			<li>
				<strong class="text-cocoa-ink">Mac, on this page:</strong> drag the video from Finder onto the
				box. If it is in Photos, drag it to your desktop first.
			</li>
			<li>
				<strong class="text-cocoa-ink">Mac, without this page:</strong> open the video in QuickTime Player
				and choose File, Export As, Audio Only. That makes an M4A, not an MP3.
			</li>
		</ul>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">What is inside a MOV file</h2>
		<p class="leading-relaxed text-cocoa-deep">
			A MOV is a container: it holds a picture track and one or more sound tracks, each in its own
			format. Making an MP3 only uses the sound, so the picture format makes no difference.
		</p>
		<ul class="list-disc space-y-2 pl-6 leading-relaxed text-cocoa-deep">
			<li>
				<strong class="text-cocoa-ink">iPhone videos:</strong> the sound is AAC, whether the picture is
				HEVC or H.264.
			</li>
			<li>
				<strong class="text-cocoa-ink">Camera files and editing exports:</strong> often uncompressed sound
				(PCM). These work too, including ProRes files, which our MOV to MP4 page cannot convert.
			</li>
			<li>
				<strong class="text-cocoa-ink">Several sound tracks:</strong> the MP3 holds the first one.
			</li>
			<li>
				<strong class="text-cocoa-ink">No sound track:</strong> some time-lapse and screen recordings
				are silent. The page tells you there is nothing to extract.
			</li>
		</ul>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">How big will the MP3 be?</h2>
		<p class="leading-relaxed text-cocoa-deep">
			The size depends on the length and the quality you pick, not on the size of the video.
		</p>
		<div class="overflow-x-auto rounded-2xl border border-pink-100 shadow-sm">
			<table class="w-full border-collapse text-base">
				<thead>
					<tr class="bg-mochi-blush text-left">
						<th class="px-5 py-3 font-black text-cocoa-ink">Length</th><th
							class="px-5 py-3 font-black text-cocoa-ink"
						>
							128 kbps
						</th><th class="px-5 py-3 font-black text-cocoa-ink">192 kbps</th><th
							class="px-5 py-3 font-black text-cocoa-ink"
						>
							320 kbps
						</th>
					</tr>
				</thead><tbody>
					<tr class="border-t border-pink-50 bg-white">
						<td class="px-5 py-3 text-cocoa-deep">1 minute</td><td
							class="px-5 py-3 text-cocoa-deep"
						>
							1 MB
						</td><td class="px-5 py-3 text-cocoa-deep">1.4 MB</td><td
							class="px-5 py-3 text-cocoa-deep"
						>
							2.4 MB
						</td>
					</tr><tr class="border-t border-pink-50 bg-white">
						<td class="px-5 py-3 text-cocoa-deep">10 minutes</td><td
							class="px-5 py-3 text-cocoa-deep"
						>
							10 MB
						</td><td class="px-5 py-3 text-cocoa-deep">14 MB</td><td
							class="px-5 py-3 text-cocoa-deep"
						>
							24 MB
						</td>
					</tr><tr class="border-t border-pink-50 bg-white">
						<td class="px-5 py-3 text-cocoa-deep">1 hour</td><td class="px-5 py-3 text-cocoa-deep">
							58 MB
						</td><td class="px-5 py-3 text-cocoa-deep">86 MB</td><td
							class="px-5 py-3 text-cocoa-deep"
						>
							144 MB
						</td>
					</tr>
				</tbody>
			</table>
		</div>
		<p class="leading-relaxed text-cocoa-deep">
			Use 128 kbps for speech, 192 kbps for music and most other clips. 320 kbps cannot add detail
			the video never had.
		</p>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">MP3 or M4A?</h2>
		<p class="leading-relaxed text-cocoa-deep">
			Pick MP3 when the file has to play anywhere: older car stereos, music players, editing
			software and upload forms all take it. Pick M4A when you want the sound exactly as it was
			recorded. An iPhone video already holds AAC, and an M4A can carry that without encoding it
			again. This page makes MP3s; for an M4A, use QuickTime Player or the FFmpeg command below.
		</p>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">Converting MOV to MP3 without this page</h2>
		<ul class="list-disc space-y-2 pl-6 leading-relaxed text-cocoa-deep">
			<li>
				<strong class="text-cocoa-ink">FFmpeg</strong> (free, Windows, Mac and Linux):
				<code class="rounded bg-mochi-blush px-1.5 py-px text-sm text-mochi-pink-ink">
					ffmpeg -i input.mov -vn -c:a libmp3lame -b:a 192k output.mp3
				</code>
			</li>
			<li>
				<strong class="text-cocoa-ink">FFmpeg, with no quality loss:</strong> if the sound is AAC,
				<code class="rounded bg-mochi-blush px-1.5 py-px text-sm text-mochi-pink-ink">
					ffmpeg -i input.mov -vn -c:a copy output.m4a
				</code> copies it out untouched.
			</li>
			<li>
				<strong class="text-cocoa-ink">VLC</strong> (free, Windows, Mac and Linux): use Convert / Save,
				called Convert / Stream on a Mac, and choose the MP3 audio profile.
			</li>
		</ul>
		<p class="leading-relaxed text-cocoa-deep">
			Have an MP4, WebM or MKV instead? <a
				href="/solutions/extract-audio-from-video"
				class="font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
			>
				Extract audio from any video
			</a>
			takes those. To keep the picture, use the
			<a
				href="/solutions/mov-to-mp4"
				class="font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
			>
				MOV to MP4 converter
			</a>.
		</p>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">Which browsers work</h2>
		<p class="leading-relaxed text-cocoa-deep">
			Current desktop Chrome and Edge, Safari 26 and later, and Firefox 130 and later on desktop.
			Firefox on Android does not. If your browser cannot read the sound in a file, the page says so
			instead of failing silently.
		</p>
	</section>

	<section class="mx-auto mt-16 max-w-4xl">
		<h2 class="mb-4 text-2xl font-bold text-cocoa-ink">Frequently asked questions</h2>
		<FaqAccordion {faqs} />
	</section>

	<!-- Also available -->
	<section class="mx-auto mt-16 max-w-4xl">
		<p class="mb-4 text-xs font-black tracking-widest text-cocoa-milk uppercase">Also available</p>
		<div class="grid gap-4 sm:grid-cols-2">
			<a
				href="/solutions/extract-audio-from-video"
				class="group flex items-center gap-4 rounded-2xl border border-pink-50 bg-white px-5 py-4 no-underline shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
			>
				<span class="deep-tile flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl">
					<svg
						aria-hidden="true"
						class="h-[18px] w-[18px] text-white"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
						stroke-width="2"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z"
						/>
					</svg>
				</span>
				<div>
					<p
						class="mb-0.5 text-sm font-black text-cocoa-ink transition-colors group-hover:text-mochi-pink"
					>
						Extract Audio from Video →
					</p>
					<p class="text-xs text-cocoa-milk">MP4, WebM and MKV to MP3 as well</p>
				</div>
			</a>
			<a
				href="/solutions/mov-to-mp4"
				class="group flex items-center gap-4 rounded-2xl border border-pink-50 bg-white px-5 py-4 no-underline shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
			>
				<span class="deep-tile flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl">
					<svg
						aria-hidden="true"
						class="h-[18px] w-[18px] text-white"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
						stroke-width="2"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z"
						/>
					</svg>
				</span>
				<div>
					<p
						class="mb-0.5 text-sm font-black text-cocoa-ink transition-colors group-hover:text-mochi-pink"
					>
						MOV to MP4 →
					</p>
					<p class="text-xs text-cocoa-milk">iPhone videos that play anywhere</p>
				</div>
			</a>
			<a
				href="/solutions"
				class="group flex items-center gap-4 rounded-2xl border border-pink-50 bg-white px-5 py-4 no-underline shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
			>
				<span class="deep-tile flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl">
					<svg
						aria-hidden="true"
						class="h-[18px] w-[18px] text-white"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
						stroke-width="2"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
						/>
					</svg>
				</span>
				<div>
					<p
						class="mb-0.5 text-sm font-black text-cocoa-ink transition-colors group-hover:text-mochi-pink"
					>
						All tools →
					</p>
					<p class="text-xs text-cocoa-milk">Browse every image and video converter</p>
				</div>
			</a>
		</div>
	</section>
</div>
