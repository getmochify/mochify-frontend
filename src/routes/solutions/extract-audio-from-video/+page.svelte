<script lang="ts">
	import VideoConvert from '$lib/components/VideoConvert.svelte';
	import FaqAccordion from '$lib/components/FaqAccordion.svelte';
	import { faqSchema, type FaqItem } from '$lib/faq';

	const metaDescription =
		'Free video to MP3 converter that runs in your browser. Extract audio from MP4, MOV, WebM or MKV, up to 10 at once. No signup, nothing uploaded.';

	const faqs: FaqItem[] = [
		{
			q: 'Is this audio extractor free?',
			a: 'Yes, with no account. It runs on your own device, so it does not use any of your monthly image allowance.'
		},
		{
			q: 'Is my video uploaded?',
			a: 'No. Your browser reads the file from your device, makes the MP3 in the tab and saves it to your downloads. The video and its sound are never sent to Mochify or anyone else.'
		},
		{
			q: 'Which video formats can I use?',
			a: 'MP4, MOV, M4V, WebM and MKV. AVI, WMV and FLV files cannot be read in a browser; FFmpeg or VLC, above, can handle those.'
		},
		{
			q: 'Can I extract audio from a video on my iPhone?',
			a: 'Yes. Open this page in Safari, choose your video and pick a quality. The MP3 is made on your phone and saved to your downloads, and nothing is uploaded. You need Safari 26 or later, which comes with iOS 26.'
		},
		{
			q: 'Which quality should I pick?',
			a: '192 kbps suits most music and mixed sound. 128 kbps makes smaller files and is plenty for speech, such as meetings, lectures and interviews. 320 kbps is the highest an MP3 can go, and is only worth it when the video has high-quality sound to begin with.'
		},
		{
			q: 'Does extracting to MP3 lose quality?',
			a: "A little, because MP3 is a lossy format and the sound in most videos is AAC or Opus, which has to be re-encoded. At 192 kbps or above most people will not hear a difference. A higher bitrate cannot add detail that the video's sound never had."
		},
		{
			q: 'How big will the MP3 be?',
			a: 'About 1.4 MB per minute at 192 kbps, 1 MB per minute at 128 kbps and 2.4 MB per minute at 320 kbps.'
		},
		{
			q: 'Can I extract audio from several videos at once?',
			a: 'Yes, up to 10 at a time. They are processed one after another, and each MP3 downloads as soon as it is ready.'
		},
		{
			q: 'Can I paste a YouTube link?',
			a: 'No. This page works with video files that are already on your device, not links.'
		},
		{
			q: 'What happens to surround sound?',
			a: 'It is mixed down to stereo, because MP3 holds one or two channels.'
		},
		{
			q: "Why does it say my browser can't read the sound?",
			a: 'The video uses an audio format your browser has no decoder for. Dolby Digital (AC-3), common in MKV files, is the usual one. FFmpeg or VLC, above, can convert it.'
		},
		{
			q: 'Is there a file size or length limit?',
			a: 'There is no fixed cap. Very long videos need more memory, so a desktop or laptop handles them best.'
		}
	];

	const softwareLd = {
		'@context': 'https://schema.org',
		'@type': 'SoftwareApplication',
		name: 'Extract Audio from Video',
		description: metaDescription,
		url: 'https://mochify.app/solutions/extract-audio-from-video',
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
	<title>Extract Audio from Video - Free Video to MP3 | Mochify</title>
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
				Video to MP3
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
			Extract
			<span
				class="bg-gradient-to-r from-mochi-pink-soft to-mochi-pink bg-clip-text text-transparent"
			>
				Audio
			</span>
			from Video
		</h1>

		<p class="mx-auto max-w-2xl text-lg leading-relaxed font-medium text-balance text-cocoa-deep">
			A free video to MP3 converter with no signup. Turn the sound of an MP4, MOV, WebM or MKV into
			an MP3. It runs entirely in your browser, so your video never leaves your device.
		</p>
	</div>

	<div class="mb-16">
		<VideoConvert
			output="mp3"
			formatLabel="MP3"
			accept=".mp4,.mov,.m4v,.webm,.mkv,video/mp4,video/quicktime,video/webm,video/x-matroska"
			audioCodec="mp3"
			audioBitrates={[
				{ kbps: 192, label: 'Standard' },
				{ kbps: 128, label: 'Smaller' },
				{ kbps: 320, label: 'Highest' }
			]}
		/>
	</div>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">How to extract audio from a video</h2>
		<ol class="list-decimal space-y-2 pl-6 leading-relaxed text-cocoa-deep">
			<li>Drop up to 10 videos on the box above, or click to choose them. Nothing is uploaded.</li>
			<li>Pick a sound quality. Standard (192 kbps) is right for most videos.</li>
			<li>Each MP3 downloads as soon as it is ready, with the same name as the video.</li>
		</ol>
		<p class="leading-relaxed text-cocoa-deep">
			The picture is skipped rather than converted, so it is quick: in our test, a 30-minute video
			took about 10 seconds on a recent laptop.
		</p>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">What people use it for</h2>
		<ul class="list-disc space-y-2 pl-6 leading-relaxed text-cocoa-deep">
			<li>
				<strong class="text-cocoa-ink">Meetings, lectures and interviews:</strong> listen back on the
				move, or send a small file to a transcription service.
			</li>
			<li>
				<strong class="text-cocoa-ink">Podcasts:</strong> record on video and publish the sound as an
				MP3 episode.
			</li>
			<li>
				<strong class="text-cocoa-ink">Voice notes and performances:</strong> keep the sound of a phone
				clip without the video taking up space.
			</li>
			<li>
				<strong class="text-cocoa-ink">Editing:</strong> pull out the soundtrack to work on it in an audio
				editor.
			</li>
		</ul>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">Choosing a quality</h2>
		<ul class="list-disc space-y-2 pl-6 leading-relaxed text-cocoa-deep">
			<li>
				<strong class="text-cocoa-ink">128 kbps:</strong> about 1 MB per minute. Good for speech.
			</li>
			<li>
				<strong class="text-cocoa-ink">192 kbps:</strong> about 1.4 MB per minute. Good for music and
				everything else.
			</li>
			<li>
				<strong class="text-cocoa-ink">320 kbps:</strong> about 2.4 MB per minute. The highest an MP3
				can go, for videos that already have high-quality sound.
			</li>
		</ul>
		<p class="leading-relaxed text-cocoa-deep">
			A higher setting cannot improve on the sound in the video. Most phone and web video carries
			audio at 128 to 256 kbps, so 320 kbps often makes a bigger file that sounds the same. For a
			long clip, the MP3 can even end up larger than the video.
		</p>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">Why your video never leaves your device</h2>
		<p class="leading-relaxed text-cocoa-deep">
			Everything happens in your browser tab. Your file is read from your disk, the sound is
			converted in the tab, and the MP3 is saved to your downloads. Many online converters upload
			the whole video to a server first. For a private meeting, a client recording or a family
			video, that difference matters, and skipping the upload also saves you the wait.
		</p>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">Convert MP4, MOV, WebM or MKV to MP3</h2>
		<ul class="list-disc space-y-2 pl-6 leading-relaxed text-cocoa-deep">
			<li>
				<strong class="text-cocoa-ink">MP4 to MP3:</strong> the most common video file. Its sound is usually
				AAC. M4V files work the same way.
			</li>
			<li>
				<strong class="text-cocoa-ink">
					<a
						href="/solutions/mov-to-mp3"
						class="font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
					>
						MOV to MP3
					</a>:
				</strong> the file an iPhone or a Mac records. Only the sound is read, so it does not matter which
				format the picture uses.
			</li>
			<li>
				<strong class="text-cocoa-ink">WebM to MP3:</strong> common for screen recordings and videos saved
				from the web. Its sound is usually Opus.
			</li>
			<li>
				<strong class="text-cocoa-ink">MKV to MP3:</strong> works when your browser can read the sound.
				Many MKV files use Dolby Digital (AC-3), which it cannot. For those, use FFmpeg or VLC, below.
			</li>
		</ul>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">Which browsers work</h2>
		<p class="leading-relaxed text-cocoa-deep">
			Current desktop Chrome and Edge, Safari 26 and later, and Firefox 130 and later on desktop
			include the browser audio engine this page uses. Firefox on Android does not. If your browser
			cannot read the sound in a file, the page tells you instead of failing silently.
		</p>
	</section>

	<section class="mx-auto mt-16 max-w-4xl space-y-4">
		<h2 class="text-2xl font-bold text-cocoa-ink">Extracting audio without this page</h2>
		<ul class="list-disc space-y-2 pl-6 leading-relaxed text-cocoa-deep">
			<li>
				<strong class="text-cocoa-ink">FFmpeg</strong> (free, Windows, Mac and Linux):
				<code class="rounded bg-mochi-blush px-1.5 py-px text-sm text-mochi-pink-ink">
					ffmpeg -i input.mp4 -vn -c:a libmp3lame -b:a 192k output.mp3
				</code>. This also reads AVI, WMV and FLV files.
			</li>
			<li>
				<strong class="text-cocoa-ink">FFmpeg, with no quality loss:</strong> if the sound is AAC,
				as in most MP4 and MOV files,
				<code class="rounded bg-mochi-blush px-1.5 py-px text-sm text-mochi-pink-ink">
					ffmpeg -i input.mp4 -vn -c:a copy output.m4a
				</code> copies it out untouched as an M4A.
			</li>
			<li>
				<strong class="text-cocoa-ink">VLC</strong> (free, Windows, Mac and Linux): use Convert / Save,
				called Convert / Stream on a Mac, and choose the MP3 audio profile.
			</li>
		</ul>
		<p class="leading-relaxed text-cocoa-deep">
			Need the video in a different format instead? Use the <a
				href="/solutions/mov-to-mp4"
				class="font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
			>
				MOV to MP4 converter
			</a>
			or the
			<a
				href="/solutions/webm-to-mp4"
				class="font-bold text-mochi-pink transition-colors hover:text-mochi-pink-deep"
			>
				WebM to MP4 converter
			</a>. Both run in your browser too.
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
