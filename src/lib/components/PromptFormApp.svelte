<script lang="ts">
	import GoogleSignupInline from '$lib/components/GoogleSignupInline.svelte';
	import { tick, onMount, onDestroy, untrack } from 'svelte';
	import { page } from '$app/state';
	import { unzipSync, zipSync } from 'fflate';
	import { generatedNames, subjectSlug } from '$lib/generatedNames';
	import { zipBlobs } from '$lib/zipWorker';
	import { deliverFile, saveFile } from '$lib/saveFile';
	import { getImagePreview, releaseImagePreview } from '$lib/imagePreview';
	import {
		getPdfPreview,
		releasePdfPreview,
		pdfPageCap,
		PDF_MAX_PAGES,
		PDF_FREE_PAGES,
		PDF_FREE_BYTES,
		PDF_OPEN_OPS,
		PDF_PAGE_CAP_STANDARD
	} from '$lib/pdfPreview';
	import { env } from '$env/dynamic/public';
	import {
		getSessionToken,
		getPlan,
		invalidatePlanCache,
		FREE_PLAN_QUOTA,
		GUEST_QUOTA,
		getBucketConnection,
		getDriveConnection,
		resolveRemaining,
		type UsageResponse
	} from '$lib/user';
	import { posthog } from '$lib/analytics';
	import { clientQuery } from '$lib/apiClient';
	// Every Flow request comes from /v1/prompt's parse (core's images_processed).
	const FLOW_CLIENT = clientQuery('web_app', true);
	import { createBatchTitle, notifyBatchDone, NOTIFY_MIN_FILES } from '$lib/batchNotify';
	import NotifyMeLink from '$lib/components/NotifyMeLink.svelte';
	import { formatFileSize } from '$lib/formatSize';
	import { wasStored, deliveryNote } from '$lib/delivery';
	import {
		readTargetOutcome,
		readTargetScale,
		scaleNote,
		targetNote,
		type MissedTarget,
		type ScaledTarget
	} from '$lib/targetOutcome';
	import { isChunkLoadError, isNetworkError, recoverFromStaleChunk } from '$lib/chunkRecovery';
	import {
		convertInWorker,
		createVideoWorker,
		type ConvertError,
		type ConvertRequest
	} from '$lib/videoWorker';
	import { withRetry } from '$lib/uploadRetry';
	import {
		uploadChunked,
		completeUpload,
		CHUNK_THRESHOLD_BYTES,
		type ChunkedUploadParams
	} from '$lib/uploadChunked';
	import { resolveUploadSize, effectiveSize, uploadBodyOf } from '$lib/uploadSize';
	import { checkTruncation } from '$lib/truncationCheck';
	import { startStaging, noStager, shouldSpeculate, type Stager } from '$lib/uploadStage';
	import { wsAvailable } from '$lib/uploadWs';
	import {
		uploadErrorMessage,
		readXhrErrorText,
		trackUpload413,
		type UploadErrorKey
	} from '$lib/uploadError';
	import { EN_PROMPT_FORM_STRINGS, type PromptFormStrings } from '$lib/i18n/promptForm';
	import UploadHelpLink from '$lib/components/UploadHelpLink.svelte';
	import DayPassButton from '$lib/components/DayPassButton.svelte';
	import LimitsWhy from '$lib/components/LimitsWhy.svelte';
	import {
		DAY_PASS_OPS,
		dayPassEnabled,
		passForDrop,
		showPaidNotice,
		type DayPassPaidHandler
	} from '$lib/dayPass';
	import { accountAgeDays, flowTier, offersDayPass } from '$lib/flowLimit';
	import { formatPrice, USD_PRICES } from '$lib/currency';
	import { portal } from '$lib/portal';
	import LazyMochi, { loadMochi } from '$lib/components/mochi/LazyMochi.svelte';
	import { filesFromPaste, nameIfUnnamed } from '$lib/pastedFiles';
	import type { MochiPose } from '$lib/components/mochi/pose';
	import { withoutMacMetadata, MAC_METADATA_ONLY_MESSAGE } from '$lib/macMetadata';
	import {
		loadPromptHistory,
		rememberPrompt,
		clearPromptHistory,
		promptsForMode,
		isRepeatPhrase,
		lastPromptForMode,
		type PromptHistoryEntry,
		type PromptMode
	} from '$lib/promptHistory';

	// The toolbar mascot bows out when the plan's own box takes over: fade and
	// close up its width plus the row's gap-2, so the status text slides over
	// instead of jumping.
	function collapseAway(node: HTMLElement) {
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return { duration: 0 };
		const width = node.offsetWidth;
		return {
			duration: 200,
			css: (t: number, u: number) =>
				`opacity:${t};width:${t * width}px;margin-right:${-8 * u}px;transform:scale(${t})`
		};
	}

	const API_URL = env.PUBLIC_API_URL || 'https://api.mochify.app';
	const WORKER_URL = env.PUBLIC_WORKER_URL || 'https://id.mochify.app';

	// `maxWidth` exists only because the two surfaces frame the compose bar
	// differently: /flow gives it the full column, while the homepage sits it in a
	// two-column grid beside the headline and wants the narrower cap it had when
	// this was a separate component. Everything else is identical between them.
	// `rememberPrompts` is off by default so the homepage demo keeps nothing: it
	// is the surface a stranger tries once, often on a shared machine. /flow is
	// the installed app somebody returns to, and opts in.
	//
	// `strings` is the localisation seam. /fr/flow renders this same component
	// with the French copy sheet's strings rather than a forked component: the
	// fork is exactly what CLAUDE.md warns against, and a second language would
	// double every future change again. Only the strings a visitor reads are
	// overridable; prompts sent to the parser stay in the caller's language,
	// which is the point of the page.
	let {
		onSuccess,
		maxWidth = 'max-w-4xl',
		rememberPrompts = false,
		pasteAnywhere = false,
		strings = {},
		initialPrompt = '',
		locale
	}: {
		onSuccess?: () => void;
		maxWidth?: string;
		rememberPrompts?: boolean;
		/**
		 * Take pasted images from anywhere on the page, not only the prompt box.
		 * For pages where this form is the whole point; the homepage shares its
		 * page with the Manual Settings uploader and leaves it off.
		 */
		pasteAnywhere?: boolean;
		strings?: Partial<PromptFormStrings>;
		initialPrompt?: string;
		/**
		 * BCP-47 tag sent to the parser as a hint, so numbers are read the way the
		 * visitor typed them: "1 200 px" is 1200 to a French reader and 1 to an
		 * English one. Omitted on the English surfaces, where it is the default.
		 */
		locale?: string;
	} = $props();

	// Signups from here come back to this page (/flow or the homepage) rather
	// than /dashboard, which a bare /auth/register falls back to.
	const registerHref = $derived(
		`/auth/register?next=${encodeURIComponent(page.url.pathname + page.url.search)}`
	);

	// English is the default set; a locale supplies only what it overrides.
	const t: PromptFormStrings = $derived({ ...EN_PROMPT_FORM_STRINGS, ...strings });

	// Seeding the box from the prop once is the whole intent: /fr/flow opens with
	// a pre-written prompt the visitor can edit or send, and a later prop change
	// must not overwrite what they have typed.
	// svelte-ignore state_referenced_locally
	let prompt: string = $state(initialPrompt);
	let files: File[] = $state([]);
	// Fetch the mascot once the visitor attaches a file or types a prompt (so
	// text-only AI prompts also have it ready by submit). Pre-seeded initialPrompt
	// visits stay lazy until interaction so initial load stays untouched.
	$effect(() => {
		if (files.length > 0 || (prompt.trim().length > 0 && prompt !== initialPrompt)) {
			void loadMochi();
		}
	});

	// Recent prompts (localStorage, /flow only). `historyIndex` is -1 when not
	// cycling; `draftBeforePreview` holds whatever was being typed when cycling
	// started, so Escape or arrowing back past the newest entry restores it.
	let promptHistory: PromptHistoryEntry[] = $state([]);
	let historyIndex: number = $state(-1);
	let draftBeforeHistory: string = '';
	// What was submitted in THIS session, kept in memory rather than storage so
	// "same again" works on the homepage too, where nothing is persisted. It is
	// consulted before the stored history, since it is by definition the most
	// recent thing this person asked for.
	let lastSubmitted: PromptHistoryEntry | null = null;
	let isDragging: boolean = $state(false);

	let isProcessing: boolean = $state(false);
	let processPhase: 'idle' | 'thinking' | 'uploading' | 'processing' | 'downloading' | 'packing' =
		$state('idle');
	let thinkingText: string = $state('Reading your request…');

	let uploadPercent: number = $state(0);
	// True while an upload is stalled in withRetry's backoff loop (or paused
	// waiting to reconnect) after a network drop. Drives the amber
	// "unstable connection" banner, mirroring ImageUpload.
	let isRetrying: boolean = $state(false);
	// True while the speculative pass is moving bytes during the prompt parse.
	// The bar then shows real upload progress through 'thinking' instead of an
	// indeterminate pulse: over the WebSocket it is the server's acknowledged
	// offset, so it never claims bytes core does not hold.
	let speculating: boolean = $state(false);
	let completedFiles: number = $state(0);
	let totalFiles: number = $state(0);
	// Files the user attached, as opposed to totalFiles, which counts OUTPUTS
	// (one photo as webp+avif at two sizes is 4) because quota, "Processing x/y"
	// and the completion message are all per output. The upload label wants
	// this one: one photo is uploaded once however many outputs it makes.
	// 0 where a path never sets it, and the label then falls back to totalFiles.
	let inputCount: number = $state(0);
	// The count only appears once something has finished. Four files run at once
	// and often land together, and one photo's versions arrive in a single
	// response, so "0/4" would sit still for the whole run and look stuck.
	const processingLabel = $derived.by(() => {
		if (totalFiles <= 1) return 'Processing…';
		if (completedFiles > 0) return `Processing ${completedFiles}/${totalFiles}`;
		const noun =
			uploadMode === 'pdf'
				? 'PDFs'
				: uploadMode === 'video'
					? 'files'
					: inputCount > 0 && totalFiles > inputCount
						? 'versions'
						: 'images';
		return `Processing ${totalFiles} ${noun}…`;
	});
	// For the finished-batch notification (see batchNotify): when the run began,
	// and what it ended on, as told to showStatus. Null until a run has an outcome.
	let runStartedAt = 0;
	type RunOutcome = { ok: boolean; text: string };
	let runOutcome: RunOutcome | null = null;
	// The run's count in the tab title, for a visitor who switched away.
	const batchTitle = createBatchTitle();
	$effect(() => {
		if (isProcessing) batchTitle.progress(completedFiles, totalFiles);
	});

	// Output destination — results are written straight to the user's own storage
	// by core instead of coming back as downloads.
	//
	// A destination rather than a boolean, because there are now two: an S3/R2
	// bucket and Google Drive. Deliberately named for what it does; "use my
	// bucket" would imply reading *from* it too, which is a different feature (an
	// object browser) and not this control.
	type Destination = 'download' | 'bucket' | 'drive';

	let bucketConnected: boolean = $state(false);
	let bucketName: string | null = $state(null);
	let driveConnected: boolean = $state(false);
	let driveFolder: string = $state('Mochify');
	// $state<Destination> rather than an annotated `let`: the $derived expressions
	// below are type-checked inline, so flow analysis would otherwise narrow this
	// to the literal 'download' and call every comparison against it impossible.
	let destination = $state<Destination>('download');
	// Count of files written in the current run, for the status line.
	let bucketStored: number = $state(0);
	// Results core could not file, which downloaded instead; see $lib/delivery.
	let bucketFallbacks: number = $state(0);
	// Outputs that came back OVER the byte ceiling they were given. A 'floor'
	// outcome is a 200 carrying real image bytes, so nothing else in the run
	// treats it as notable — without this the user is told the run succeeded and
	// finds out about the miss wherever the size limit came from.
	let missedTargets: MissedTarget[] = $state([]);
	// Outputs that met their ceiling only because core also scaled them down.
	// The plan's message is written before anything is measured, so it cannot
	// say this; without it a "compress to 1 MB" run silently shrinks a 10 MB photo.
	let scaledTargets: ScaledTarget[] = $state([]);
	// Was `mochify:saveToBucket` holding '1'/'0'. Migrated below rather than
	// abandoned: someone who turned bucket output on should not silently find it
	// off after a deploy.
	const DEST_PREF_KEY = 'mochify:saveTo';
	const LEGACY_BUCKET_PREF_KEY = 'mochify:saveToBucket';

	// Text-to-image ("create") results: a file-less prompt generates a new image.
	// Core generates once and returns a ZIP of the original + format/size variants,
	// unzipped here into a preview gallery. createParams is retained so "Regenerate"
	// can re-run the same job without re-parsing the prompt.
	type GenImage = {
		name: string;
		label: string;
		url: string;
		blob: Blob;
		width: number;
		height: number;
		isOriginal: boolean;
	};
	let generatedImages: GenImage[] = $state([]);
	let generatedZipBlob: Blob | null = $state(null);
	let createParams: {
		prompt: string;
		aspect: string;
		formats: string[];
		sizes: { width: number; height: number }[];
	} | null = null;

	// Coarse phase for the progress UI. With concurrent uploads, multiple files move
	// through upload/process/download independently, so the per-file processPhase
	// flickers. Collapse the active phases into one 'working' phase and drive the bar
	// from the concurrency-safe global metrics (uploadPercent, completedFiles).
	const displayPhase = $derived.by(() => {
		if (
			processPhase === 'uploading' ||
			processPhase === 'processing' ||
			processPhase === 'downloading'
		)
			return 'working' as const;
		return processPhase;
	});
	let agentMessage: string = $state('');
	// Agent message box lifecycle: typewriter reveal + final outcome, so the box
	// resolves (✓ / ⚠ + summary) instead of claiming present-continuous work
	// forever after the flow ends.
	let typedMessage: string = $state('');
	let agentOutcome: 'success' | 'error' | null = $state(null);
	// The mascot beside an image run's success: only when every file went
	// through (a partial run keeps the plain check). Sent as `mascot_pose` on
	// magic_flow_completed for the before/after read.
	let resultPose: MochiPose | null = $state(null);
	let agentOutcomeText: string = $state('');
	// The help-link key for a failed outcome. The box replaces the floating
	// status for a run it covers, so it has to carry the link the status did.
	let agentOutcomeKey: UploadErrorKey | undefined = $state(undefined);
	// The parts of the prompt the service cannot do, as the worker reported them
	// (`unsupported`). The rest of the prompt still runs; these are shown so the
	// user knows what was skipped instead of silently getting less.
	let skippedRequests: string[] = $state([]);
	// The worker flagged the plan as a noop: nothing in it differs from a plain
	// re-encode, which the prompt did not ask for. The run stops before any file
	// is completed (so nothing is charged) and offers that re-encode instead.
	let noopOffered = $state(false);
	// One-shot: the next submit runs the plan even if the worker flags a noop.
	// Set only by runDefaultPlan, consumed at the top of submit().
	let acceptDefaultPlan = false;
	$effect(() => {
		const msg = agentMessage;
		typedMessage = '';
		if (!msg) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			typedMessage = msg;
			return;
		}
		let i = 0;
		const id = setInterval(() => {
			i += 2;
			typedMessage = msg.slice(0, i);
			if (i >= msg.length) clearInterval(id);
		}, 18);
		return () => clearInterval(id);
	});

	let showInfoTooltip = $state(false);

	let textareaEl: HTMLTextAreaElement;
	let fileInputEl: HTMLInputElement;
	let composeEl: HTMLElement | undefined = $state();

	const MAX_PDF_BYTES = 100 * 1024 * 1024;
	const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024;
	let uploadMode: 'image' | 'pdf' | 'video' | null = $state(null);

	// Only the entries that fit the current tray: a "split into pages" prompt is
	// noise when the tray holds images. An empty tray has ruled nothing out, so
	// it gets the most recent few whatever they were for.
	let recentPrompts = $derived(rememberPrompts ? promptsForMode(promptHistory, uploadMode) : []);

	// Only offered when a *verified* connection exists. That is a stricter test
	// than the plan — a paid user who has not connected anything has nothing to
	// save to — and it cannot drift out of sync with the connection itself.
	// Hidden in video mode: that conversion runs entirely in the browser via
	// MediaBunny, so core never holds the bytes and has nothing to upload.
	let canSaveRemote = $derived((bucketConnected || driveConnected) && uploadMode !== 'video');
	// Both connected is the rare case, so the pill stays a plain on/off toggle and
	// only grows a chooser when someone actually has two destinations.
	let hasBothDestinations = $derived(bucketConnected && driveConnected);
	let savingRemote = $derived(destination !== 'download');
	let destinationLabel = $derived(destination === 'drive' ? 'Drive' : 'Bucket');
	let destinationName = $derived(
		destination === 'drive' ? driveFolder : (bucketName ?? 'your bucket')
	);

	function isPdf(f: File): boolean {
		return f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
	}

	const VIDEO_AUDIO_MIME_TYPES = new Set([
		'video/mp4',
		'video/webm',
		'video/x-matroska',
		'video/quicktime',
		'video/avi',
		'video/mpeg',
		'video/ogg',
		'video/3gpp',
		'audio/mpeg',
		'audio/wav',
		'audio/aac',
		'audio/flac',
		'audio/ogg',
		'audio/mp4',
		'audio/x-m4a',
		'audio/opus',
		'audio/webm'
	]);
	const VIDEO_AUDIO_EXTENSIONS = new Set([
		'mp4',
		'webm',
		'mkv',
		'mov',
		'avi',
		'm4v',
		'mpeg',
		'mpg',
		'ogv',
		'3gp',
		'mp3',
		'wav',
		'aac',
		'flac',
		'ogg',
		'm4a',
		'opus',
		'aiff'
	]);

	function isVideoOrAudio(f: File): boolean {
		if (f.type.startsWith('video/') || f.type.startsWith('audio/')) return true;
		const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
		return VIDEO_AUDIO_MIME_TYPES.has(f.type) || VIDEO_AUDIO_EXTENSIONS.has(ext);
	}

	const fileAccept = $derived(
		uploadMode === 'pdf'
			? '.pdf,application/pdf'
			: uploadMode === 'video'
				? '.mp4,.webm,.mkv,.mov,.avi,.m4v,.mp3,.wav,.aac,.flac,.ogg,.m4a,.opus,video/*,audio/*'
				: uploadMode === 'image'
					? '.jpg,.jpeg,.jfif,.pjpeg,.pjp,.heic,.heif,.hif,.avif,.png,.jxl,.webp,.gif,.svg,image/jpeg,image/heic,image/heif,image/avif,image/png,image/jxl,image/webp,image/gif,image/svg+xml'
					: '.jpg,.jpeg,.jfif,.pjpeg,.pjp,.heic,.heif,.hif,.avif,.png,.jxl,.webp,.gif,.svg,.pdf,.mp4,.webm,.mkv,.mov,.mp3,.wav,.aac,.flac,.ogg,.m4a,image/jpeg,image/heic,image/heif,image/avif,image/png,image/jxl,image/webp,image/gif,image/svg+xml,application/pdf,video/*,audio/*'
	);

	const imagePlaceholders = $derived(
		t.imagePlaceholders ?? [
			'remove bg, avif and webp, 1200px, 800px…',
			'Remove background, square crop, shopify…',
			'Put it on a marble counter, soft light…',
			'Upscale to 1600px…',
			'avif and webp, 1200px, 800px, 500px…',
			'Convert to webp, resize width 800px and 600px…',
			'vinted, compress, 1080x1080 and 500px…'
		]
	);
	const pdfPlaceholders = [
		'Compress this PDF…',
		'Extract the embedded images…',
		'Pull out the photos as WebP…',
		'Split into individual pages…',
		'Turn each page into a PNG…',
		'Turn each page into a WebP…',
		'Turn each page into a PNG, print quality…',
		'Turn each page into a JPG…'
	];
	const videoPlaceholders = [
		'Convert to WebM for the web…',
		'Extract audio as MP3…',
		'Convert to MP4, keep quality…',
		'Compress video for sharing…',
		'Convert audio to AAC…'
	];
	const placeholders = $derived(
		uploadMode === 'pdf'
			? pdfPlaceholders
			: uploadMode === 'video'
				? videoPlaceholders
				: imagePlaceholders
	);
	let placeholderIndex = $state(0);
	let placeholderVisible = $state(true);
	let isFocused = $state(false);

	onMount(() => {
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduceMotion) return;
		let fadeId: ReturnType<typeof setTimeout>;
		const intervalId = setInterval(() => {
			if (document.hidden || isFocused || prompt.length > 0) return;
			placeholderVisible = false;
			fadeId = setTimeout(() => {
				placeholderIndex = (placeholderIndex + 1) % placeholders.length;
				placeholderVisible = true;
			}, 400);
		}, 3200);
		return () => {
			clearInterval(intervalId);
			clearTimeout(fadeId);
		};
	});

	let MAX_FILE_SIZE = $state(20 * 1024 * 1024); // 20MB, 75MB for pro/lite
	let MAX_FILES = $state(3); // 3 for free, 25 for lite/pro
	// null until /api/usage resolves — the generate gate in submit() only fires on a
	// known-'free' plan, so an in-flight plan lookup never blocks a paying user.
	let userPlan: 'free' | 'seller' | 'pro' | 'day' | 'growth' | null = $state(null);

	// The batch-cap notice under the tray. Same offer as ImageUpload's batch-cap
	// box, so the two surfaces never quote different terms; see the comments
	// there for why each line says what it says. It replaced a red toast that
	// read "Limited to 3 files. Upgrade to Seller or Growth", which treated a
	// working trim as an error, never said how many files were left behind, and
	// offered a subscription to a guest a $2.99 Day Pass or a free account would do.
	const BATCH_LIMIT_PAID = 25;
	const SELLER_OPS = 300; // keep in step with /pricing
	let batchTrim: { staged: number; offered: number } | null = $state(null);
	// getPlan() answers 'free' for signed-out callers too, so the session is what
	// separates guest from free. Resolved from warmAuth(), which a file add
	// already triggers, rather than a request of its own.
	let isAuthed = $state(false);
	// 'day' apart from the subscriptions: a pass holder's remaining count is on
	// the pass, and a subscriber is never offered a Day Pass.
	const batchTier = $derived(flowTier(userPlan, isAuthed));
	// What is left is asked for on arrival on the Flow pages, where the box is the
	// page. The homepage waits for a file, so its pageviews cost no worker call.
	const showsAllowance = untrack(() => page.url.pathname) !== '/';
	// The same test submit() stops on, shown while there is still time to act on
	// it: people used to pick a file and write a request before hearing about it.
	// Video runs in the browser and is not counted.
	const shortOfImages = $derived.by(
		() =>
			hasCheckedTokens &&
			userPlan === 'free' &&
			uploadMode !== 'video' &&
			Number.isFinite(availableTokens) &&
			(availableTokens <= 0 || files.length > availableTokens)
	);
	// A free account with nothing left is offered the Day Pass, here and in the
	// modal Submit opens. Most people bring one big job, so a subscription is the
	// small link. Too few images for the files at hand keeps the plain message.
	const passOffered = $derived.by(() =>
		offersDayPass({
			plan: userPlan,
			signedIn: isAuthed,
			left: remainingKnown ? availableTokens : null,
			enabled: dayPassEnabled()
		})
	);
	// Paid, and waiting for the plan to follow: nothing may ask for money again.
	let passPending = $state(false);
	const limitNoticeShown = $derived.by(() => shortOfImages && !isProcessing && !passPending);
	let limitNoticeReported = false;
	$effect(() => {
		// Once each time it appears, not again as files come and go under it.
		if (!limitNoticeShown) {
			limitNoticeReported = false;
			return;
		}
		if (limitNoticeReported) return;
		limitNoticeReported = true;
		posthog.capture('flow_limit_notice_shown', {
			left: untrack(() => availableTokens),
			files: untrack(() => files.length),
			signed_in: untrack(() => isAuthenticated),
			...untrack(limitContext)
		});
	});
	// Who met the limit and what they were shown, for both limit events.
	function limitContext() {
		return {
			tier: batchTier,
			offer: passOffered ? 'day_pass' : batchTier === 'guest' ? 'signup' : 'plans',
			...(batchTier === 'guest' ? {} : { account_age_days: accountAgeDays(page.data.user?.createdAt) })
		};
	}
	// The offer quotes the local price, so it waits for the lookup to finish.
	$effect(() => {
		if (passOffered) void loadLocalPrices();
	});
	// Shown only once the count is known: a guess here would be a number the
	// visitor then sees contradicted.
	const remainingKnown = $derived.by(() => hasCheckedTokens && Number.isFinite(availableTokens));

	// Lazy, like ImageUpload's: the prices only matter once the notice shows.
	type LocalPrices = { currency: string; prices: Record<string, number> };
	let localPrices = $state<LocalPrices | null>(null);
	let pricesRequested = false;
	// Answered or given up on: until then a price would be a guess in dollars.
	let pricesSettled = $state(false);
	const priceCurrency = $derived(localPrices?.currency ?? 'usd');
	// Free can compress a PDF or pull the images out of it, within the PDF_FREE
	// limits; every other PDF-in op is paid-only. Which one is being asked for is known
	// only once the prompt is parsed, so this shows what Free covers, and the PDF
	// branch of handleSubmit stops the paid ops before anything is uploaded.
	// userPlan is 'free' for guests too; null (still loading) passes, and core's
	// 403 remains the backstop.
	const pdfFree = $derived(uploadMode === 'pdf' && userPlan === 'free');
	const dayPassPrice = $derived(
		formatPrice(localPrices?.prices?.dayPass ?? USD_PRICES.dayPass, priceCurrency)
	);
	const dayPassPlusPrice = $derived(
		formatPrice(localPrices?.prices?.dayPassPlus ?? USD_PRICES.dayPassPlus, priceCurrency)
	);
	const dayPassMaxPrice = $derived(
		formatPrice(localPrices?.prices?.dayPassMax ?? USD_PRICES.dayPassMax, priceCurrency)
	);
	const passHeading = $derived.by(() =>
		allowance > 0 ? t.passHeading(allowance) : t.limitAccount
	);
	const passBody = $derived.by(() => t.passBody(DAY_PASS_OPS, dayPassPrice, BATCH_LIMIT_PAID));
	const cheapestPlanPrice = $derived(
		formatPrice(localPrices?.prices?.sellerMonthly ?? 799, priceCurrency)
	);
	async function loadLocalPrices() {
		if (pricesRequested) return;
		pricesRequested = true;
		try {
			const res = await fetch('/api/prices', { signal: AbortSignal.timeout(5000) });
			if (!res.ok) return;
			const body = (await res.json()) as { pricing: LocalPrices | null };
			if (body.pricing) localPrices = body.pricing;
		} catch {
			/* stay on USD */
		} finally {
			pricesSettled = true;
		}
	}
	function applyPlan(plan: NonNullable<typeof userPlan>) {
		userPlan = plan;
		MAX_FILE_SIZE = plan === 'free' ? 20 * 1024 * 1024 : 75 * 1024 * 1024;
		MAX_FILES = plan === 'free' ? 3 : 25;
	}
	// Payment completed in the overlay, so the files and the prompt are still
	// here. Polar's webhook grants the plan within seconds: ask until it has,
	// then lift the limit, or the buyer meets the same wall again. Every Day Pass
	// button on this page needs this handler.
	//
	// A guest's own state changes too: paying signs in a new buyer, so the session
	// looked up before (none) must go. One whose email already has an account
	// signs in from the card, in another tab, and is picked up on the way back.
	let awaitingSignIn = false;
	const handlePassPaid: DayPassPaidHandler = (checkoutUrl, activation, paid, pass) => {
		showPaidNotice(checkoutUrl, activation, paid, pass);
		// Not confirmed: the card's "Try again" and the button both retry the
		// payment already made rather than start a new one.
		showUpgradeCta = false;
		if (activation === 'signed_in') isAuthed = true;
		passPending = true;
		if (isAuthed) waitForPass();
		else awaitingSignIn = true;
	};
	function waitForPass() {
		warmedAuth = null;
		let tries = 0;
		const poll = async () => {
			invalidatePlanCache();
			const plan = await getPlan();
			if (plan !== 'free') {
				applyPlan(plan);
				await checkTokenLimit();
				if (hasCheckedTokens && availableTokens > 0) {
					passPending = false;
					return;
				}
			}
			if (++tries < 20) setTimeout(poll, 3000);
			else passPending = false;
		};
		void poll();
	}
	$effect(() => {
		const onReturn = async () => {
			if (!awaitingSignIn || document.visibilityState !== 'visible') return;
			if (!(await getSessionToken()) || !awaitingSignIn) return;
			awaitingSignIn = false;
			isAuthed = true;
			waitForPass();
		};
		document.addEventListener('visibilitychange', onReturn);
		return () => document.removeEventListener('visibilitychange', onReturn);
	});
	$effect(() => {
		try {
			if (localStorage.getItem(AI_STYLE_KEY) === 'exact') aiStyle = 'exact';
		} catch {
			// Storage blocked: blend stays the default.
		}
		if (rememberPrompts) promptHistory = loadPromptHistory();

		// Resolve session before querying user-specific endpoints. Guests have no
		// plan, bucket or Drive state, so skipping /api/usage, /api/bucket and
		// /api/drive keeps anonymous pageviews from firing 3 wasted worker calls.
		// Bucket and Drive are paid-storage features (seller/pro/growth), so Free
		// and Day Pass accounts skip those two calls as well.
		// Untracked: this is mount-time setup, not something to redo each time page
		// data refreshes.
		const sessionToken = untrack(() => page.data.session?.token as string | undefined);
		const sessionPromise = sessionToken ? Promise.resolve(sessionToken) : getSessionToken();

		void sessionPromise.then((jwt) => {
			isAuthed = !!jwt;
			if (!jwt) {
				userPlan = 'free';
				MAX_FILE_SIZE = 20 * 1024 * 1024;
				MAX_FILES = 3;
				if (showsAllowance) void checkTokenLimit();
				return;
			}
			void getPlan().then((plan) => {
				applyPlan(plan);
				if (plan === 'free' && showsAllowance) void checkTokenLimit();

				if (plan !== 'seller' && plan !== 'pro' && plan !== 'growth') return;
				void Promise.all([getBucketConnection(), getDriveConnection()]).then(([b, d]) => {
					bucketConnected = b.connected && b.status === 'ok';
					bucketName = b.bucket;
					driveConnected = d.connected && d.status === 'ok';
					driveFolder = d.folderName;

					// Restore the last choice, but never default it on: writing to
					// someone's storage should be something they asked for this session
					// or explicitly asked for before, not a surprise.
					//
					// The legacy key held '1'/'0' when bucket was the only destination.
					// Read it once and translate, so an existing preference survives.
					try {
						let saved = localStorage.getItem(DEST_PREF_KEY);
						if (!saved && localStorage.getItem(LEGACY_BUCKET_PREF_KEY) === '1') {
							saved = 'bucket';
							localStorage.setItem(DEST_PREF_KEY, saved);
						}

						// Never restore a destination that is no longer connected — a stale
						// preference must not silently send results somewhere the user has
						// since disconnected.
						if (saved === 'bucket' && bucketConnected) destination = 'bucket';
						else if (saved === 'drive' && driveConnected) destination = 'drive';
					} catch {
						// Storage blocked: leave default download destination.
					}
				});
			});
		});
	});

	let filePreviews = $state<string[]>([]);
	// Page count per tray slot, index-aligned with `files` the same way
	// filePreviews is (both are rebuilt wholesale by the effect below, so a
	// removal cannot leave them misaligned). null = not a PDF, not readable, or
	// not rendered yet.
	let filePageCounts = $state<(number | null)[]>([]);
	// true while a slot's thumbnail is still being made, so the placeholder can
	// pulse; false once it has one or never will (HEIC outside Safari, video).
	let previewPending = $state<boolean[]>([]);
	// Resolved previews by file, so a tray change (adding one file) restores
	// every finished tile at once instead of blanking it for a re-await. Not
	// $state: the effect writes it, and reading it there must not re-trigger it.
	const previewByFile = new Map<File, { url: string; pages: number | null }>();
	// Files this tray currently has a preview slot for (whether resolved yet or
	// not) — a plain array, not $state, purely so the effect below can diff
	// against it without becoming its own dependency. Thumbnails come from the
	// shared imagePreview cache (one decode per File, reused at submit time by
	// getDimensions), so a rerun must only release previews for files that
	// actually left the tray — reusing a still-present file's URL is the point.
	let previewedFiles: File[] = [];
	$effect(() => {
		const currentFiles = files;
		const currentSet = new Set(currentFiles);
		for (const f of previewedFiles) {
			if (currentSet.has(f)) continue;
			previewByFile.delete(f);
			if (isPdf(f)) releasePdfPreview(f);
			else releaseImagePreview(f);
		}
		previewedFiles = currentFiles;

		let cancelled = false;
		filePreviews = currentFiles.map((f) => previewByFile.get(f)?.url ?? '');
		filePageCounts = currentFiles.map((f) => previewByFile.get(f)?.pages ?? null);
		previewPending = currentFiles.map((f) => !previewByFile.has(f) && !isVideoOrAudio(f));
		// Each tile fills in as its own preview lands. These used to be assigned
		// together after Promise.all, so one slow HEIC decode (Safari, several
		// seconds at 24MP+) held back every JPEG thumbnail in the same drop.
		const loads = currentFiles.map(async (f, i) => {
			if (previewByFile.has(f) || isVideoOrAudio(f)) return;
			// PDFs render page one through pdf.js, which is downloaded on first
			// use; the page count rides along with that render, and is what the
			// plan gate at submit reads.
			const result = isPdf(f)
				? await getPdfPreview(f).then((pdf) => ({ url: pdf.thumbUrl ?? '', pages: pdf.pages }))
				: await getImagePreview(f).then((preview) => ({
						url: preview.thumbUrl ?? '',
						pages: null
					}));
			if (cancelled) return;
			previewByFile.set(f, result);
			filePreviews[i] = result.url;
			filePageCounts[i] = result.pages;
			previewPending[i] = false;
		});
		void Promise.all(loads).then(() => {
			if (!cancelled) warnOnLongPdfs(currentFiles, filePageCounts);
		});
		return () => {
			cancelled = true;
		};
	});
	// The /flow video branch's converter; terminated on unmount so a conversion
	// left running doesn't keep decoding in the background.
	let activeVideoWorker: Worker | null = null;
	// Component teardown isn't a `files` change, so the effect above never runs
	// again to diff it away — release whatever's still cached on unmount.
	onDestroy(() => {
		activeVideoWorker?.terminate();
		activeVideoWorker = null;
		batchTitle.reset();
		for (const f of previewedFiles) {
			if (isPdf(f)) releasePdfPreview(f);
			else releaseImagePreview(f);
		}
	});

	// Says it once, at attach time, while the user is still deciding what to
	// type — not after a 90MB upload comes back 400. Warn rather than block:
	// core is the authority on the caps, and a client that refuses a file on a
	// stale constant is worse than one that lets core answer. The submit path
	// does stop the upload (see the PDF branch), by which point the op is known.
	const warnedLongPdfs = new WeakSet<File>();
	function warnOnLongPdfs(current: File[], counts: (number | null)[]) {
		// What to do with the PDF is not known yet, so this quotes the plan's
		// limit for the open ops on Free (all it has) and the shorter one elsewhere.
		const cap = pdfPageCap(userPlan, userPlan === 'free' ? 'extract' : 'split');
		const over: string[] = [];
		let maxPages = 0;
		for (const [i, f] of current.entries()) {
			const pages = counts[i];
			if (pages === null || pages === undefined) continue;
			const limit = cap ?? PDF_MAX_PAGES;
			if (pages <= limit) continue;
			if (warnedLongPdfs.has(f)) continue;
			warnedLongPdfs.add(f);
			over.push(f.name);
			maxPages = Math.max(maxPages, pages);
		}
		if (over.length === 0) return;
		const what = over.length === 1 ? `${over[0]} is` : `${over.length} PDFs are`;
		showStatus(
			'error',
			maxPages > PDF_MAX_PAGES
				? `${what} over ${PDF_MAX_PAGES} pages, which is the most any plan can process.`
				: userPlan === 'free'
					? `${what} longer than the ${PDF_FREE_PAGES} pages Free covers. The Day Pass and paid plans compress PDFs and extract images up to ${PDF_MAX_PAGES}.`
					: `${what} longer than ${PDF_PAGE_CAP_STANDARD} pages. You can still compress it or extract the images; the other PDF tools need Growth above ${PDF_PAGE_CAP_STANDARD}.`
		);
	}

	// Status state
	let statusMessage: {
		type: 'success' | 'error' | null;
		text: string;
		key?: UploadErrorKey;
	} = $state({
		type: null,
		text: ''
	});
	let statusTimeout: ReturnType<typeof setTimeout>;
	let hitRateLimit: boolean = $state(false);
	let showSignupCta: boolean = $state(false);
	let showUpgradeCta: boolean = $state(false);
	// Which copy the upgrade modal shows.
	let upgradeCtaMode: 'quota' | 'ai_images' | 'ai_credits' | 'pdf' | 'pdf_limit' = $state('quota');
	// The sign-up modal's copy: out of free images, or asking for an AI image,
	// which needs an account whatever is left.
	let signupCtaMode: 'quota' | 'ai' = $state('quota');

	// After a guest's first clean image result: what a free account adds. After,
	// not before, because interest in more follows a first result. Once a visit,
	// and English pages only, as there is no translated copy for it.
	const AI_NUDGE_KEY = 'mochify:aiNudgeSeen';
	const AI_NUDGE_PROMPT = 'put it on a marble counter in soft morning light';
	const aiNudgeNext = `/flow?prompt=${encodeURIComponent(AI_NUDGE_PROMPT)}`;
	let showAiNudge = $state(false);
	function maybeShowAiNudge() {
		if (locale || !hasCheckedTokens || isAuthenticated || (userPlan ?? 'free') !== 'free') return;
		try {
			if (sessionStorage.getItem(AI_NUDGE_KEY)) return;
			sessionStorage.setItem(AI_NUDGE_KEY, '1');
		} catch {
			// Without storage "once a visit" can't be kept, so don't start.
			return;
		}
		showAiNudge = true;
		posthog.capture('ai_signup_nudge_shown');
	}

	// What an AI image (a new image, or a generated background) adds to the one
	// credit per file returned. Mirrors kAiCredits in core's helpers/GenImage.h.
	const AI_CREDITS = 5;
	const createCost = (p: { formats: string[]; sizes: unknown[] }) =>
		AI_CREDITS + Math.max(1, p.formats.length) * Math.max(1, p.sizes.length);

	// Several AI backgrounds at once cost enough to ask first. Set by the run that
	// stops to ask; `acceptAiCost` is the one-shot answer for the next submit.
	let aiCostOffer: { images: number; credits: number } | null = $state(null);
	let acceptAiCost = false;
	// "resize to 800" on a 500px image: nothing is enlarged unless asked, so the
	// worker offers it (`upscaleOffer`). A single image stops here, uncharged; a
	// batch runs at its original sizes and gets the hint in `sizeNote` instead.
	let upscaleOffered: { edge?: number } | null = $state(null);
	let acceptUpscale = false;
	let sizeNote = $state('');
	// "16:9" on a portrait: a crop would keep less than 60% of it, so the worker
	// offers to extend it with AI instead (`extendOffer`, core generate=extend).
	// A single image stops here, uncharged; a batch is cropped and gets a hint.
	// `acceptExtend` is the one-shot yes; `skipExtend` the one-shot "just crop".
	let extendOffered: { shape: string } | null = $state(null);
	let acceptExtend = false;
	let skipExtend = false;

	// Two ways to make an AI background. 'blend' sends the photo to Google's image
	// model, which matches the light and shadow; 'exact' keeps the photo on our
	// servers and puts a cut-out on a generated scene. The worker decides from the
	// account's opt-in, and stops the plan to ask when it is off (`aiPhotoAsk`).
	const AI_STYLE_KEY = 'mochify:aiBackground';
	let aiStyle = $state<'blend' | 'exact'>('blend');
	let aiPhotoAsk: 'blend' | 'edit' | 'extend' | null = $state(null);
	let savingAiOptin = $state(false);
	// Under a finished blend: the model can tidy away wear or alter a detail, which
	// matters to someone selling the item. It has its own button because a finished
	// run clears the files, and the Background switch goes with them.
	let blendNote: 'shown' | 'switched' | null = $state(null);
	function setAiStyle(style: 'blend' | 'exact') {
		aiStyle = style;
		try {
			localStorage.setItem(AI_STYLE_KEY, style);
		} catch {
			// Storage blocked: the choice still holds for this page.
		}
	}

	// A 429 on an AI image names what ran out (X-Mochify-Limit). More credits do
	// not help a Day Pass that has used its AI images, so the modals differ.
	function openLimitCta(signedIn: boolean, limit?: string | null, ai = false) {
		if (!signedIn) {
			signupCtaMode = ai ? 'ai' : 'quota';
			showSignupCta = true;
			return;
		}
		upgradeCtaMode = limit === 'ai-images' ? 'ai_images' : ai ? 'ai_credits' : 'quota';
		showUpgradeCta = true;
		if (ai) posthog.capture('ai_limit_shown', { plan: userPlan, limit: limit ?? 'credits' });
	}
	let failedFiles: { name: string; reason: string; key?: UploadErrorKey }[] = $state([]);
	let victoryGlow: boolean = $state(false);

	function triggerVictoryGlow() {
		victoryGlow = true;
		setTimeout(() => {
			victoryGlow = false;
		}, 1800);
	}

	function showStatus(type: 'success' | 'error', text: string, key?: UploadErrorKey) {
		if (type === 'success') triggerVictoryGlow();
		if (isProcessing) runOutcome = { ok: type === 'success', text };
		if (statusTimeout) clearTimeout(statusTimeout);
		// Resolve the agent message box for the active flow only — the isProcessing
		// guard stops pre-flight validation errors (file too big, mode mismatch)
		// from flipping a previous run's box to an unrelated outcome.
		// When the box takes the outcome, the floating status is not shown as
		// well: it repeated the same sentence over the page heading. It remains
		// for everything the box cannot cover, i.e. failures before a plan exists
		// (validation, the prompt service unreachable).
		if (agentMessage && isProcessing) {
			agentOutcome = type;
			agentOutcomeText = text;
			agentOutcomeKey = type === 'error' ? key : undefined;
			statusMessage = { type: null, text: '' };
			return;
		}
		statusMessage = { type, text, key };
		// A failure stands until the next submit. It used to self-dismiss after
		// five seconds like a success does, which is wrong for a message the
		// reader has to act on: it now carries a help link, and a link that
		// disappears while you are reaching for it is worse than no link.
		if (type === 'error') return;
		statusTimeout = setTimeout(() => {
			statusMessage = { type: null, text: '' };
		}, 5000);
	}

	const ACCEPTED_MIME_TYPES = new Set([
		'image/jpeg',
		'image/heic',
		'image/heif',
		'image/avif',
		'image/png',
		'image/jxl',
		'image/webp',
		'image/gif',
		'image/svg+xml',
		'application/pdf'
	]);
	const ACCEPTED_EXTENSIONS = new Set([
		'jpg',
		'jpeg',
		// JFIF is a JPEG under another extension (Windows and Edge save web
		// images as .jfif); core detects it as JPEG by its bytes.
		'jfif',
		'pjpeg',
		'pjp',
		'heic',
		'heif',
		'hif',
		'avif',
		'png',
		'jxl',
		'webp',
		'gif',
		'svg',
		'pdf'
	]);

	function resolveContentType(file: File): string {
		if (file.type) return file.type;
		const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
		const MIME_BY_EXT: Record<string, string> = {
			heic: 'image/heic',
			heif: 'image/heif',
			hif: 'image/heif',
			jpg: 'image/jpeg',
			jpeg: 'image/jpeg',
			jfif: 'image/jpeg',
			pjpeg: 'image/jpeg',
			pjp: 'image/jpeg',
			png: 'image/png',
			webp: 'image/webp',
			avif: 'image/avif',
			jxl: 'image/jxl',
			gif: 'image/gif',
			svg: 'image/svg+xml'
		};
		return MIME_BY_EXT[ext] ?? 'application/octet-stream';
	}

	async function validateAndAddFiles(dropped: File[]) {
		const { kept: newFiles, skipped: metadataSkipped } = await withoutMacMetadata(dropped);
		if (newFiles.length === 0 && metadataSkipped > 0) {
			showStatus('error', MAC_METADATA_ONLY_MESSAGE);
			return;
		}
		const plan = await getPlan();
		applyPlan(plan);
		const validFiles: File[] = [];
		let rejectedCount = 0;
		let unreadableCount = 0;
		let modeMismatch = 0;

		let effectiveMode = uploadMode;

		for (const f of newFiles) {
			const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
			const fileIsPdf = isPdf(f);
			const fileIsVideo = !fileIsPdf && isVideoOrAudio(f);
			const isImage =
				!fileIsPdf &&
				!fileIsVideo &&
				(ACCEPTED_MIME_TYPES.has(f.type) || ACCEPTED_EXTENSIONS.has(ext));
			if (!fileIsPdf && !fileIsVideo && !isImage) continue;

			const sizeLimit = fileIsPdf ? MAX_PDF_BYTES : fileIsVideo ? MAX_VIDEO_BYTES : MAX_FILE_SIZE;
			// Images can be misreported as size===0 by cloud providers, so measure
			// the true length for them (bounded by the image limit). PDFs/videos
			// keep the cheap metadata check — never stream-measure a 2 GB video.
			const resolvedSize = isImage ? await resolveUploadSize(f, sizeLimit) : null;
			if (resolvedSize?.unreadable) {
				// No readable bytes (unmaterialised cloud placeholder): can't be
				// uploaded by any path, so drop it with its own reason rather than
				// as a generic size rejection.
				unreadableCount++;
				continue;
			}
			const overLimit = resolvedSize ? resolvedSize.exceededLimit : f.size > sizeLimit;
			if (overLimit) {
				rejectedCount++;
				continue;
			}

			// Bytes that stop before the container says they should. OBSERVE ONLY:
			// the file still uploads.
			//
			// It was written to drop the file, on the assumption that a short
			// container is the same thing the server rejects as `corrupt-image`.
			// Measured against production, it is not: a HEIC missing 950 bytes off
			// its mdat returned a 200 and a full JPEG, because libheif decodes the
			// tiles it has rather than giving up at the first missing one. Blocking
			// on this signal would have refused a photo we can actually process,
			// which is a worse failure than the one it set out to prevent.
			//
			// So it records instead. Pairing this event with the server's
			// `upload_reject` is what will say how much of the corrupt-image bucket
			// was genuine truncation, and how often a short file sails through
			// anyway. Blocking is a decision for after that data exists.
			if (isImage) {
				const trunc = await checkTruncation(f);
				if (trunc.truncated) {
					posthog.capture('upload_truncated_preflight', {
						container: trunc.container ?? 'unknown',
						reason: trunc.reason ?? 'unknown',
						short_by: trunc.shortBy ?? -1,
						size: f.size,
						surface: 'prompt'
					});
				}
			}

			const fileMode: 'pdf' | 'image' | 'video' = fileIsPdf
				? 'pdf'
				: fileIsVideo
					? 'video'
					: 'image';
			if (effectiveMode === null) effectiveMode = fileMode;
			if (fileMode !== effectiveMode) {
				modeMismatch++;
				continue;
			}

			validFiles.push(f);
		}

		if (rejectedCount > 0) {
			showStatus('error', `${rejectedCount} file(s) ignored (exceeds size limit)`);
		}
		if (unreadableCount > 0) {
			showStatus(
				'error',
				`${unreadableCount} file(s) couldn't be read and were skipped. If stored in iCloud or a cloud drive, open the original to download it first, then try again.`
			);
		}

		if (modeMismatch > 0) {
			const modeLabel =
				effectiveMode === 'pdf' ? 'PDFs' : effectiveMode === 'video' ? 'video/audio' : 'images';
			showStatus('error', `Mix not allowed. Clear files first to switch to ${modeLabel}.`);
		}

		const available = Math.max(0, MAX_FILES - files.length);
		const toAdd = validFiles.slice(0, available);
		const droppedByCap = validFiles.length - toAdd.length;

		if (toAdd.length > 0 && uploadMode === null) uploadMode = effectiveMode;
		// Every file in this drop that could have joined, size-rejected ones
		// included: the notice reads "{k} of your {N} files", N being what was dropped.
		const offered = files.length + validFiles.length + rejectedCount;
		files = [...files, ...toAdd];
		if (droppedByCap > 0) {
			batchTrim = { staged: files.length, offered };
			void loadLocalPrices();
		}
		if (toAdd.length > 0 || droppedByCap > 0) {
			warmAuth();
			const cap = MAX_FILES;
			warmedAuth?.then((jwt) => {
				isAuthed = !!jwt;
				// After the session resolves, so `tier` separates guest from free
				// the same way ImageUpload's event does.
				if (droppedByCap > 0)
					posthog.capture('batch_cap_trimmed', {
						error_key: 'batch_trimmed',
						cap,
						dropped: droppedByCap,
						tier: plan !== 'free' ? 'pro' : jwt ? 'free' : 'guest',
						surface: 'magic_flow'
					});
			});
		}
	}

	// Every run and every clear empties the tray; the notice goes with it.
	$effect(() => {
		if (files.length === 0) batchTrim = null;
	});

	const imageSuggestions = $derived(t.imageSuggestions);
	const pdfSuggestions = [
		{ label: 'Compress PDF', prompt: 'Compress this PDF', dot: 'bg-emerald-400' },
		{ label: 'Extract images', prompt: 'Extract the embedded images', dot: 'bg-purple-400' },
		{
			label: 'Images as WebP',
			prompt: 'Extract the embedded images as WebP',
			dot: 'bg-teal-400'
		},
		{ label: 'Split pages', prompt: 'Split into individual page PDFs', dot: 'bg-blue-400' },
		{ label: 'Pages to PNG', prompt: 'Turn each page into a PNG', dot: 'bg-slate-400' },
		{ label: 'Pages to WebP', prompt: 'Turn each page into a WebP', dot: 'bg-green-400' },
		{
			label: 'Print quality PNG',
			prompt: 'Turn each page into a PNG, print quality',
			dot: 'bg-orange-400'
		},
		{
			label: 'Pages to JPG',
			prompt: 'Turn each page into a high quality JPG',
			dot: 'bg-mochi-pink'
		}
	];
	// The ones Free can run: see PDF_OPEN_OPS.
	const pdfFreeSuggestions = [
		{ label: 'Compress PDF', prompt: 'Compress this PDF', dot: 'bg-emerald-400' },
		{ label: 'Extract images', prompt: 'Extract the embedded images', dot: 'bg-purple-400' },
		{
			label: 'Images as WebP',
			prompt: 'Extract the embedded images as WebP',
			dot: 'bg-teal-400'
		},
		{ label: 'Images as JPG', prompt: 'Extract the embedded images as JPG', dot: 'bg-mochi-pink' }
	];
	const videoSuggestions = [
		{ label: 'To WebM', prompt: 'Convert to WebM for web playback', dot: 'bg-blue-400' },
		{ label: 'To MP4', prompt: 'Convert to MP4 for maximum compatibility', dot: 'bg-slate-400' },
		{ label: '720p', prompt: 'Resize to 720p, keep original format', dot: 'bg-teal-400' },
		{ label: '1080p', prompt: 'Resize to 1080p, keep original format', dot: 'bg-teal-500' },
		{ label: 'Extract audio', prompt: 'Extract audio as MP3', dot: 'bg-purple-400' },
		{ label: 'To AAC', prompt: 'Convert audio to AAC', dot: 'bg-orange-400' }
	];
	const suggestions = $derived(
		uploadMode === 'pdf'
			? pdfFree
				? pdfFreeSuggestions
				: pdfSuggestions
			: uploadMode === 'video'
				? videoSuggestions
				: imageSuggestions
	);

	const formatSuggestions = [
		{ label: 'WebP', prompt: 'Convert to WebP for best web compression and quality' },
		{ label: 'JPEG', prompt: 'Convert to JPEG with high quality compression' },
		{ label: 'PNG', prompt: 'Convert to PNG for lossless quality' },
		{ label: 'AVIF', prompt: 'Convert to AVIF for maximum compression with high quality' },
		{ label: 'JPEG XL', prompt: 'Convert to JPEG XL for next-generation compression' }
	];

	const rotateSuggestions = [
		{ label: '90° clockwise', prompt: 'Rotate 90 degrees clockwise' },
		{ label: '180°', prompt: 'Rotate 180 degrees' },
		{ label: '90° anti-clockwise', prompt: 'Rotate 90 degrees anti-clockwise' },
		{ label: 'Flip horizontal', prompt: 'Flip horizontal' }
	];

	let showFormatPicker = $state(false);
	let showRotatePicker = $state(false);

	function closePickers() {
		showFormatPicker = false;
		showRotatePicker = false;
	}

	function fillPrompt(text: string, preventScroll = false) {
		prompt = text;
		tick().then(() => {
			autoGrow();
			textareaEl?.focus({ preventScroll });
		});
	}

	type ExampleKind = 'image' | 'pdf' | 'video';
	let loadedExample: { text: string; kind?: ExampleKind } | null = null;

	// Where the prompt came from, for analytics. Only our own wording is ever
	// named: an edited example or anything typed is just 'typed'.
	function promptOrigin(): { source: string; example?: string } {
		const text = prompt.trim();
		if (loadedExample?.text === text) return { source: 'example', example: text };
		const chip = [...suggestions, ...formatSuggestions, ...rotateSuggestions].find(
			(s) => s.prompt === text
		);
		if (chip) return { source: 'chip', example: text };
		return { source: 'typed' };
	}

	// Exposed via `bind:this` so the surface framing this component can load an
	// example into the compose bar. The /flow example cards sit well below the
	// form, so we scroll it back into view ourselves and suppress the instant
	// jump that focus() would otherwise do.
	// `kind` is the sort of file the example is about, so submit() can ask for one
	// instead of running a PDF instruction on a photo.
	export function useExample(text: string, kind?: ExampleKind) {
		loadedExample = { text, kind };
		const reduceMotion =
			typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
		composeEl?.scrollIntoView({
			behavior: reduceMotion ? 'auto' : 'smooth',
			block: 'center'
		});
		fillPrompt(text, true);
	}

	function autoGrow() {
		if (!textareaEl) return;
		textareaEl.style.height = 'auto';
		textareaEl.style.height = Math.max(48, Math.min(textareaEl.scrollHeight, 200)) + 'px';
	}

	/**
	 * Step through recent prompts. `delta` of 1 goes further back, -1 forward;
	 * arriving back at -1 restores whatever was being typed before cycling
	 * started, so the feature can never eat a draft.
	 */
	function cycleHistory(delta: number) {
		if (recentPrompts.length === 0) return;
		if (historyIndex === -1) draftBeforeHistory = prompt;
		const next = Math.min(Math.max(historyIndex + delta, -1), recentPrompts.length - 1);
		if (next === historyIndex) return;
		historyIndex = next;
		if (next !== -1) {
			posthog.capture('prompt_history_used', { source: 'arrow', mode: uploadMode });
		}
		fillPrompt(next === -1 ? draftBeforeHistory : recentPrompts[next].text, true);
	}

	// The textarea's own input handler. Typing means this is a draft again, not a
	// recalled entry, so the next ArrowUp starts from the top rather than
	// continuing a stale cycle. It cannot live in autoGrow(), which fillPrompt
	// also calls - that reset the index the instant an entry was recalled.
	function handlePromptInput() {
		historyIndex = -1;
		autoGrow();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			submit();
			return;
		}
		if (!rememberPrompts || recentPrompts.length === 0) return;

		// The textarea is multi-line (Shift+Enter, and autoGrow up to 200px), so an
		// arrow key has a real job here. It is borrowed only when moving the caret
		// would do nothing anyway: Up while already on the first line, Down while
		// on the last. A one-line prompt is both, which is what makes this feel
		// like a shell. Once cycling has started every press means "keep going",
		// since the caret sits at the end of whatever was just recalled.
		const el = e.currentTarget as HTMLTextAreaElement;
		const onFirstLine = !el.value.slice(0, el.selectionStart ?? 0).includes('\n');
		const onLastLine = !el.value.slice(el.selectionEnd ?? 0).includes('\n');
		const cycling = historyIndex !== -1;

		if (e.key === 'ArrowUp' && (cycling || onFirstLine)) {
			e.preventDefault();
			cycleHistory(1);
		} else if (e.key === 'ArrowDown' && (cycling || onLastLine)) {
			e.preventDefault();
			cycleHistory(-1);
		} else if (e.key === 'Escape' && cycling) {
			e.preventDefault();
			historyIndex = -1;
			fillPrompt(draftBeforeHistory, true);
		}
	}

	function forgetPrompts() {
		clearPromptHistory();
		promptHistory = [];
		historyIndex = -1;
	}

	function handleDragOver(e: DragEvent) {
		e.preventDefault();
		isDragging = true;
	}

	function handleDragLeave(e: DragEvent) {
		e.preventDefault();
		if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) {
			isDragging = false;
		}
	}

	function handleDrop(e: DragEvent) {
		e.preventDefault();
		isDragging = false;
		const dropped = Array.from(e.dataTransfer?.files ?? []);
		validateAndAddFiles(dropped);
		tick().then(() => textareaEl?.focus());
	}

	// On the window, so /flow takes a screenshot without a click into the box
	// first. A paste into any other field is that field's own.
	function handlePaste(e: ClipboardEvent) {
		if (e.defaultPrevented) return;
		const target = e.target instanceof HTMLElement ? e.target : null;
		const inPrompt = !!target && target === textareaEl;
		if (!inPrompt) {
			if (!pasteAnywhere || showUpgradeCta || showSignupCta) return;
			if (target?.closest('input, textarea, select') || target?.isContentEditable) return;
		}
		const pasted = filesFromPaste(e.clipboardData);
		if (pasted.length === 0) return;
		// Before the busy check: otherwise a copied file's name lands in the box.
		e.preventDefault();
		if (isProcessing) return;
		const named = pasted.map(nameIfUnnamed);
		posthog.capture('files_pasted', {
			count: named.length,
			// Image data (a screenshot) rather than files copied from a folder.
			unnamed: named.some((f, i) => f !== pasted[i]),
			in_prompt: inPrompt
		});
		validateAndAddFiles(named);
		tick().then(() => textareaEl?.focus());
	}

	function handleFileSelect() {
		if (!fileInputEl?.files?.length) return;
		const selected = Array.from(fileInputEl.files);
		fileInputEl.value = '';
		validateAndAddFiles(selected);
	}

	function removeFile(i: number) {
		files = files.filter((_, idx) => idx !== i);
		batchTrim = null;
		if (files.length === 0) uploadMode = null;
	}

	// Consults the shared imagePreview cache first — for anything already
	// thumbnailed by the filePreviews effect above, this is a cache hit with no
	// extra decode. Only files that bypassed thumbnailing (shouldn't normally
	// happen for images reaching here) trigger a fresh decode.
	async function getDimensions(file: File): Promise<{ w: number; h: number }> {
		if (isPdf(file) || isVideoOrAudio(file)) return { w: 0, h: 0 };
		const preview = await getImagePreview(file);
		return { w: preview.width, h: preview.height };
	}

	function genMime(ext: string): string {
		switch (ext) {
			case 'png':
				return 'image/png';
			case 'webp':
				return 'image/webp';
			case 'avif':
				return 'image/avif';
			case 'jpg':
			case 'jpeg':
				return 'image/jpeg';
			case 'jxl':
				return 'image/jxl';
			default:
				return 'application/octet-stream';
		}
	}

	function genDimensions(url: string): Promise<{ w: number; h: number }> {
		return new Promise((resolve) => {
			const img = new Image();
			const timer = setTimeout(() => resolve({ w: 0, h: 0 }), 5000);
			img.onload = () => {
				clearTimeout(timer);
				resolve({ w: img.naturalWidth, h: img.naturalHeight });
			};
			img.onerror = () => {
				clearTimeout(timer);
				resolve({ w: 0, h: 0 });
			};
			img.src = url;
		});
	}

	function clearGenerated() {
		for (const g of generatedImages) URL.revokeObjectURL(g.url);
		generatedImages = [];
		generatedZipBlob = null;
	}

	// POST the parsed create params to core, which generates once and returns a ZIP
	// of the original + every format/size variant. Throws an Error carrying .status
	// so callers can map 403 (no account) / 429 (`limit` says which) to the right CTA.
	async function callGenerate(
		jwt: string | null,
		params: NonNullable<typeof createParams>
	): Promise<Blob> {
		const res = await fetch(`${API_URL}/v1/generate`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				...(jwt ? { Authorization: `Bearer ${jwt}` } : {})
			},
			body: JSON.stringify(params)
		});
		if (!res.ok) {
			const message =
				res.status === 403
					? 'AI images need a free account.'
					: res.status === 429
						? 'Not enough left for an AI image.'
						: 'Generation failed and nothing was charged. Please try again.';
			const err = new Error(message) as Error & { status?: number; limit?: string | null };
			err.status = res.status;
			err.limit = res.headers.get('X-Mochify-Limit');
			throw err;
		}
		return await res.blob();
	}

	// Unzip core's response into the preview gallery: original first, then variants
	// by ascending width. Dimensions are read client-side by loading each blob.
	async function buildGalleryFromZip(zipBlob: Blob) {
		const entries = unzipSync(new Uint8Array(await zipBlob.arrayBuffer()));
		clearGenerated();
		const names = generatedNames(Object.keys(entries), createParams?.prompt ?? '');
		// Re-packed under the same names the single downloads get. Stored, not
		// deflated: these are already-compressed images.
		generatedZipBlob = new Blob(
			[
				zipSync(
					Object.fromEntries(Object.entries(entries).map(([n, bytes]) => [names[n], bytes])),
					{ level: 0 }
				) as Uint8Array<ArrayBuffer>
			],
			{ type: 'application/zip' }
		);
		const imgs: GenImage[] = [];
		for (const [name, bytes] of Object.entries(entries)) {
			const ext = name.split('.').pop()?.toLowerCase() ?? '';
			const blob = new Blob([bytes], { type: genMime(ext) });
			const url = URL.createObjectURL(blob);
			const isOriginal = /^original\b/i.test(name);
			const dims = await genDimensions(url);
			const widthToken = name.replace(/\.[^.]+$/, '').match(/(\d+)w$/);
			const label = isOriginal
				? `Original · ${ext.toUpperCase()}`
				: `${ext.toUpperCase()} · ${dims.w || (widthToken ? widthToken[1] : '?')}w`;
			imgs.push({ name: names[name], label, url, blob, width: dims.w, height: dims.h, isOriginal });
		}
		imgs.sort((a, b) =>
			a.isOriginal === b.isOriginal ? a.width - b.width : a.isOriginal ? -1 : 1
		);
		generatedImages = imgs;
	}

	function downloadGen(g: GenImage) {
		void saveFile(g.blob, g.name);
	}

	function downloadAllGen() {
		if (!generatedZipBlob) return;
		void saveFile(generatedZipBlob, `${subjectSlug(createParams?.prompt ?? '')}.zip`);
	}

	// Re-run the same create job (another N tokens) without re-parsing the prompt.
	async function regenerate() {
		if (!createParams || isProcessing) return;
		isProcessing = true;
		processPhase = 'thinking';
		thinkingText = 'Regenerating your image…';
		agentOutcome = null;
		agentOutcomeText = '';
		agentOutcomeKey = undefined;
		const jwt = await getSessionToken();
		try {
			const zipBlob = await callGenerate(jwt, createParams);
			processPhase = 'packing';
			await buildGalleryFromZip(zipBlob);
			agentOutcome = 'success';
			agentOutcomeText = `Regenerated ${generatedImages.length} image${generatedImages.length === 1 ? '' : 's'} ✨`;
			posthog.capture('create_flow_regenerated', { outputs: generatedImages.length });
		} catch (e) {
			const status = (e as { status?: number })?.status;
			if (status === 403 || status === 429)
				openLimitCta(!!jwt && status === 429, (e as { limit?: string })?.limit, true);
			else
				showStatus(
					'error',
					e instanceof Error ? e.message : 'Generation failed. Please try again.'
				);
			posthog.capture('create_flow_regenerated', { failed: true });
		} finally {
			isProcessing = false;
			processPhase = 'idle';
		}
	}

	// Prewarm the session token on user intent (file add / textarea focus) so the
	// JWT is already resolved by submit time. getSessionToken() only dedupes
	// in-flight calls — it doesn't cache the value — so we hold the promise here
	// and reuse it. Reset after each submit (see finally) so a later sign-in/out
	// re-warms with a fresh token.
	let warmedAuth: Promise<string | null> | null = null;
	function warmAuth() {
		if (!warmedAuth) {
			warmedAuth = getSessionToken();
			checkTokenLimit();
		}
	}

	// Upfront quota check (same pattern as ImageUpload): resolved on user intent
	// via warmAuth() so submit() can wall a known-exhausted user synchronously,
	// before the thinking animation and NLP round trip. Server 429s stay the
	// source of truth — a failed or stale check just leaves the gate open.
	let availableTokens: number = $state(Infinity);
	let hasCheckedTokens: boolean = $state(false);
	// The caller's own monthly allowance. 0 for an extra account on a browser that
	// already had one, which must not be told it used 25.
	let allowance: number = $state(FREE_PLAN_QUOTA);
	let isAuthenticated: boolean = $state(false);
	// Shown only when it has something to change.
	let blendedThisSession = $state(false);
	let showAiStyle = $derived(
		isAuthenticated &&
			uploadMode === 'image' &&
			files.length > 0 &&
			(aiStyle === 'exact' ||
				blendedThisSession ||
				/\b(background|backdrop|scene|setting|studio|place (it|this|them)|put (it|this|them)|on a |in a |fondo|escena|ponlo|coloca|fond|arrière-plan|scène|mets|fundo|cenário|coloque|hintergrund|szene)\b|背景|シーン/i.test(
					prompt
				))
	);
	async function checkTokenLimit() {
		try {
			const jwt = await (warmedAuth ?? getSessionToken());
			isAuthenticated = !!jwt;
			const res = await fetch(`${WORKER_URL}/v1/usage`, {
				headers: jwt ? { Authorization: `Bearer ${jwt}` } : {}
			});
			if (!res.ok) throw new Error('checkTokens failed');
			const data = (await res.json()) as UsageResponse;
			availableTokens = resolveRemaining(data, !jwt);
			allowance = data.quota ?? FREE_PLAN_QUOTA;
			hasCheckedTokens = true;
		} catch {
			hasCheckedTokens = false;
		}
	}

	// Map a failed /v1/prompt response to a user-facing error. At temperature 0.2
	// the model isn't deterministic, so retrying the same prompt may now succeed —
	// the copy offers both "try again" and "rephrase". The worker reports unusable
	// output as a 422; older deployments used a 502, hence the body sniff alongside
	// the status check.
	// A 429 from the prompt service is a PROMPT limit, not the image allowance.
	// Showing the upgrade prompt for it told signed-in users with images left
	// that they had run out, so a limit the worker names (`reason`) shows the
	// worker's own sentence instead; it says the images are untouched and when
	// prompts reset. An anonymous caller at the monthly cap still gets the
	// sign-up prompt, because signing in is what raises it.
	async function handleNlpLimit(res: Response, signedIn: boolean): Promise<void> {
		const body = (await res.json().catch(() => null)) as {
			error?: string;
			reason?: string;
		} | null;
		const named = body?.reason === 'nlp_month' || body?.reason === 'nlp_rate';
		if (named && body?.error && (signedIn || body.reason === 'nlp_rate')) {
			showStatus('error', body.error);
			posthog.capture('nlp_limit_hit', { reason: body.reason, signed_in: signedIn });
			return;
		}
		if (signedIn) showUpgradeCta = true;
		else showSignupCta = true;
	}

	async function nlpError(res: Response): Promise<Error> {
		const body = (await res.json().catch(() => null)) as { error?: string } | null;
		if (res.status >= 500 && body?.error !== 'AI returned invalid format') {
			const e: any = new Error(t.errorServer);
			// The prompt service answered with an error: the files are untouched, so
			// this is the nlp-unreachable case, not an upload failure.
			e.errorKey = 'nlp_unreachable';
			return e;
		}
		// Deliberately unkeyed: the model asking for a clearer instruction is not a
		// failure the guide can help with, and pointing at it would be noise.
		return new Error(t.errorParse);
	}

	// "Compress anyway" on a noop: re-submit the same prompt and take the plan
	// as given. The parse is answered from the AI Gateway cache and a noop costs
	// no NLP quota, so the only extra work is re-staging the files.
	function runDefaultPlan() {
		if (isProcessing) return;
		acceptDefaultPlan = true;
		noopOffered = false;
		posthog.capture('magic_flow_noop_accepted', { files: files.length });
		submit();
	}

	function runUpscale() {
		if (isProcessing || !upscaleOffered) return;
		acceptUpscale = true;
		posthog.capture('upscale_offer_accepted', { edge: upscaleOffered.edge ?? null });
		upscaleOffered = null;
		submit();
	}

	function runExtend() {
		if (isProcessing || !extendOffered) return;
		acceptExtend = true;
		posthog.capture('extend_offer_accepted', { shape: extendOffered.shape });
		extendOffered = null;
		submit();
	}

	// "Just crop": the plan the worker sent, without asking again.
	function declineExtend() {
		if (isProcessing || !extendOffered) return;
		skipExtend = true;
		posthog.capture('extend_offer_declined', { shape: extendOffered.shape });
		extendOffered = null;
		submit();
	}

	// "Keep original size": the same as "Compress anyway", minus the size.
	function declineUpscale() {
		if (isProcessing) return;
		acceptDefaultPlan = true;
		upscaleOffered = null;
		posthog.capture('upscale_offer_declined');
		submit();
	}

	// "Allow": turns on the same setting as the dashboard switch, then runs the
	// prompt again. The worker checks the saved setting, not this click.
	async function allowAiPhoto() {
		if (isProcessing || savingAiOptin || !aiPhotoAsk) return;
		const kind = aiPhotoAsk;
		savingAiOptin = true;
		let saved = false;
		try {
			const res = await fetch('/api/ai-optin', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ optin: true })
			});
			saved = res.ok;
		} catch {
			// Reported below.
		}
		savingAiOptin = false;
		if (!saved) {
			agentOutcome = 'error';
			agentOutcomeText = `That setting couldn't be saved. Nothing went to ${kind === 'extend' ? 'the AI model' : 'Google'} and nothing was charged. Try again.`;
			return;
		}
		posthog.capture('ai_thirdparty_optin_changed', { optin: true, source: 'flow', kind });
		aiPhotoAsk = null;
		// The yes to the extend was one-shot and spent on the run that asked.
		if (kind === 'extend') acceptExtend = true;
		submit();
	}

	// Keeps the photo here: a cut-out for a background, nothing for an edit.
	function declineAiPhoto() {
		if (isProcessing || savingAiOptin || !aiPhotoAsk) return;
		const kind = aiPhotoAsk;
		aiPhotoAsk = null;
		posthog.capture('ai_photo_declined', { kind });
		if (kind === 'blend') {
			setAiStyle('exact');
			submit();
		} else if (kind === 'extend') {
			// Nothing sent: the crop that was asked for runs instead.
			skipExtend = true;
			submit();
		} else {
			agentOutcome = null;
			agentOutcomeText = '';
			agentMessage =
				'OK, I left it alone. Your photo was not sent to Google and nothing was charged.';
		}
	}

	function runAiBackgrounds() {
		if (isProcessing || !aiCostOffer) return;
		acceptAiCost = true;
		posthog.capture('ai_background_cost_accepted', aiCostOffer);
		aiCostOffer = null;
		submit();
	}

	async function submit() {
		if (!prompt.trim() || isProcessing) return;
		const runDefault = acceptDefaultPlan;
		acceptDefaultPlan = false;
		const aiCostAccepted = acceptAiCost;
		acceptAiCost = false;
		const upscaleAccepted = acceptUpscale;
		acceptUpscale = false;
		const extendAccepted = acceptExtend;
		acceptExtend = false;
		const extendSkipped = skipExtend;
		skipExtend = false;

		// A prompt with no files attached can only mean one thing — generate a new
		// image from scratch. Route it to the text-to-image "create" flow.
		const isCreate = files.length === 0;
		const submitMode: PromptMode = isCreate ? 'create' : uploadMode!;

		// An example loaded as it stands, with the wrong sort of file or none. It
		// would otherwise run half-understood on a photo, or be read as a request
		// to generate an image. Once edited, the words are theirs and it runs.
		const needs = loadedExample?.text === prompt.trim() ? loadedExample.kind : undefined;
		if (needs && needs !== submitMode) {
			const a = { image: 'an image', pdf: 'a PDF', video: 'a video or audio file' };
			posthog.capture('flow_example_mismatch', {
				example: prompt.trim(),
				needs,
				has: isCreate ? 'nothing' : submitMode
			});
			showStatus(
				'error',
				isCreate
					? `Add ${a[needs]} first, then send it.`
					: `That example is for ${a[needs]}. Swap your file for one, or tell me what you'd like done with this.`
			);
			return;
		}

		// "same again" and friends, resolved here rather than by the model. The
		// substitution is written back into the box before anything else runs, so
		// the user sees exactly which instruction is about to be carried out
		// instead of trusting that we guessed right.
		if (isRepeatPhrase(prompt)) {
			const previous =
				lastSubmitted?.mode === submitMode
					? { entry: lastSubmitted, source: 'session' }
					: (() => {
							const stored = lastPromptForMode(promptHistory, submitMode);
							return stored ? { entry: stored, source: 'history' } : null;
						})();

			if (!previous) {
				posthog.capture('prompt_repeat_missed', { mode: submitMode, has_files: !isCreate });
				showStatus(
					'error',
					isCreate
						? "Attach some files first and I'll repeat your last instruction."
						: "Nothing to repeat yet. Tell me what you'd like done with these."
				);
				return;
			}

			posthog.capture('prompt_repeat_resolved', { mode: submitMode, source: previous.source });
			prompt = previous.entry.text;
			await tick();
			// The recalled instruction is usually longer than "same again", so the
			// box has to grow to it. No focus() here: pulling the keyboard up on a
			// phone as processing starts would cover the progress it is about to show.
			autoGrow();
		}

		lastSubmitted = { text: prompt.trim(), mode: submitMode };

		// Only fires where the box was pre-filled (today: /fr/flow). The pilot's
		// 12-week question is whether a pre-written prompt is a starting point or
		// just the thing people press go on, so record which of the two happened
		// and nothing else — the prompt text is not sent.
		if (initialPrompt) {
			posthog.capture('flow_prompt_edited', {
				edited: prompt.trim() !== initialPrompt.trim(),
				mode: submitMode
			});
		}

		// Recorded here, before the plan and quota gates below, because a prompt
		// that hit a paywall is exactly the one the user wants back after they
		// upgrade. Exiting history mode too: the text has been used.
		if (rememberPrompts) {
			promptHistory = rememberPrompt(promptHistory, prompt, submitMode);
		}
		historyIndex = -1;

		// AI images are open to every account, but not to guests. Asked here, before
		// the thinking animation and the parse, once we know there is no session;
		// until then the backend's 403 is what decides.
		if (isCreate && hasCheckedTokens && !isAuthenticated) {
			openLimitCta(false, null, true);
			posthog.capture('create_flow_gated', { plan: userPlan });
			return;
		}
		if (isCreate && hasCheckedTokens && availableTokens < AI_CREDITS + 1) {
			openLimitCta(true, 'credits', true);
			return;
		}

		// Known-exhausted quota → wall immediately, before the thinking animation
		// starts. Video is exempt (processed client-side, no core tokens) and
		// create is covered by the gate above. The cached count can be stale,
		// so the in-flight pre-flight + 429 handling below remain the backstop.
		if (
			!isCreate &&
			uploadMode !== 'video' &&
			hasCheckedTokens &&
			Number.isFinite(availableTokens) &&
			files.length > availableTokens
		) {
			if (isAuthenticated) {
				upgradeCtaMode = 'quota';
				showUpgradeCta = true;
			} else {
				showSignupCta = true;
			}
			posthog.capture(isAuthenticated ? 'upgrade_cta_shown' : 'signup_cta_shown', {
				trigger: 'preflight_no_tokens',
				...limitContext()
			});
			return;
		}

		// Flip into the thinking state synchronously on click so the progress bar
		// animates immediately, rather than waiting on the auth + quota pre-flight
		// round-trips below. If the pre-flight fails (or hits a quota wall) the
		// finally block resets the UI, so the bar just flashes briefly.
		isProcessing = true;
		processPhase = 'thinking';
		runStartedAt = Date.now();
		runOutcome = null;
		uploadPercent = 0;
		speculating = false;
		completedFiles = 0;
		inputCount = 0;
		bucketStored = 0;
		bucketFallbacks = 0;
		missedTargets = [];
		scaledTargets = [];
		hitRateLimit = false;
		upgradeCtaMode = 'quota';
		agentMessage = '';
		resultPose = null;
		agentOutcome = null;
		agentOutcomeText = '';
		agentOutcomeKey = undefined;
		skippedRequests = [];
		noopOffered = false;
		upscaleOffered = null;
		extendOffered = null;
		sizeNote = '';
		aiCostOffer = null;
		aiPhotoAsk = null;
		blendNote = null;
		showAiNudge = false;
		signupCtaMode = 'quota';
		failedFiles = [];
		clearGenerated();

		const thinkingMessages = isCreate
			? ['Imagining your image…', 'Composing the scene…', 'Rendering with AI…']
			: uploadMode === 'pdf'
				? ['Reading your request…', 'Planning the transform…']
				: uploadMode === 'video'
					? ['Reading your request…', 'Planning the conversion…']
					: ['Reading your request…', 'Planning the squish…'];

		thinkingText = thinkingMessages[0];
		let msgIdx = 1;

		// Speculative upload. Declared out here so the `finally` below can call
		// abandon() on every exit path — quota wall, NLP error, blocked prompt,
		// thrown exception — without each of them having to remember to.
		let stager: Stager = noStager();
		// Bytes the speculative pass has already put on the wire. Lives out here
		// because staging starts before the upload loop's own counter exists.
		let speculativeBytes = 0;

		const msgInterval = setInterval(() => {
			if (processPhase === 'thinking') {
				thinkingText = thinkingMessages[msgIdx % thinkingMessages.length];
				msgIdx++;
			}
		}, 900);

		try {
			const jwt = await (warmedAuth ?? getSessionToken());

			// ── Text-to-image create mode (no files attached) ─────────────────────
			// Mistral rewrites the prompt + extracts formats/sizes/aspect, then core
			// generates once and returns a ZIP of the original + variants.
			if (isCreate) {
				const nlpResponse = await fetch(`${WORKER_URL}/v1/prompt`, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						...(jwt ? { Authorization: `Bearer ${jwt}` } : {})
					},
					body: JSON.stringify({
						prompt: prompt.trim(),
						fileData: [],
						mode: 'create',
						...(locale ? { locale } : {})
					})
				});
				if (!nlpResponse.ok) {
					if (nlpResponse.status === 429) {
						await handleNlpLimit(nlpResponse, !!jwt);
						return;
					}
					throw await nlpError(nlpResponse);
				}
				const cd = (await nlpResponse.json()) as {
					agent_message?: string;
					create?: {
						prompt: string;
						aspect: string;
						formats: string[];
						sizes: { width: number; height: number }[];
						blocked: boolean;
					};
				};
				agentMessage = cd.agent_message || '';
				const c = cd.create;
				if (!c || c.blocked || !c.prompt) {
					// The worker also blocks "convert to webp" with nothing attached, and
					// its message asks for the files.
					agentOutcome = 'error';
					agentOutcomeText = 'No image was made and nothing was charged.';
					posthog.capture('create_flow_blocked');
					return;
				}
				createParams = {
					prompt: c.prompt,
					aspect: c.aspect,
					formats: c.formats ?? [],
					sizes: c.sizes ?? []
				};
				posthog.capture('create_flow_submitted', {
					authed: !!jwt,
					plan: userPlan,
					credits: createCost(createParams),
					formats: createParams.formats.length,
					sizes: createParams.sizes.length
				});

				try {
					const zipBlob = await callGenerate(jwt, createParams);
					processPhase = 'packing';
					await buildGalleryFromZip(zipBlob);
					agentOutcome = 'success';
					agentOutcomeText = `Generated ${generatedImages.length} image${generatedImages.length === 1 ? '' : 's'} ✨`;
					posthog.capture('create_flow_completed', { outputs: generatedImages.length });
					onSuccess?.();
				} catch (e) {
					const status = (e as { status?: number })?.status;
					if (status === 403 || status === 429) {
						openLimitCta(!!jwt && status === 429, (e as { limit?: string })?.limit, true);
					} else {
						agentOutcome = 'error';
						agentOutcomeText = e instanceof Error ? e.message : 'Generation failed.';
						showStatus(
							'error',
							e instanceof Error ? e.message : 'Generation failed. Please try again.'
						);
					}
					posthog.capture('create_flow_completed', { failed: true });
				}
				return;
			}

			// Pre-flight quota check — skipped for video mode (processed client-side, no core tokens used).
			// `preflightRemaining` is kept in scope for a second, stricter gate after
			// the NLP parse reveals the true variant count (multi-variant requests
			// are charged their full count atomically, so remaining < variants would
			// 429 the whole request).
			let preflightRemaining = Infinity;
			if (uploadMode !== 'video') {
				try {
					const tokenRes = await fetch(`${WORKER_URL}/v1/usage`, {
						headers: jwt ? { Authorization: `Bearer ${jwt}` } : {}
					});
					if (tokenRes.ok) {
						const tokenData = (await tokenRes.json()) as UsageResponse;
						preflightRemaining = resolveRemaining(tokenData, !jwt);
						if (preflightRemaining < files.length) {
							// A newer count than the page had, and what the modal goes by.
							availableTokens = preflightRemaining;
							allowance = tokenData.quota ?? FREE_PLAN_QUOTA;
							hasCheckedTokens = true;
							if (jwt) showUpgradeCta = true;
							else showSignupCta = true;
							return;
						}
					}
				} catch {
					// Non-blocking — proceed if checkTokens fails
				}
			}

			// For magic_flow_completed: the whole run, and the /v1/prompt part of it.
			const submittedAt = performance.now();
			posthog.capture('magic_flow_submitted', {
				files: files.length,
				authed: !!jwt,
				prompt_length: prompt.length,
				...promptOrigin()
			});

			// ── Speculative upload ────────────────────────────────────────────────
			// Start pushing bytes NOW, in parallel with the parse below, instead of
			// waiting 1.5-2s to learn params that do not affect the bytes at all.
			// Only the plain image → squish path qualifies: PDF and video are routed
			// elsewhere entirely, and an images→PDF prompt uses the multipart create
			// flow rather than per-file squish. All three are knowable here, before
			// the parse, so this costs nothing to check.
			//
			// Staged bytes are counted into the same uploadedBytes total the upload
			// loop below maintains, so the progress bar is already partly (often
			// fully) filled by the time it flips to 'uploading'.
			if (
				uploadMode === 'image' &&
				!/\bpdfs?\b/i.test(prompt) &&
				files.length > 0 &&
				shouldSpeculate()
			) {
				// The progress bar is hidden behind the 'thinking' display phase
				// while this runs, but uploadPercent must track it anyway: the
				// instant the phase flips to 'uploading' the bar reads this value,
				// and staged files fire no upload events of their own afterwards.
				// Without this it showed 0% for work that was already done — and
				// kept showing it, since a fully-staged batch never uploads again.
				const speculativeTotal = files.reduce((sum, f) => sum + f.size, 0);
				stager = startStaging(
					files,
					API_URL,
					jwt,
					(delta) => {
						speculativeBytes += delta;
						if (speculativeTotal > 0) {
							uploadPercent = Math.min(
								Math.round((speculativeBytes / speculativeTotal) * 100),
								100
							);
						}
					},
					// Resumable staging (see $lib/uploadWs): a drop mid-parse costs one
					// frame, not the file. Falls back to the single-POST stage itself.
					{ transport: 'ws', onRetryStateChange: (retrying) => (isRetrying = retrying) }
				);
				speculating = stager.eligible > 0;
			}

			const fileDetails = await Promise.all(
				files.map(async (f) => {
					if (isPdf(f) || isVideoOrAudio(f)) return { name: f.name };
					const dims = await getDimensions(f);
					const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
					return { name: f.name, format: ext, width: dims.w, height: dims.h };
				})
			);

			// Images in, PDF out: when the user has images attached and the prompt
			// asks for a PDF, route to the imgpdf NLP mode + multipart create flow.
			const imagesToPdf = uploadMode === 'image' && /\bpdfs?\b/i.test(prompt);

			// 'lossless-formats': this client forwards the worker's losslessFormats
			// as core's lossless=<list> (below), so "lossless JPEG XL and an AVIF"
			// can be delivered as asked. Clients that do not say so (the CLI, the
			// extension) keep the all-or-nothing `lossless` they understand.
			// 'upscale': this client sends `upscale` on to core and shows the offer.
			// 'ai-photo': it can run AI blends and edits, and asks before the first.
			// 'ai-extend': it can run generate=extend and shows `extendOffer`. Left
			// out for the one run after "Just crop", so the offer is not made again.
			const nlpBody: Record<string, unknown> = {
				prompt: prompt.trim(),
				fileData: fileDetails,
				features: [
					'lossless-formats',
					'upscale',
					'ai-photo',
					...(extendSkipped ? [] : ['ai-extend'])
				]
			};
			if (aiStyle === 'exact') nlpBody.aiPhoto = 'exact';
			if (upscaleAccepted) nlpBody.upscale = true;
			if (extendAccepted) nlpBody.extend = true;
			if (locale) nlpBody.locale = locale;
			if (uploadMode === 'pdf') nlpBody.mode = 'pdf';
			else if (uploadMode === 'video') nlpBody.mode = 'video';
			else if (imagesToPdf) nlpBody.mode = 'imgpdf';

			const nlpResponse = await fetch(`${WORKER_URL}/v1/prompt`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					...(jwt ? { Authorization: `Bearer ${jwt}` } : {})
				},
				body: JSON.stringify(nlpBody)
			});

			if (!nlpResponse.ok) {
				if (nlpResponse.status === 429) {
					await handleNlpLimit(nlpResponse, !!jwt);
					return;
				}
				throw await nlpError(nlpResponse);
			}

			const parsedData = (await nlpResponse.json()) as {
				agent_message?: string;
				unsupported?: string[];
				noop?: boolean;
				upscaleOffer?: { files: number; edge?: number; ask?: boolean };
				extendOffer?: { files: number; shape: string; ask?: boolean };
				aiPhotoAsk?: 'blend' | 'edit' | 'extend';
				upscaleCapped?: number;
				upscaleTooLarge?: number;
				files?: {
					name: string;
					outputFormat?: string;
					extractAudio?: boolean;
					[key: string]: any;
				}[];
				pdf?: {
					op: string;
					type: string;
					dpi: number;
					quality: number;
					maxWidth?: number;
					page?: string;
					combine?: boolean;
				};
			};
			const plannedAt = performance.now();
			agentMessage = parsedData.agent_message || '';

			// Read here, ahead of the mode branches, so image, PDF and video all
			// get it: the PDF branch returns before the image path's shared setup.
			skippedRequests = Array.isArray(parsedData.unsupported)
				? parsedData.unsupported.filter((s) => typeof s === 'string')
				: [];
			if (skippedRequests.length) {
				posthog.capture('magic_flow_unsupported', {
					mode: nlpBody.mode ?? 'image',
					count: skippedRequests.length,
					...promptOrigin()
				});
			}

			// Sizes that could not be had as asked. Worth a line of its own: the files
			// come back looking like a success either way.
			const offer = parsedData.upscaleOffer;
			const notes: string[] = [];
			if (parsedData.upscaleCapped)
				notes.push('Upscaling stops at 2x, so this is as large as it goes.');
			if (parsedData.upscaleTooLarge)
				notes.push(
					`${parsedData.upscaleTooLarge === 1 ? 'One image is' : `${parsedData.upscaleTooLarge} images are`} already over 2 megapixels, which is the limit for upscaling.`
				);
			if (offer && !offer.ask)
				notes.push(
					`${offer.files === 1 ? 'One image is' : `${offer.files} images are`} smaller than that and kept at original size. To enlarge, say "upscale to ${offer.edge ? `${offer.edge}px` : '2x'}".`
				);
			const xOffer = parsedData.extendOffer;
			if (xOffer && !xOffer.ask)
				notes.push(
					`A ${xOffer.shape} crop cuts away most of ${xOffer.files === 1 ? 'one image' : `${xOffer.files} images`}. To keep everything and fill the sides with AI instead, say "extend to ${xOffer.shape}".`
				);
			sizeNote = notes.join(' ');

			// This would send the photo to Google and the account has not allowed that.
			// Nothing has been uploaded to anyone else or charged at this point.
			if (parsedData.aiPhotoAsk) {
				// The plan's own message ("Changing the dress to red") and the green tick
				// read as if it had already run, so this stays neutral and asks instead.
				aiPhotoAsk = parsedData.aiPhotoAsk;
				agentMessage =
					aiPhotoAsk === 'blend'
						? 'Before I make this background, one question.'
						: aiPhotoAsk === 'extend'
							? 'Before I extend this, I need your OK.'
							: 'Before I make this edit, I need your OK.';
				posthog.capture('ai_photo_asked', { kind: aiPhotoAsk, plan: userPlan });
				return;
			}

			// One image, asked for a shape it would mostly be cropped out of. Ask
			// before cropping it: nothing has been charged at this point.
			if (xOffer?.ask && !runDefault) {
				agentMessage = `A ${xOffer.shape} crop would cut away most of this image.`;
				agentOutcome = 'success';
				agentOutcomeText =
					'Nothing has been charged yet. Crop it, or keep all of it and let AI fill the sides?';
				extendOffered = { shape: xOffer.shape };
				posthog.capture('extend_offered', { shape: xOffer.shape });
				return;
			}

			// One image, asked for larger than it is. Ask rather than return it at a
			// size nobody asked for: nothing has been charged at this point.
			if (offer?.ask && !runDefault) {
				agentOutcome = 'success';
				agentOutcomeText = 'Nothing has been charged yet. Want it enlarged?';
				upscaleOffered = { edge: offer.edge };
				posthog.capture('upscale_offered', { edge: offer.edge ?? null });
				return;
			}

			// Nothing to do. Stop before any upload is completed: the speculative
			// stage is abandoned in `finally`, and tokens are only charged at
			// complete, so the user pays nothing for a prompt we did not understand.
			if (parsedData.noop && !runDefault) {
				if (!agentMessage) agentMessage = "I couldn't find anything to change in that.";
				agentOutcome = 'error';
				agentOutcomeText =
					'Nothing was processed and nothing was charged. Try something like "webp at 1200px", or just compress the files as they are.';
				noopOffered = true;
				posthog.capture('magic_flow_noop', {
					files: files.length,
					unsupported: skippedRequests.length
				});
				return;
			}

			// ── Images → PDF mode (multipart create) ──────────────────────────────
			if (imagesToPdf) {
				const pdfConfig = parsedData.pdf!;
				const page = pdfConfig.page ?? 'fit';
				const quality = pdfConfig.quality ?? 85;
				// combine=false → one PDF per image; the backend answers with a ZIP.
				const combine = pdfConfig.combine !== false;
				const totalImages = files.length;
				const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
				totalFiles = totalImages;
				processPhase = 'uploading';
				uploadPercent = 0;

				const form = new FormData();
				for (const f of files) form.append('images', f, f.name);

				const params = new URLSearchParams({
					op: 'create',
					page,
					quality: String(quality),
					combine: combine ? '1' : '0'
				});

				// combine=0 returns a ZIP of one PDF per image, which core refuses to
				// file into a bucket or Drive folder — so only the combined document
				// can be sent to a destination.
				const imgPdfDest =
					canSaveRemote && destination !== 'download' && combine ? destination : null;
				const imgPdfRemoteIgnored = canSaveRemote && destination !== 'download' && !combine;
				if (imgPdfDest) {
					params.set('dest', imgPdfDest);
					params.set('name', 'mochified.pdf');
				}

				// Set when core could not file the result and handed the PDF back
				// instead; see $lib/delivery.
				let imgPdfDeliveryError: string | null = null;
				let imgPdfFellBack = false;

				try {
					const blob = await withRetry(
						() =>
							new Promise<Blob>((resolve, reject) => {
								processPhase = 'uploading';
								uploadPercent = 0;
								const xhr = new XMLHttpRequest();
								xhr.open('POST', `${API_URL}/v1/pdf?${params}&${FLOW_CLIENT}`);
								if (jwt) xhr.setRequestHeader('Authorization', `Bearer ${jwt}`);
								// No Content-Type — the browser sets the multipart boundary.
								xhr.responseType = 'blob';
								xhr.upload.onprogress = (e) => {
									if (totalBytes > 0)
										uploadPercent = Math.min(Math.round((e.loaded / totalBytes) * 100), 100);
								};
								xhr.upload.onload = () => {
									processPhase = 'processing';
								};
								xhr.onload = () => {
									uploadPercent = 100;
									if (xhr.status >= 200 && xhr.status < 300) {
										imgPdfDeliveryError = xhr.getResponseHeader('X-Mochify-Bucket-Error');
										resolve(xhr.response as Blob);
										return;
									}
									const status = xhr.status;
									const reader = new FileReader();
									reader.onload = () => {
										const text = (reader.result as string)?.trim() || '';
										const err: any = new Error(text || `PDF creation failed (Status: ${status})`);
										err.status = status;
										reject(err);
									};
									reader.onerror = () => {
										const err: any = new Error(`PDF creation failed (Status: ${status})`);
										err.status = status;
										reject(err);
									};
									reader.readAsText(xhr.response as Blob);
								};
								xhr.onerror = () => {
									const err: any = new Error('Lost connection while creating your PDF');
									err.retryable = true;
									reject(err);
								};
								xhr.send(form);
							}),
						'imgpdf_flow',
						2,
						1000,
						(retrying) => (isRetrying = retrying)
					);

					processPhase = 'downloading';

					// A receipt means it was filed. Anything else IS the PDF — core
					// hands the work back rather than losing it when a destination
					// write fails — so fall through to the download below.
					imgPdfFellBack = !!imgPdfDest && !(await wasStored(blob));
					if (imgPdfDest && !imgPdfFellBack) {
						completedFiles = totalImages;
						prompt = '';
						files = [];
						uploadMode = null;
						if (fileInputEl) fileInputEl.value = '';
						resultPose = 'done';
						posthog.capture('imgpdf_flow_completed', {
							images: totalImages,
							files: totalImages,
							failed: 0,
							page,
							combine,
							dest: imgPdfDest
						});
						showStatus(
							'success',
							`PDF created from ${totalImages} image${totalImages > 1 ? 's' : ''} and saved to ${
								destination === 'drive' ? 'Google Drive' : destinationName
							}! ✨`
						);
						onSuccess?.();
						return;
					}

					// Separate PDFs come back as a ZIP; a combined document as a single PDF.
					const isZip = blob.type.includes('zip');
					deliverFile(blob, isZip ? 'mochified-pdfs.zip' : 'mochified.pdf');

					completedFiles = totalImages;
					prompt = '';
					files = [];
					uploadMode = null;
					if (fileInputEl) fileInputEl.value = '';

					// Same rule as image runs: a delivery fallback is still a full success.
					resultPose = 'done';
					posthog.capture('imgpdf_flow_completed', {
						images: totalImages,
						files: totalImages,
						failed: 0,
						page,
						combine,
						delivery_fell_back: imgPdfFellBack || undefined
					});
					// Still 'success': the PDF exists and the user has it — only its
					// destination changed, which the note explains.
					showStatus(
						'success',
						imgPdfFellBack
							? `PDF created. ${deliveryNote(
									imgPdfDeliveryError,
									imgPdfDest === 'drive' ? 'Google Drive' : destinationName
								)}`
							: imgPdfRemoteIgnored
								? `${totalImages} PDFs created and zipped. A zip can't be filed into ${
										destination === 'drive' ? 'Google Drive' : destinationName
									}, so it downloaded instead.`
								: isZip
									? `${totalImages} PDFs created and zipped! ✨`
									: `PDF created from ${totalImages} image${totalImages > 1 ? 's' : ''}! ✨`
					);
					onSuccess?.();
				} catch (e: any) {
					if (e?.status === 429) {
						if (jwt) showUpgradeCta = true;
						else showSignupCta = true;
					} else if (e?.status === 403) {
						showUpgradeCta = true;
					} else {
						posthog.capture('imgpdf_flow_completed', {
							images: totalImages,
							files: 0,
							failed: totalImages,
							all_failed: true
						});
						showStatus(
							'error',
							e instanceof Error ? e.message : 'PDF creation failed. Please try again.'
						);
					}
				}
				return;
			}
			// ── end Images → PDF mode ─────────────────────────────────────────────

			// ── PDF mode ──────────────────────────────────────────────────────────
			if (uploadMode === 'pdf') {
				const pdfConfig = parsedData.pdf!;

				// Free covers compress and extract only. Stopped here, before any upload: core
				// would refuse it with a 403 after the whole file had gone up. The
				// plan's message ("Splitting your PDF") would read as if it ran.
				if (userPlan === 'free' && !PDF_OPEN_OPS.includes(pdfConfig.op)) {
					agentMessage = '';
					upgradeCtaMode = 'pdf';
					showUpgradeCta = true;
					posthog.capture('pdf_flow_gated', {
						plan: userPlan,
						files: files.length,
						op: pdfConfig.op
					});
					return;
				}

				// Page gate, applied before a single byte goes up: 200 pages
				// absolutely, less by plan and op (see pdfPageCap). The count came
				// free with the tray thumbnail (pdf.js reports numPages), so a
				// document core is certain to refuse is failed locally instead of
				// after a 90MB upload. A document whose count could not be read is
				// passed through untouched — core decides, as it did before.
				const pageCap = Math.min(
					pdfPageCap(userPlan, pdfConfig.op) ?? PDF_MAX_PAGES,
					PDF_MAX_PAGES
				);
				const pdfFiles: File[] = [];
				let blockedByPlanCap = false;
				for (const file of files) {
					if (userPlan === 'free' && file.size > PDF_FREE_BYTES) {
						blockedByPlanCap = true;
						failedFiles = [
							...failedFiles,
							{ name: file.name, reason: 'Over the 20 MB per PDF that Free covers.' }
						];
						continue;
					}
					const { pages } = await getPdfPreview(file);
					if (pages !== null && pages > pageCap) {
						if (pages <= PDF_MAX_PAGES) blockedByPlanCap = true;
						failedFiles = [
							...failedFiles,
							{
								name: file.name,
								reason:
									pages > PDF_MAX_PAGES
										? `${pages} pages, over the ${PDF_MAX_PAGES}-page limit.`
										: `${pages} pages, but your plan processes ${pageCap} pages per PDF.`
							}
						];
						continue;
					}
					pdfFiles.push(file);
				}
				if (pdfFiles.length === 0) {
					// The files stay in the tray: upgrading is the obvious next move
					// for a plan cap, and making someone re-attach after it would be
					// gratuitous.
					posthog.capture('pdf_flow_page_gated', {
						files: files.length,
						plan: userPlan ?? undefined,
						op: pdfConfig.op
					});
					if (blockedByPlanCap) {
						upgradeCtaMode = 'pdf_limit';
						showUpgradeCta = true;
					}
					showStatus('error', failedFiles[0]?.reason ?? 'This PDF is too long to process.');
					return;
				}

				processPhase = 'uploading';
				totalFiles = pdfFiles.length;
				const totalPdfFiles = files.length;
				const totalBytes = pdfFiles.reduce((sum, f) => sum + f.size, 0);
				let uploadedBytes = 0;
				let processedPdfs = 0;
				let lastSavedPct: number | null = null;
				let pdfStored = 0;
				// Files core could not file, which downloaded instead; see $lib/delivery.
				let pdfDeliveryFallbacks = 0;
				let pdfDeliveryError: string | null = null;

				// Latched once for the whole run, same as the image path: toggling
				// the switch mid-flight must not split a batch across destinations.
				//
				// Only op=optimize and op=merge return a single PDF. extract,
				// rasterize and split answer with a ZIP, which core refuses to file
				// into a bucket or Drive folder under a made-up name — so those fall
				// back to downloading, and say so rather than silently ignoring the
				// toggle.
				const singlePdfOut = pdfConfig.op === 'optimize' || pdfConfig.op === 'merge';
				const pdfRemoteDest =
					canSaveRemote && destination !== 'download' && singlePdfOut ? destination : null;
				const remoteIgnored = canSaveRemote && destination !== 'download' && !singlePdfOut;

				// Merging is ONE request carrying every PDF (multipart, in tray
				// order), where every other op is one request per file.
				if (pdfConfig.op === 'merge' && pdfFiles.length < 2) {
					showStatus('error', 'Attach at least two PDFs to merge them into one.');
					return;
				}

				// Resolves the saving alongside the blob: op=optimize's whole point is
				// how much smaller the file got, and that only exists in a response
				// header (exposed via Access-Control-Expose-Headers in core's Cors.h).
				// One upload: a single PDF, or (op=merge) every PDF as multipart parts.
				type PdfUpload = { body: Blob | FormData; size: number; label: string };
				const pdfXhr = (
					upload: PdfUpload,
					params: URLSearchParams,
					onUploadEnd?: () => void
				): Promise<{ blob: Blob; savedPct: number | null; deliveryError: string | null }> =>
					withRetry(
						() =>
							new Promise((resolve, reject) => {
								processPhase = 'uploading';
								const xhr = new XMLHttpRequest();
								xhr.open('POST', `${API_URL}/v1/pdf?${params}&${FLOW_CLIENT}`);
								// FormData sets its own multipart boundary.
								if (!(upload.body instanceof FormData))
									xhr.setRequestHeader('Content-Type', 'application/pdf');
								if (jwt) xhr.setRequestHeader('Authorization', `Bearer ${jwt}`);
								xhr.responseType = 'blob';
								let lastLoaded = 0;
								// Undo this attempt's contribution to the shared batch counter so
								// a retried upload doesn't double-count.
								const rollback = () => {
									uploadedBytes -= lastLoaded;
									lastLoaded = 0;
									uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
								};
								xhr.upload.onprogress = (e) => {
									const delta = e.loaded - lastLoaded;
									lastLoaded = e.loaded;
									uploadedBytes += delta;
									uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
								};
								xhr.upload.onload = () => {
									onUploadEnd?.();
								};
								xhr.onload = () => {
									const remaining = upload.size - lastLoaded;
									if (remaining > 0) {
										uploadedBytes += remaining;
										lastLoaded = upload.size;
										uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
									}
									if (xhr.status >= 200 && xhr.status < 300) {
										const saved = xhr.getResponseHeader('X-Mochify-Saved-Pct');
										resolve({
											blob: xhr.response as Blob,
											savedPct: saved === null ? null : Number(saved),
											// Present only when a destination write failed and
											// core handed the file back instead.
											deliveryError: xhr.getResponseHeader('X-Mochify-Bucket-Error')
										});
										return;
									}
									rollback();
									const status = xhr.status;
									const reader = new FileReader();
									reader.onload = () => {
										const text = (reader.result as string)?.trim() || '';
										const e: any = new Error(
											text || `Failed processing ${upload.label} (Status: ${status})`
										);
										e.status = status;
										reject(e);
									};
									reader.onerror = () => {
										const e: any = new Error(
											`Failed processing ${upload.label} (Status: ${status})`
										);
										e.status = status;
										reject(e);
									};
									reader.readAsText(xhr.response as Blob);
								};
								xhr.onerror = () => {
									rollback();
									const e: any = new Error(`Lost connection processing ${upload.label}`);
									e.retryable = true;
									reject(e);
								};
								xhr.send(upload.body);
							}),
						'pdf_flow',
						2,
						1000,
						(retrying) => (isRetrying = retrying)
					);

				// What each request carries: one per file, or one for a merge.
				const units: (PdfUpload & { baseName: string })[] =
					pdfConfig.op === 'merge'
						? [
								{
									body: (() => {
										const form = new FormData();
										for (const f of pdfFiles) form.append('pdfs', f, f.name);
										return form;
									})(),
									size: totalBytes,
									label: `${pdfFiles.length} PDFs`,
									baseName: `${pdfFiles[0].name.replace(/\.pdf$/i, '')}_merged`
								}
							]
						: pdfFiles.map((f) => ({
								body: f,
								size: f.size,
								label: f.name,
								baseName: f.name.replace(/\.pdf$/i, '')
							}));
				if (pdfConfig.op === 'merge') totalFiles = 1;

				for (const unit of units) {
					if (hitRateLimit) break;

					const params = new URLSearchParams({ op: pdfConfig.op });
					const baseName = unit.baseName;
					// The PDF this request hands back, when it is one PDF.
					const pdfName =
						pdfConfig.op === 'merge' ? `${baseName}.pdf` : `${baseName}_compressed.pdf`;
					if (pdfRemoteDest) {
						params.set('dest', pdfRemoteDest);
						// Core requires a name: it is the destination filename, and
						// without it every PDF in a batch would collide.
						params.set('name', pdfName);
					}
					if (pdfConfig.op === 'rasterize') {
						params.set('type', pdfConfig.type);
						params.set('dpi', String(pdfConfig.dpi));
						params.set('quality', String(pdfConfig.quality));
					} else if (pdfConfig.op === 'optimize') {
						params.set('quality', String(pdfConfig.quality));
						// dpi is the target resolution for the images kept inside the
						// PDF, measured against how large each one is actually drawn.
						if (pdfConfig.dpi) params.set('maxDpi', String(pdfConfig.dpi));
						// maxWidth carries "cap the longest side" for this op.
						if (pdfConfig.maxWidth) params.set('maxDimension', String(pdfConfig.maxWidth));
						// Core's own 2000 px cap would hold a full page near 170 dpi.
						else if (pdfConfig.dpi > 150) params.set('maxDimension', '4000');
					} else if (pdfConfig.op === 'extract') {
						// type=original keeps each embedded image in the encoding it
						// already has, so quality only matters when re-encoding.
						params.set('type', pdfConfig.type);
						params.set('quality', String(pdfConfig.quality));
						if (pdfConfig.maxWidth) params.set('maxWidth', String(pdfConfig.maxWidth));
					}

					try {
						processPhase = 'uploading';
						const { blob, savedPct, deliveryError } = await pdfXhr(unit, params, () => {
							processPhase = 'processing';
						});
						processPhase = 'downloading';
						lastSavedPct = savedPct;

						// A receipt means it was filed. Anything else IS the PDF: core
						// returns the work rather than losing it when a destination
						// write fails, so fall through to the download below.
						if (pdfRemoteDest) {
							if (await wasStored(blob)) {
								pdfStored += 1;
								processedPdfs++;
								completedFiles = processedPdfs;
								continue;
							}
							pdfDeliveryFallbacks += 1;
							pdfDeliveryError = pdfDeliveryError ?? deliveryError;
						}

						// optimize hands back a PDF; every other op hands back a ZIP.
						const opSuffix =
							pdfConfig.op === 'split'
								? 'pages'
								: pdfConfig.op === 'extract'
									? 'images'
									: 'rasterized';
						const zipName = singlePdfOut ? pdfName : `${baseName}_${opSuffix}.zip`;
						deliverFile(blob, zipName);

						processedPdfs++;
						completedFiles = processedPdfs;
					} catch (e: any) {
						if (e?.status === 429) {
							hitRateLimit = true;
							if (jwt) showUpgradeCta = true;
							else showSignupCta = true;
							break;
						}
						if (e?.status === 403) {
							upgradeCtaMode = 'pdf';
							showUpgradeCta = true;
							break;
						}
						failedFiles = [
							...failedFiles,
							{
								name: unit.label,
								reason: e instanceof Error ? e.message : `Server error ${e?.status ?? ''}`
							}
						];
					}
				}

				if (hitRateLimit) return;

				prompt = '';
				files = [];
				uploadMode = null;
				if (fileInputEl) fileInputEl.value = '';

				if (processedPdfs === 0) {
					posthog.capture('pdf_flow_completed', {
						files: totalPdfFiles,
						all_failed: true,
						op: pdfConfig.op,
						plan: userPlan ?? undefined
					});
					showStatus('error', failedFiles[0]?.reason ?? 'PDF processing failed. Please try again.');
				} else {
					// As for images: the mochi only for a clean run, the check for a partial one.
					resultPose = failedFiles.length > 0 ? null : 'done';
					posthog.capture('pdf_flow_completed', {
						files: totalPdfFiles,
						failed: failedFiles.length,
						op: pdfConfig.op,
						plan: userPlan ?? undefined
					});
					// A 0% saving is not a failure: core returns the original bytes
					// when recompressing would not have made the file smaller, and
					// saying "compressed by 0%" would read as a bug.
					const compressed =
						pdfConfig.op === 'optimize' && failedFiles.length === 0 && lastSavedPct !== null;
					const savedTo = destination === 'drive' ? 'Google Drive' : destinationName;
					const merged = pdfConfig.op === 'merge';
					const msg =
						merged && pdfDeliveryFallbacks === 0
							? pdfStored > 0
								? `Merged ${pdfFiles.length} PDFs and saved to ${savedTo}! ✨`
								: `Merged ${pdfFiles.length} PDFs into one! ✨`
							: failedFiles.length > 0
								? `${processedPdfs} of ${totalPdfFiles} PDFs processed. ✨`
								: // Filed for some, downloaded for the rest: name the split
									// rather than reporting a clean save that didn't happen.
									pdfDeliveryFallbacks > 0
									? `${processedPdfs} PDF${processedPdfs > 1 ? 's' : ''} processed. ${deliveryNote(
											pdfDeliveryError,
											savedTo
										)}`
									: pdfStored > 0
										? lastSavedPct !== null && lastSavedPct > 0
											? `Compressed ${lastSavedPct}% and saved to ${savedTo}! ✨`
											: `Saved ${pdfStored} PDF${pdfStored > 1 ? 's' : ''} to ${savedTo}! ✨`
										: compressed && lastSavedPct! > 0
											? `PDF compressed, ${lastSavedPct}% smaller! ✨`
											: compressed
												? 'This PDF is already well optimized, so it was left as-is.'
												: remoteIgnored
													? `PDF${totalPdfFiles > 1 ? 's' : ''} downloaded. This one returns a zip, which can't be filed into ${savedTo}.`
													: `PDF${totalPdfFiles > 1 ? 's' : ''} processed successfully! ✨`;
					showStatus('success', msg);
					onSuccess?.();
				}
				return;
			}
			// ── end PDF mode ──────────────────────────────────────────────────────

			// ── Video / audio mode (client-side via MediaBunny, in a worker) ──────
			if (uploadMode === 'video') {
				const MIME_MAP: Record<string, string> = {
					mp4: 'video/mp4',
					webm: 'video/webm',
					mkv: 'video/x-matroska',
					mov: 'video/quicktime',
					mp3: 'audio/mpeg',
					wav: 'audio/wav',
					aac: 'audio/aac',
					flac: 'audio/flac',
					ogg: 'audio/ogg'
				};
				const AUDIO_ONLY_FMTS = new Set(['mp3', 'wav', 'aac', 'flac', 'ogg']);
				// MP4 and MOV accept almost any codec, so an unpinned conversion copies
				// e.g. VP9 into an MP4 few players open. Pin H.264/AAC as the
				// mov-to-mp4 solution page does, keeping HEVC as-is where this browser
				// can't decode it rather than failing the file.
				const PINNED_CODECS: Record<
					string,
					Pick<ConvertRequest, 'videoCodec' | 'audioCodec' | 'copyFallback'>
				> = {
					mp4: { videoCodec: 'avc', audioCodec: 'aac', copyFallback: ['hevc'] },
					mov: { videoCodec: 'avc', audioCodec: 'aac', copyFallback: ['hevc'] }
				};
				const NO_AUDIO_REASON = 'No audio track found. This file is video-only.';
				const videoWorker = createVideoWorker();
				activeVideoWorker = videoWorker;

				const videoFileArray = parsedData.files || [];
				const videoFileMap: Record<string, any> = {};
				videoFileArray.forEach((item: any) => {
					videoFileMap[item.name] = item;
				});

				const videoVariantCount = (item: any): number => {
					const fmts = Array.isArray(item?.outputFormats) ? item.outputFormats.length : 1;
					const szs = Array.isArray(item?.sizes) ? item.sizes.length : 1;
					return Math.max(fmts, 1) * Math.max(szs, 1);
				};

				processPhase = 'processing';
				const totalVideoFiles = files.length;
				inputCount = files.length;
				totalFiles = files.reduce(
					(sum, f, i) => sum + videoVariantCount(videoFileMap[f.name] ?? videoFileArray[i]),
					0
				);
				let processedVariants = 0;
				// Codecs copied as-is because this browser can't decode them.
				const keptCodecs: string[] = [];

				try {
					for (let i = 0; i < files.length; i++) {
						const file = files[i];
						const fileConfig = videoFileMap[file.name] ?? videoFileArray[i] ?? {};

						const formats: string[] =
							Array.isArray(fileConfig.outputFormats) && fileConfig.outputFormats.length > 0
								? fileConfig.outputFormats
								: [fileConfig.outputFormat || 'mp4'];

						type SizeEntry = { width: number; height: number };
						const sizes: SizeEntry[] =
							Array.isArray(fileConfig.sizes) && fileConfig.sizes.length > 0
								? fileConfig.sizes
								: [{ width: fileConfig.width ?? 0, height: fileConfig.height ?? 0 }];

						const multiFormat = formats.length > 1;
						const multiSize = sizes.length > 1;
						// Widened by hand: TypeScript does not follow the assignments in the catch below.
						let hasAudio = null as boolean | null;

						for (const size of sizes) {
							for (const fmt of formats) {
								try {
									uploadPercent = 0;

									const audioOnly = AUDIO_ONLY_FMTS.has(fmt);
									// Already found no audio for an earlier format of this file.
									if (audioOnly && hasAudio === false) throw new Error(NO_AUDIO_REASON);

									let buffer: ArrayBuffer;
									let keptCodec: string | undefined;
									try {
										({ buffer, keptCodec } = await convertInWorker(
											videoWorker,
											{
												file,
												output: fmt,
												audioOnly,
												...(audioOnly ? {} : PINNED_CODECS[fmt]),
												width: size.width,
												height: size.height
											},
											(value) => (uploadPercent = value)
										));
									} catch (e) {
										if ((e as ConvertError).fatal) {
											// The converter failed to load, so every later file would too.
											// A stale chunk after a deploy reloads once to pull the
											// current build; anything else ends the batch.
											if (isChunkLoadError(e) && recoverFromStaleChunk()) return;
											throw Object.assign(
												new Error('Could not load the converter. Please refresh and try again.'),
												{ fatal: true }
											);
										}
										if (
											audioOnly &&
											e instanceof Error &&
											e.message === 'no audio track to extract'
										) {
											hasAudio = false;
											throw new Error(NO_AUDIO_REASON);
										}
										throw e;
									}
									if (audioOnly) hasAudio = true;
									if (keptCodec && !keptCodecs.includes(keptCodec)) keptCodecs.push(keptCodec);
									uploadPercent = 100;
									processPhase = 'downloading';

									const blob = new Blob([buffer], {
										type: MIME_MAP[fmt] ?? 'application/octet-stream'
									});
									const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
									const outputExt = fmt;
									const sizeSuffix = multiSize
										? size.height
											? `_${size.height}p`
											: size.width
												? `_${size.width}w`
												: ''
										: '';
									const fmtSuffix = multiFormat ? `_${fmt}` : '';
									const outputName = `${baseName}_mochified${sizeSuffix}${fmtSuffix}.${outputExt}`;

									deliverFile(blob, outputName);
								} catch (e: any) {
									if ((e as ConvertError).fatal) throw e;
									const variantLabel = [
										multiSize
											? size.height
												? `${size.height}p`
												: size.width
													? `${size.width}w`
													: ''
											: '',
										multiFormat ? fmt : ''
									]
										.filter(Boolean)
										.join(' ');
									failedFiles = [
										...failedFiles,
										{
											name: variantLabel ? `${file.name} (${variantLabel})` : file.name,
											// The worker's messages are lowercase fragments.
											reason:
												e instanceof Error && e.message
													? e.message[0].toUpperCase() + e.message.slice(1)
													: 'Processing failed'
										}
									];
								}

								processedVariants++;
								completedFiles = processedVariants;
							}
						}
					}
				} finally {
					videoWorker.terminate();
					activeVideoWorker = null;
				}

				prompt = '';
				files = [];
				uploadMode = null;
				if (fileInputEl) fileInputEl.value = '';

				const successCount = processedVariants - failedFiles.length;
				if (successCount === 0) {
					posthog.capture('video_flow_completed', { files: totalVideoFiles, all_failed: true });
					showStatus(
						'error',
						failedFiles[0]?.reason ?? 'Media processing failed. Please try again.'
					);
				} else {
					resultPose = failedFiles.length > 0 ? null : 'done';
					posthog.capture('video_flow_completed', {
						files: totalVideoFiles,
						failed: failedFiles.length,
						kept_codec: keptCodecs.length ? keptCodecs.join(',') : undefined
					});
					let msg =
						failedFiles.length > 0
							? `${successCount} of ${totalFiles} variants processed. ✨`
							: `File${totalVideoFiles > 1 ? 's' : ''} converted successfully! ✨`;
					if (keptCodecs.length) {
						const names = keptCodecs.map((c) => (c === 'hevc' ? 'HEVC (H.265)' : c.toUpperCase()));
						msg += ` This browser can't re-encode ${names.join(' or ')} video, so it was kept as it is.`;
					}
					showStatus('success', msg);
					onSuccess?.();
				}
				return;
			}
			// ── end Video mode ────────────────────────────────────────────────────

			const fileArray = parsedData.files || [];
			const fileMap: Record<string, any> = {};
			fileArray.forEach((item: any) => {
				fileMap[item.name || item.filename] = item;
			});
			// Index-based array for fallback when filenames don't match (e.g. NLP normalises them)
			const fileArrayByIndex = fileArray;

			// Original dimensions by index to skip NLP-echoed dims in params
			const origDims = fileDetails.map((f) => ({ w: f.width, h: f.height }));

			// Background removal is open to all tiers, including anonymous users — the
			// NLP-requested param passes straight through to the backend, which meters it
			// via the token bucket just like a normal compression.

			const variantCount = (item: any): number => {
				const fmts = Array.isArray(item?.types) && item.types.length > 1 ? item.types.length : 1;
				const sizes = Array.isArray(item?.sizes) && item.sizes.length > 1 ? item.sizes.length : 1;
				return fmts * sizes;
			};

			// The kinds that make a paid model call; 'shadow' is core's own.
			const usesAi = (item: any): boolean =>
				['background', 'blend', 'edit', 'extend'].includes(item?.generate?.kind);
			const sendsPhoto = (item: any): boolean =>
				['blend', 'edit', 'extend'].includes(item?.generate?.kind);

			processPhase = 'uploading';
			inputCount = files.length;
			totalFiles = files.reduce(
				(sum, f, i) => sum + variantCount(fileMap[f.name] ?? fileArrayByIndex[i]),
				0
			);
			// Second quota gate, now that the NLP parse revealed the true variant
			// count: a multi-variant request is charged atomically (all-or-nothing),
			// so surface the shortfall before any upload instead of a mid-run 429.
			const aiImages = files.filter((f, i) =>
				usesAi(fileMap[f.name] ?? fileArrayByIndex[i])
			).length;
			const aiPhotos = files.filter((f, i) => sendsPhoto(fileMap[f.name] ?? fileArrayByIndex[i]));
			const hasBlend = files.some(
				(f, i) => (fileMap[f.name] ?? fileArrayByIndex[i])?.generate?.kind === 'blend'
			);
			const totalCredits = totalFiles + aiImages * AI_CREDITS;
			if (aiImages > 0 && !jwt) {
				openLimitCta(false, null, true);
				return;
			}
			if (preflightRemaining < totalCredits) {
				openLimitCta(!!jwt, 'credits', aiImages > 0);
				return;
			}
			// Nothing has been charged yet (that happens at complete), so stopping to
			// ask costs the user only the click.
			if (aiImages > 1 && !aiCostAccepted) {
				aiCostOffer = { images: aiImages, credits: totalCredits };
				agentOutcome = 'success';
				agentOutcomeText = `${aiImages} AI images will use ${totalCredits} credits${
					Number.isFinite(preflightRemaining) ? ` of the ${preflightRemaining} you have left` : ''
				}. Nothing has been charged yet.`;
				return;
			}
			if (aiImages > 0)
				posthog.capture('ai_background_submitted', {
					plan: userPlan,
					images: aiImages,
					photos: aiPhotos.length,
					credits: totalCredits
				});
			if (aiPhotos.length > 0) {
				blendedThisSession = true;
				// The model answers at 1K or 2K whatever it was given, so a large photo
				// comes back smaller. Say so rather than let it be found later.
				const cap = ['seller', 'pro', 'growth'].includes(userPlan ?? '') ? 2048 : 1024;
				// An extend keeps the photo's own pixels at full size, so not those.
				const shrinks = aiPhotos.some((f) => {
					if ((fileMap[f.name] ?? fileArrayByIndex[files.indexOf(f)])?.generate?.kind === 'extend')
						return false;
					const d = origDims[files.indexOf(f)];
					return Math.max(d?.w ?? 0, d?.h ?? 0) > cap * 1.25;
				});
				if (shrinks)
					sizeNote = [
						sizeNote,
						`AI blends and edits come back at about ${cap.toLocaleString('en-US')}px, smaller than your original.`
					]
						.filter(Boolean)
						.join(' ');
			}
			// Latch the destination once for the whole run: toggling the switch
			// mid-flight must not split one batch across two destinations.
			// Resolved once per run: the pill can only be on for a connected,
			// non-video destination, and re-reading it mid-run would let a toggle
			// change where half a batch lands.
			const remoteDest = canSaveRemote && destination !== 'download' ? destination : null;
			const bucketDest = remoteDest !== null;
			// Bucket runs send one request per variant, and an AI background would
			// then be a new paid-for scene each time, different in every format. Those
			// files take the single fan-out request and download instead.
			const fansOut = (item: any): boolean =>
				variantCount(item) > 1 && (!bucketDest || usesAi(item));
			const uploadsFor = (item: any): number =>
				bucketDest && !fansOut(item) ? variantCount(item) : 1;
			// More than one output is always one ZIP. Separate downloads fired after
			// async work trip the browser's "download multiple files" prompt, and a
			// visitor who blocks it (Chrome remembers that per site) silently loses
			// every file after the first while the page reports success. This used
			// to start at 4 outputs with a manual toggle below that, but 2-3 output
			// runs are ~40% of Magic Flow and the toggle was redundant once auto-ZIP
			// overrode it. Bucket runs are exempt: there are no downloads to block,
			// and a ZIP would just be a second, unwanted artefact.
			const downloadAsZip = totalFiles > 1 && !bucketDest;
			// Normally each file uploads exactly once — multi-variant fan-out happens
			// server-side (types/sizes params → ZIP response) — so upload progress
			// counts each file's bytes once, regardless of variant count. Bucket
			// writes can't use that fan-out (one session carries one object name),
			// so there the file is uploaded once per variant and the byte budget
			// has to be scaled to match or the bar pins at 100% early.
			// `let`, not `const`: a file rejected during staging is skipped below and
			// its bytes never reach this counter, so they have to come back out of
			// the denominator or the bar tops out short of 100% for the whole run.
			let totalBytes = files.reduce(
				(sum, f, i) => sum + f.size * uploadsFor(fileMap[f.name] ?? fileArrayByIndex[i]),
				0
			);
			// Bytes already on the wire from the speculative pass. Seeding the
			// counter with them keeps the progress bar truthful rather than
			// restarting it at 0 for work that is already done.
			let uploadedBytes = speculativeBytes;
			// Re-derive against the authoritative totalBytes: the staging callback
			// above works from a plain byte sum, which differs here when variants
			// are counted per file.
			if (totalBytes > 0) {
				uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
			}
			let processedFiles = 0;
			let currentFileIndex = 0;
			// Matched to the backend worker pool: WorkerPool::instance() runs 4
			// workers and main.cc sets vips_concurrency_set(4), so 2 left half the
			// available processing capacity idle. (The old comment here claimed
			// alignment with vips_concurrency=2 — that value has since changed.)
			// The worker-pool loop below already supports this; the progress UI reads a
			// coarse 'working' phase (see displayPhase) so it doesn't flicker per-file.
			const CONCURRENCY_LIMIT = 4;
			const zipContents: Record<string, Uint8Array> = {};
			const usedOutputNames: Record<string, number> = {};
			// Input vs. output bytes, for the "Saved X" line. Only meaningful when
			// every file came back as exactly one image the user received: a
			// variant fan-out has several outputs per input, and a bucket write
			// returns a receipt rather than the image.
			let bytesIn = 0;
			let bytesOut = 0;
			let sizeComparable = true;

			// `ceiling` is the targetBytes this variant was sent, or 0. Passed in
			// rather than read off `params` so the three upload routes below share
			// one miss-recording path: each learns the outcome differently (a header
			// on its own XHR, or a callback from uploadChunked) but they all record
			// it the same way, against the same blob.
			const squishFile = async (
				file: File,
				params: URLSearchParams,
				onUploadEnd?: () => void,
				ceiling = 0,
				variantName?: string
			): Promise<Blob> => {
				// 'floor' is core's word for "the levers ran out before the ceiling
				// did". Keyed off the header rather than the response length because
				// the body is the image only on the plain single-output path: a
				// multi-variant run answers with a ZIP and a bucket write with a JSON
				// receipt, and comparing either against the ceiling would invent a
				// miss on every one of them.
				// A floor already gets its own note, which covers any scaling.
				const recordMiss = (outcome?: string, scale?: number) => {
					if (ceiling && outcome === 'hit' && scale)
						scaledTargets = [
							...scaledTargets,
							{ name: variantName ?? file.name, targetBytes: ceiling, scale }
						];
					if (!ceiling || outcome !== 'floor') return;
					missedTargets = [
						...missedTargets,
						{ name: variantName ?? file.name, targetBytes: ceiling }
					];
				};
				// Speculative hit: the bytes are already in core's RAM, so all that
				// is left is to hand over the params the parse just produced. This
				// is where the 1.5-2s of parse time gets given back.
				const stagedId = await stager.get(file);
				if (stagedId) {
					const stagedParams: ChunkedUploadParams = {};
					for (const [key, value] of params.entries()) stagedParams[key] = value;
					try {
						processPhase = 'processing';
						onUploadEnd?.();
						let staged: 'hit' | 'floor' | undefined;
						let stagedScale: number | undefined;
						let coreMs: number | undefined;
						const blob = await completeUpload(
							API_URL,
							stagedId,
							jwt,
							undefined,
							stagedParams,
							'staged_complete',
							(o, scale) => {
								staged = o;
								stagedScale = scale;
							},
							file,
							true,
							FLOW_CLIENT,
							(ms) => (coreMs = ms)
						);
						posthog.capture('speculative_hit', { size: file.size, core_ms: coreMs });
						// Trust the header when it arrives; fall back to comparing the
						// bytes we were handed, which is true regardless of whether the
						// header survived the CORS expose list.
						recordMiss(staged, stagedScale);
						return blob;
					} catch (e) {
						const status = (e as { status?: number })?.status;
						// 404 means the staged session is gone — the parse outlived
						// its 120s unclaimed TTL, or it was already consumed. Nothing
						// was charged (the charge happens inside complete), so fall
						// through and upload normally. Any other status is a real
						// rejection (415 bad image, 429 quota, 422 corrupt) that a
						// re-upload would hit identically, so surface it.
						if (status && status !== 404) throw e;
						// Un-count the staged bytes: this file is about to be sent
						// again, and would otherwise be counted twice.
						uploadedBytes -= file.size;
						posthog.capture('speculative_miss', { status: status ?? 'network' });
					}
				}

				// With WebSocket available every file takes the resumable path, small
				// ones included: a single-POST squish re-sends the whole file on
				// every drop, and the files that reach here un-staged are often the
				// ones on the worst links (shouldSpeculate skips 2g and saveData).
				// It costs an init and a socket handshake per file, a few hundred ms
				// on a good link. On a network that blocks WebSocket (wsAvailable()
				// false) small files keep the single POST, as before.
				if (effectiveSize(file) > CHUNK_THRESHOLD_BYTES || wsAvailable()) {
					// Large file on a possibly-flaky connection: upload in
					// ~5MB chunks (each independently retried) instead of one
					// whole-file POST, or over a WebSocket. See src/lib/uploadChunked.ts.
					const chunkedParams: ChunkedUploadParams = {};
					for (const [key, value] of params.entries()) {
						chunkedParams[key] = value;
					}
					let lastLoaded = 0;
					return uploadChunked(uploadBodyOf(file), API_URL, chunkedParams, {
						jwt,
						client: FLOW_CLIENT,
						transport: 'ws',
						// Core holds the result until we have it, so a download lost to
						// a drop is fetched again instead of lost after the charge.
						holdResult: true,
						onTargetOutcome: recordMiss,
						onRetryStateChange: (retrying) => (isRetrying = retrying),
						onUploadProgress: (loaded) => {
							const delta = loaded - lastLoaded;
							lastLoaded = loaded;
							uploadedBytes += delta;
							uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
						},
						onPhaseChange: (phase) => {
							processPhase = phase;
							if (phase === 'processing') onUploadEnd?.();
						}
					});
				}

				return withRetry(
					() =>
						new Promise((resolve, reject) => {
							processPhase = 'uploading';
							const xhr = new XMLHttpRequest();
							xhr.open('POST', `${API_URL}/v1/squish?${params}&${FLOW_CLIENT}`);
							xhr.setRequestHeader('Content-Type', resolveContentType(file));
							if (jwt) xhr.setRequestHeader('Authorization', `Bearer ${jwt}`);
							xhr.responseType = 'blob';

							let lastLoaded = 0;
							// Undo this attempt's contribution to the shared batch counter so
							// a retried upload doesn't double-count.
							const rollback = () => {
								uploadedBytes -= lastLoaded;
								lastLoaded = 0;
								uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
							};
							xhr.upload.onprogress = (e) => {
								const delta = e.loaded - lastLoaded;
								lastLoaded = e.loaded;
								uploadedBytes += delta;
								uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
							};

							xhr.upload.onload = () => {
								onUploadEnd?.();
							};

							xhr.onload = () => {
								// Account for any bytes not reported via onprogress
								const remaining = effectiveSize(file) - lastLoaded;
								if (remaining > 0) {
									uploadedBytes += remaining;
									lastLoaded = effectiveSize(file);
									uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
								}

								const contentType = xhr.getResponseHeader('content-type') || '';
								// A 2xx JSON body is a bucket receipt, not a failure. This
								// branch predates that: it assumed JSON could only ever be an
								// error shape, which would have turned every successful bucket
								// write into "Server rejected <file>".
								if (
									contentType.includes('application/json') &&
									xhr.status >= 200 &&
									xhr.status < 300
								) {
									recordMiss(readTargetOutcome(xhr), readTargetScale(xhr));
									resolve(xhr.response as Blob);
									return;
								}
								if (contentType.includes('application/json')) {
									rollback();
									const status = xhr.status;
									const reader = new FileReader();
									reader.onload = () => {
										try {
											const errData = JSON.parse(reader.result as string);
											const e: any = new Error(
												errData.error || errData.message || `Server rejected ${file.name}`
											);
											e.status = status;
											reject(e);
										} catch {
											const e: any = new Error(`Server rejected ${file.name}`);
											e.status = status;
											reject(e);
										}
									};
									reader.readAsText(xhr.response as Blob);
									return;
								}
								if (xhr.status >= 200 && xhr.status < 300) {
									recordMiss(readTargetOutcome(xhr), readTargetScale(xhr));
									resolve(xhr.response as Blob);
								} else {
									rollback();
									// Surface the server's plaintext message (e.g. the plan
									// 413 text) and log reported-vs-resolved size to confirm
									// misreported cloud-file sizes.
									void (async () => {
										const serverText = await readXhrErrorText(xhr);
										if (xhr.status === 413) {
											trackUpload413({
												reportedSize: file.size,
												resolvedSize: effectiveSize(file),
												plan: userPlan ?? undefined
											});
										}
										const { message, key } = uploadErrorMessage(xhr.status, serverText);
										const e: any = new Error(message);
										e.status = xhr.status;
										e.errorKey = key;
										e.limit = xhr.getResponseHeader('X-Mochify-Limit');
										reject(e);
									})();
								}
							};

							xhr.onerror = () => {
								rollback();
								const e: any = new Error(t.errorConnection(file.name));
								e.retryable = true;
								e.errorKey = 'network_error';
								reject(e);
							};
							xhr.send(uploadBodyOf(file));
						}),
					'squish_flow',
					2,
					1000,
					(retrying) => (isRetrying = retrying)
				);
			};

			const processNextFile = async () => {
				while (currentFileIndex < files.length) {
					const fileIdx = currentFileIndex;
					const file = files[currentFileIndex++];

					// Staging already showed this file to the server, which refused
					// it on content (not a supported image, a decompression bomb, a
					// corrupt header, or over the plan's size ceiling). Those
					// verdicts are final, so uploading it again would only spend the
					// user's bandwidth to be told the same thing. Skip it and report
					// the server's own reason.
					//
					// Note it is not removed from `files` here: the loop indexes that
					// array while several workers walk it concurrently, so mutating
					// it mid-run would reshuffle everyone's position. A completed run
					// clears the tray anyway.
					const rejection = stager.rejectionFor(file);
					if (rejection) {
						failedFiles = [
							...failedFiles,
							{ name: file.name, reason: rejection.message, key: rejection.key }
						];
						// This file contributes no bytes to the run; drop it from the
						// denominator so the remaining files can still reach 100%.
						totalBytes -= file.size * uploadsFor(fileMap[file.name] ?? fileArrayByIndex[fileIdx]);
						posthog.capture('speculative_file_rejected');
						continue;
					}

					// No plan entry means the parser never saw this file. Processing it
					// with defaults returns a plain re-encode as a "success" that ignored
					// the instruction (seen when the worker planned 20 of a 25-file batch),
					// so fail it visibly instead. Nothing was charged: it never reached squish.
					const fileConfig = fileMap[file.name] ?? fileArrayByIndex[fileIdx];
					if (!fileConfig) {
						failedFiles = [
							...failedFiles,
							{
								name: file.name,
								reason:
									'Skipped: this file was not included in the plan. Try again with fewer files.'
							}
						];
						totalBytes -= file.size * uploadsFor(undefined);
						posthog.capture('flow_file_unplanned', {
							planned: fileArray.length,
							files: files.length
						});
						continue;
					}

					const formats: string[] =
						Array.isArray(fileConfig.types) && fileConfig.types.length > 1
							? fileConfig.types
							: [fileConfig.type || file.name.split('.').pop() || 'jpg'];

					type SizeEntry = { width: number; height: number };
					const sizes: SizeEntry[] =
						Array.isArray(fileConfig.sizes) && fileConfig.sizes.length > 1
							? fileConfig.sizes
							: [{ width: fileConfig.width ?? 0, height: fileConfig.height ?? 0 }];

					const multiFormat = formats.length > 1;
					const multiSize = sizes.length > 1;

					// Build params shared across all variants for this file (no width/height/type here)
					const sharedParams = new URLSearchParams();
					if (fileConfig.smartCompress) sharedParams.append('smartCompress', '1');
					if (fileConfig.smartCrop) sharedParams.append('smartCrop', '1');
					// What the crop keeps: 'subject' (full body, the whole product) or
					// 'face' (headshots). The worker only sends it with a smart crop.
					if (
						fileConfig.smartCrop &&
						(fileConfig.cropFocus === 'face' || fileConfig.cropFocus === 'subject')
					)
						sharedParams.append('cropFocus', fileConfig.cropFocus);
					if (fileConfig.removeBackground) sharedParams.append('removeBackground', '1');
					if (fileConfig.background)
						sharedParams.append('background', String(fileConfig.background));
					// Generative Magic Flow: 'shadow' is local to core; 'background' has a
					// scene made from genPrompt alone; 'blend' and 'edit' send the photo to the
					// image model, which core does only once the worker confirms the opt-in.
					if (fileConfig.generate?.kind) {
						sharedParams.append('generate', String(fileConfig.generate.kind));
						if (fileConfig.generate.prompt)
							sharedParams.append('genPrompt', String(fileConfig.generate.prompt));
					}
					const stripExif = fileConfig.stripExif !== undefined ? fileConfig.stripExif : 1;
					sharedParams.append('stripExif', stripExif ? '1' : '0');
					if (fileConfig.rotate) sharedParams.append('rotate', String(fileConfig.rotate));
					if (fileConfig.brightness != null && fileConfig.brightness !== 0)
						sharedParams.append('brightness', String(fileConfig.brightness));
					if (fileConfig.clarity) sharedParams.append('clarity', '1');
					// Core enlarges up to 2x, then resizes to the width/height below.
					if (fileConfig.upscale === true) sharedParams.append('upscale', '1');
					// "blur the faces": core's own face detector finds them (no boxes
					// needed, which is why this is the one redaction the parser can ask
					// for). Fill is core's default; blur only when the prompt said so.
					// Redaction always strips metadata and drops HDR on the core side.
					if (fileConfig.redactFaces === true) {
						sharedParams.append('redact', 'faces');
						if (fileConfig.redactStyle === 'blur' || fileConfig.redactStyle === 'fill')
							sharedParams.append('redactStyle', fileConfig.redactStyle);
					}
					if (fileConfig.optimizeForWeb) sharedParams.append('optimizeForWeb', '1');
					// 'generate' rather than '1': the server preserves an existing gain
					// map either way, and additionally synthesises one when the source
					// has none. '1' is preserve-only, which for a user who typed "make
					// it HDR" would silently do nothing on the SDR photos that are most
					// of the uploads. Which happened is reported back in X-Mochify-HDR
					// as 'true' (source's own headroom) vs 'generated' (invented).
					if (fileConfig.hdr) sharedParams.append('hdr', 'generate');
					if (fileConfig.quality != null)
						sharedParams.append('quality', String(fileConfig.quality));
					// Pixel-exact encode. The worker has already coerced this to a real
					// boolean and cleared it for any format that cannot comply (core 400s
					// lossless+jpg/avif), so no format check is needed here. When the
					// source was already lossy the backend downgrades to its best lossy
					// encode and says so in X-Mochify-Lossless.
					if (fileConfig.lossless === true) sharedParams.append('lossless', '1');
					// Some outputs lossless and some not ("lossless jxl and avif"): the
					// worker lists the ones that can be, and `lossless` stays false so
					// nothing above sends it. Added per request below, because a
					// per-variant (bucket) request must only name its own format: core
					// 400s a list naming a format that is not one of its outputs.
					const losslessFormats: string[] = Array.isArray(fileConfig.losslessFormats)
						? fileConfig.losslessFormats.map(String)
						: [];
					// Byte ceiling. Forwarded verbatim: the worker has already floored
					// it to a whole number, dropped anything under core's minimum, and
					// cleared `lossless` if both arrived (core 400s that pair). The
					// value is a CEILING, not a size to hit — core leaves the quality
					// alone entirely when the first encode already fits.
					//
					// Deliberately in sharedParams rather than per-variant: the ceiling
					// applies to each output on its own, so a "webp and avif under 1MB"
					// request means BOTH files fit, not that they sum to 1MB.
					if (typeof fileConfig.targetBytes === 'number' && fileConfig.targetBytes > 0) {
						sharedParams.append('targetBytes', String(fileConfig.targetBytes));
						// Omitted means core's default of 'both'. Only sent when the user
						// restricted it, so a dropped/unknown lever degrades to the
						// permissive behaviour rather than a 400.
						if (fileConfig.targetLever === 'quality' || fileConfig.targetLever === 'dimensions')
							sharedParams.append('targetLever', String(fileConfig.targetLever));
					}

					// Lossy png (palette quantization). NOT in sharedParams: core 400s
					// quantize on a request with no png output — after charging — and
					// the per-variant loop below sends one format per request, so it
					// is added per request, only where png is among that request's
					// formats. The worker has already cleared it unless png was asked
					// for and lossless was not.
					const wantsQuantize = fileConfig.quantize === true;

					// Output filename for one variant — shared by the single-variant
					// loop and the multi-variant ZIP-entry mapping below.
					const variantFinalName = (fmt: string, size: SizeEntry): string => {
						const rawOutputName =
							typeof fileConfig.outputName === 'string'
								? fileConfig.outputName
										.replace(/[/\\:*?"<>|\r\n\t]/g, '')
										.trim()
										.slice(0, 100)
								: '';
						const baseName =
							rawOutputName || file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
						const sizeSuffix = multiSize
							? size.width && size.height
								? `_${size.width}x${size.height}`
								: size.width || size.height
									? `_${size.width || size.height}w`
									: ''
							: '';
						const fmtSuffix = multiFormat ? `_${fmt}` : '';
						const mochifiedSuffix = rawOutputName ? '' : '_mochified';
						let finalName = `${baseName}${mochifiedSuffix}${sizeSuffix}${fmtSuffix}.${fmt}`;
						if (rawOutputName) {
							const count = (usedOutputNames[finalName] = (usedOutputNames[finalName] ?? 0) + 1);
							if (count > 1) {
								const dot = finalName.lastIndexOf('.');
								finalName = `${finalName.slice(0, dot)}-${count}${finalName.slice(dot)}`;
							}
						}
						return finalName;
					};

					// Echoed back to squishFile so a 'floor' outcome can be reported
					// with the number the user actually asked for. Mirrors the guard
					// used when the param was appended, so the two cannot disagree.
					const ceilingBytes =
						typeof fileConfig.targetBytes === 'number' && fileConfig.targetBytes > 0
							? fileConfig.targetBytes
							: 0;

					const totalVariants = formats.length * sizes.length;
					if (totalVariants > 1) sizeComparable = false;
					if (fansOut(fileConfig)) {
						// ── Multi-variant: ONE upload; core fans out server-side and
						// returns a ZIP keyed by requested "{w}x{h}.{fmt}" entries. ──
						// Deliberately skipped for bucket writes: the fan-out answers
						// with a ZIP of all variants, and dest/name are latched onto the
						// upload session at init, so one request can only name one
						// object. Bucket runs fall through to the per-variant loop
						// below, which uploads once per variant and names each write.
						// AI backgrounds are the exception: see fansOut.
						processPhase = 'uploading';
						const MIME_BY_FMT: Record<string, string> = {
							jpg: 'image/jpeg',
							png: 'image/png',
							webp: 'image/webp',
							avif: 'image/avif',
							jxl: 'image/jxl'
						};
						const params = new URLSearchParams(sharedParams.toString());
						params.append('types', formats.join(','));
						if (losslessFormats.length) params.append('lossless', losslessFormats.join(','));
						// Core applies it to the png entries of the ZIP only.
						if (wantsQuantize && formats.includes('png')) params.append('quantize', '1');
						// Requested sizes go verbatim (no origDims echo-skip): core never
						// upscales, so an echoed original size is a harmless no-op, and
						// verbatim keys keep the ZIP-entry mapping deterministic.
						params.append('sizes', sizes.map((s) => `${s.width ?? 0}x${s.height ?? 0}`).join(','));

						// All variants now arrive in ONE response, so their individual
						// downloads would fire in the same tick — browsers block every
						// programmatic download after the first when that happens. Stagger
						// them so each save is honored. (The zip path is immune: it collects
						// entries and emits a single archive at the end.)
						let downloadSlot = 0;
						const deliverVariant = (finalName: string, bytes: Uint8Array, mime: string) => {
							if (downloadAsZip) {
								zipContents[finalName] = bytes;
								return;
							}
							const dlBlob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime });
							setTimeout(() => deliverFile(dlBlob, finalName), downloadSlot++ * 300);
						};

						try {
							const blob = await squishFile(
								file,
								params,
								() => {
									processPhase = 'processing';
								},
								ceilingBytes,
								// One response covers every variant, so the header is
								// per-request: core reports 'hit' only when EVERY entry in
								// the ZIP fits. Named for the file rather than a variant.
								file.name
							);
							processPhase = 'downloading';

							if (blob.type.includes('zip')) {
								const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()));
								for (const [entryName, bytes] of Object.entries(entries)) {
									const m = entryName.match(/^(\d+)x(\d+)\.(\w+)$/);
									const fmt = m ? m[3] : entryName.split('.').pop() || 'jpg';
									const size: SizeEntry = m
										? (sizes.find(
												(s) => (s.width ?? 0) === Number(m[1]) && (s.height ?? 0) === Number(m[2])
											) ?? { width: Number(m[1]), height: Number(m[2]) })
										: sizes[0];
									deliverVariant(
										variantFinalName(fmt, size),
										bytes,
										MIME_BY_FMT[fmt] ?? 'application/octet-stream'
									);
								}
							} else {
								// Deploy-skew fallback: an old core ignores types/sizes and
								// returns a single raw blob — deliver it as the first variant
								// rather than dropping the result.
								console.warn(
									`Expected application/zip for multi-variant request, got "${blob.type}" (old core?)`
								);
								deliverVariant(
									variantFinalName(formats[0], sizes[0]),
									new Uint8Array(await blob.arrayBuffer()),
									blob.type || (MIME_BY_FMT[formats[0]] ?? 'application/octet-stream')
								);
							}

							processedFiles += totalVariants;
							completedFiles = processedFiles;
						} catch (e: any) {
							console.error(`Error squishing ${file.name} (${totalVariants} variants):`, e);
							if (e?.status === 429) {
								hitRateLimit = true;
								openLimitCta(!!jwt, e.limit, usesAi(fileConfig));
								break;
							}
							failedFiles = [
								...failedFiles,
								{
									name: `${file.name} (${totalVariants} variants)`,
									reason:
										e instanceof Error
											? e.message
											: e?.status
												? `Server error ${e.status}`
												: 'Processing failed'
								}
							];
							processedFiles += totalVariants;
							completedFiles = processedFiles;
						}
						continue;
					}

					outer: for (const size of sizes) {
						for (const fmt of formats) {
							processPhase = 'uploading';

							const params = new URLSearchParams(sharedParams.toString());
							params.append('type', fmt);
							if (losslessFormats.includes(fmt)) params.append('lossless', '1');
							if (wantsQuantize && fmt === 'png') params.append('quantize', '1');
							// Forward dimensions, skipping if unchanged from original (unless smartCrop active)
							if (size.width && (size.width !== origDims[fileIdx]?.w || fileConfig.smartCrop))
								params.append('width', String(size.width));
							if (size.height && (size.height !== origDims[fileIdx]?.h || fileConfig.smartCrop))
								params.append('height', String(size.height));

							const finalName = variantFinalName(fmt, size);

							// Core needs the destination filename up front, because writes
							// overwrite and it refuses to guess. Both upload routes carry
							// these: squishFile copies params into the chunked request's
							// init body, where the session stores them until completion.
							if (remoteDest) {
								params.append('dest', remoteDest);
								params.append('name', finalName);
							}

							try {
								const blob = await squishFile(
									file,
									params,
									() => {
										processPhase = 'processing';
									},
									ceilingBytes,
									finalName
								);

								processPhase = 'downloading';

								// A receipt means it was filed, and there is nothing to
								// download. Anything else IS the image — core returns the
								// work rather than losing it when a destination write
								// fails — so it takes the normal download path below.
								const filed = bucketDest && (await wasStored(blob));
								if (filed) bucketStored += 1;
								else if (bucketDest) bucketFallbacks += 1;
								if (filed) sizeComparable = false;
								else {
									bytesIn += file.size;
									bytesOut += blob.size;
								}

								if (filed) {
									// Nothing further: the bytes are in the user's storage.
								} else if (downloadAsZip) {
									const arrayBuffer = await blob.arrayBuffer();
									zipContents[finalName] = new Uint8Array(arrayBuffer as ArrayBuffer);
								} else {
									deliverFile(blob, finalName);
								}
							} catch (e: any) {
								console.error(
									`Error squishing ${file.name} (${fmt} ${size.width}x${size.height}):`,
									e
								);
								if (e?.status === 429) {
									hitRateLimit = true;
									openLimitCta(!!jwt, e.limit, usesAi(fileConfig));
									break outer;
								}
								const variantLabel = [
									multiSize ? `${size.width || size.height}px` : '',
									multiFormat ? fmt : ''
								]
									.filter(Boolean)
									.join(' ');
								failedFiles = [
									...failedFiles,
									{
										name: variantLabel ? `${file.name} (${variantLabel})` : file.name,
										reason:
											e instanceof Error
												? e.message
												: e?.status
													? `Server error ${e.status}`
													: 'Processing failed'
									}
								];
							}

							processedFiles++;
							completedFiles = processedFiles;
						} // end for (fmt)
					} // end outer: for (size)

					if (hitRateLimit) break;
				}
			};

			const workers = [];
			for (let i = 0; i < Math.min(CONCURRENCY_LIMIT, files.length); i++) {
				workers.push(processNextFile());
			}

			await Promise.all(workers);

			if (hitRateLimit) return;

			if (downloadAsZip && Object.keys(zipContents).length > 0) {
				processPhase = 'packing';

				const zipBlob = await zipBlobs(
					Object.entries(zipContents).map(([name, bytes]) => ({
						name,
						blob: new Blob([bytes as Uint8Array<ArrayBuffer>])
					}))
				);
				deliverFile(zipBlob, 'mochified_batch.zip');
			}

			prompt = '';
			files = [];
			uploadMode = null;
			if (fileInputEl) fileInputEl.value = '';
			const successCount = totalFiles - failedFiles.length;
			const runTiming = {
				total_ms: Math.round(performance.now() - submittedAt),
				plan_ms: Math.round(plannedAt - submittedAt)
			};
			if (successCount === 0) {
				posthog.capture('magic_flow_completed', { files: totalFiles, all_failed: true });
				showStatus(
					'error',
					failedFiles[0]?.reason ?? 'All files failed to process. Please try again.',
					failedFiles[0]?.key ?? 'processing_failed'
				);
			} else {
				resultPose = failedFiles.length > 0 ? null : 'done';
				if (failedFiles.length === 0) maybeShowAiNudge();
				if (hasBlend) blendNote = 'shown';
				posthog.capture('magic_flow_completed', {
					files: totalFiles,
					failed: failedFiles.length,
					mascot_pose: resultPose,
					...runTiming,
					delivery_fell_back: bucketFallbacks || undefined,
					// How often a ceiling is unreachable is the number that says
					// whether the quality floor is set right — it is the only
					// feedback on that constant we can get from real traffic.
					target_missed: missedTargets.length || undefined,
					target_scaled: scaledTargets.length || undefined
				});
				// A missed ceiling is not a failure — the user has a working image —
				// but it IS the one thing about this run they must be told, because
				// the file will be rejected by whatever the limit came from. Appended
				// to the success message for the same reason deliveryNote is: the work
				// succeeded, just not in the way that was asked for.
				const sizeNote = [targetNote(missedTargets), scaleNote(scaledTargets)]
					.filter(Boolean)
					.join(' ');
				const msg =
					failedFiles.length > 0
						? `${successCount} of ${totalFiles} images processed. ✨`
						: // The work is done and the user has it — only the destination
							// changed, which the note explains.
							bucketFallbacks > 0
							? `${successCount} image${successCount > 1 ? 's' : ''} processed. ${deliveryNote(
									null,
									remoteDest === 'drive' ? 'Google Drive' : destinationName
								)}`
							: sizeComparable && bytesOut > 0 && bytesOut < bytesIn
								? `${
										successCount === 1 ? 'Squished' : `${successCount} images processed. Squished`
									} ${formatFileSize(bytesIn - bytesOut)} (${(
										((bytesIn - bytesOut) / bytesIn) *
										100
									).toFixed(1)}% smaller). ✨`
								: 'Image(s) processed successfully! ✨';
				showStatus('success', sizeNote ? `${msg} ${sizeNote}` : msg);
				onSuccess?.();
			}
		} catch (err) {
			console.error(err);
			// An unkeyed network failure here is the browser never reaching the
			// prompt service (Safari's "Load failed"), which is nlp_unreachable —
			// the transport drops that happen mid-upload are keyed at their source.
			const failureKey: UploadErrorKey | undefined =
				(err as any)?.errorKey ?? (isNetworkError(err) ? 'nlp_unreachable' : undefined);
			posthog.capture('magic_flow_failed', {
				error_key: failureKey ?? 'unknown',
				error: err instanceof Error ? err.message : String(err)
			});
			// An interrupted/offline fetch (Safari's "Load failed") is an expected
			// network condition, not a code bug — the breadcrumb above and the retry
			// message below cover it; don't report it as an exception.
			if (!isNetworkError(err)) posthog.captureException(err);
			showStatus(
				'error',
				err instanceof Error ? err.message : 'Something went wrong. Please try again.',
				failureKey
			);
		} finally {
			isProcessing = false;
			isRetrying = false;
			speculating = false;
			processPhase = 'idle';
			stager.abandon();
			clearInterval(msgInterval);
			warmedAuth = null;
			// Set by showStatus, which TypeScript cannot see from here: it narrows
			// runOutcome to the null assigned at the top of this function.
			const outcome = runOutcome as RunOutcome | null;
			batchTitle.finish(outcome?.ok ?? true);
			// Only a run that reached an outcome: a quota wall or a declined plan
			// returns with nothing to announce.
			if (outcome)
				notifyBatchDone({
					surface: 'flow',
					ok: outcome.ok,
					body: outcome.text,
					files: inputCount || totalFiles,
					startedAt: runStartedAt
				});
			// This run consumed tokens — refresh the cached count for the next gate.
			checkTokenLimit();
		}
	}
</script>

<svelte:window onpaste={handlePaste} />

{#if statusMessage.type}
	<div
		class="animate-fade-in fixed top-4 right-4 z-50 sm:top-24 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 {statusMessage.type ===
		'error'
			? ''
			: 'pointer-events-none'}"
	>
		<div
			class="flex items-start gap-3 rounded-2xl border px-5 py-3 shadow-xl backdrop-blur-md transition-all duration-300
            {statusMessage.type === 'error'
				? 'border-red-200 bg-red-50/90 text-red-800 shadow-red-500/10'
				: 'border-matcha-green/50 bg-[#F4FBF2]/90 text-[#2E5C31] shadow-green-500/10'}"
		>
			{#if statusMessage.type === 'error'}
				<LazyMochi pose="dizzy" size={32} class="-my-0.5" />
			{:else}
				<LazyMochi pose="done" size={32} class="-my-0.5" />
			{/if}

			<div class="flex min-w-0 flex-col gap-1">
				<span class="text-sm font-bold tracking-tight sm:text-base">{statusMessage.text}</span>
				{#if statusMessage.type === 'error' && statusMessage.key}
					<UploadHelpLink
						errorKey={statusMessage.key}
						surface="magic_flow_status"
						class="self-start text-red-800"
					/>
				{/if}
			</div>
		</div>
	</div>
{/if}

<div bind:this={composeEl} class="w-full {maxWidth}">
	<div
		class="relative rounded-[2rem] transition-all duration-300 {isDragging
			? 'liquid-glow scale-[1.02]'
			: ''}"
	>
		<div
			class="liquid-glass relative overflow-hidden rounded-[2rem] transition-all duration-700 {victoryGlow
				? 'victory-glow'
				: ''}"
			ondragover={handleDragOver}
			ondragleave={handleDragLeave}
			ondrop={handleDrop}
			role="region"
			aria-label="Image processing prompt input area"
		>
			<div
				class="absolute inset-x-0 top-0 z-10 h-[2px] bg-gradient-to-r from-transparent via-white/80 to-transparent"
			></div>

			{#if isDragging}
				<div
					class="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center rounded-[2rem] bg-gradient-to-b from-pink-50/70 to-white/50 backdrop-blur-md"
				>
					<div
						class="animate-float mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/90 shadow-xl shadow-pink-200/60"
					>
						<svg
							class="h-6 w-6 text-mochi-pink"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
							stroke-width="2"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
							/>
						</svg>
					</div>
					<p class="text-lg font-black tracking-tight text-cocoa-ink">Drop to squish</p>
				</div>
			{/if}

			<div class="relative flex flex-wrap items-center gap-3 px-4 pt-6 pb-2 sm:px-6">
				{#each files as file, i}
					<div class="group animate-fade-in relative flex-shrink-0">
						<div class="liquid-bubble h-16 w-16 overflow-hidden rounded-2xl p-1">
							{#if isPdf(file) && filePreviews[i]}
								<!-- Page one, rendered locally by pdf.js. object-top because a
								     square crop of a portrait page should keep the letterhead,
								     which is the part that tells two documents apart. -->
								<div class="relative h-full w-full">
									<img
										src={filePreviews[i]}
										alt="First page of {file.name}"
										width="64"
										height="64"
										draggable="false"
										class="h-full w-full rounded-xl bg-white object-cover object-top"
										onerror={() => {
											releasePdfPreview(file);
											previewByFile.set(file, { url: '', pages: filePageCounts[i] ?? null });
											filePreviews[i] = '';
										}}
									/>
									{#if filePageCounts[i]}
										<span
											class="absolute inset-x-0 bottom-0 rounded-b-xl bg-cocoa-deep/75 py-px text-center text-[8px] font-bold tracking-wide text-white"
										>
											{filePageCounts[i]}
											{filePageCounts[i] === 1 ? 'page' : 'pages'}
										</span>
									{/if}
								</div>
							{:else if isPdf(file)}
								<div
									class="flex h-full w-full items-center justify-center rounded-xl bg-red-50/80 {previewPending[
										i
									]
										? 'motion-safe:animate-pulse'
										: ''}"
								>
									<svg
										class="h-7 w-7 text-red-400"
										fill="none"
										stroke="currentColor"
										viewBox="0 0 24 24"
										stroke-width="1.5"
									>
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
										/>
									</svg>
								</div>
							{:else if isVideoOrAudio(file)}
								<div
									class="flex h-full w-full items-center justify-center rounded-xl bg-blue-50/80"
								>
									<svg
										class="h-7 w-7 text-blue-400"
										fill="none"
										stroke="currentColor"
										viewBox="0 0 24 24"
										stroke-width="1.5"
									>
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25Z"
										/>
									</svg>
								</div>
							{:else if filePreviews[i]}
								<img
									src={filePreviews[i]}
									alt={file.name}
									width="64"
									height="64"
									draggable="false"
									class="h-full w-full rounded-xl object-cover"
									onerror={() => {
										releaseImagePreview(file);
										previewByFile.set(file, { url: '', pages: null });
										filePreviews[i] = '';
									}}
								/>
							{:else}
								<div
									class="flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-xl bg-mochi-strawberry {previewPending[
										i
									]
										? 'motion-safe:animate-pulse'
										: ''}"
								>
									<svg
										class="h-6 w-6 text-mochi-pink/70"
										fill="none"
										stroke="currentColor"
										viewBox="0 0 24 24"
										stroke-width="1.5"
									>
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"
										/>
									</svg>
									<span class="text-[8px] font-bold tracking-wide text-mochi-pink/70 uppercase">
										{file.name.split('.').pop()}
									</span>
								</div>
							{/if}
						</div>
						<button
							onclick={() => removeFile(i)}
							class="absolute -top-2 -right-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-white/90 text-mochi-pink shadow-md backdrop-blur-sm transition-all hover:scale-110 hover:bg-white hover:text-red-500"
							aria-label="Remove {file.name}"
						>
							<svg
								class="h-3.5 w-3.5"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
								stroke-width="3"
							>
								<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
							</svg>
						</button>
					</div>
				{/each}
				<!-- One label, always mounted: a full-width drop area while the tray is
				     empty, the small + tile once files are in. Swapping two labels with
				     {#if} would unmount the open picker's trigger as the first file
				     lands, and iOS Safari then drops that selection. -->
				<label
					for="pfa-file-input"
					class="liquid-bubble flex cursor-pointer items-center rounded-2xl border border-dashed text-mochi-pink transition-colors hover:bg-white/60 {files.length ===
					0
						? 'add-files-empty w-full gap-4 px-4 py-4 sm:px-5'
						: 'h-16 w-16 flex-shrink-0 justify-center border-mochi-pink/30 text-mochi-pink/60 shadow-sm hover:text-mochi-pink'}"
					aria-label={files.length ? 'Add more files' : undefined}
				>
					<span
						class={files.length === 0
							? 'flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-mochi-strawberry'
							: ''}
					>
						<svg
							class="h-6 w-6"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
							stroke-width="2.5"
							aria-hidden="true"
						>
							<path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
						</svg>
					</span>
					{#if files.length === 0}
						<span class="flex min-w-0 flex-col">
							<span class="text-sm font-bold text-cocoa-ink sm:text-base">{t.uploadButton}</span>
							<!-- Nothing to drag on a touch screen. -->
							<span class="text-xs font-medium text-cocoa-milk sm:text-sm pointer-coarse:hidden">
								{t.dropHint}
							</span>
							{#if t.touchHint}
								<span class="hidden text-xs font-medium text-cocoa-milk pointer-coarse:block">
									{t.touchHint}
								</span>
							{/if}
						</span>
					{/if}
				</label>

				<div class="absolute right-8 bottom-0 left-8" class:hidden={files.length === 0}>
					<div
						class="h-[1px] w-full bg-gradient-to-r from-transparent via-cocoa-milk/15 to-transparent"
					></div>
					<div
						class="h-[1px] w-full bg-gradient-to-r from-transparent via-white/60 to-transparent"
					></div>
				</div>
			</div>

			{#if batchTrim}
				{@const k = batchTrim.staged}
				{@const n = batchTrim.offered}
				<!-- Batch-cap notice: the same tier-aware offer as ImageUpload's
				     batch-cap box, set inside the card, in the tray's own pink rather
				     than an error red, because nothing failed. -->
				<div
					class="animate-fade-in mx-4 mt-3 flex items-start gap-3 rounded-2xl border border-mochi-pink/15 bg-mochi-strawberry/70 px-4 py-3 sm:mx-6"
					role="status"
				>
					<div class="flex min-w-0 flex-1 flex-col gap-1">
						<!-- Same message set as ImageUpload's batch box (content-ops
						     handoff 2026-10-20-uploader-limit-messages), with this
						     page's own verb: "send". -->
						<p class="text-xs font-bold text-cocoa-ink sm:text-sm">
							{k} of your {n} files {k === 1 ? 'is' : 'are'} in this batch.
							{#if batchTier === 'guest'}
								Free sends {MAX_FILES} at a time. Without an account that's also the monthly total; a
								free account makes it {FREE_PLAN_QUOTA} a month.
							{:else if batchTier === 'free'}
								Free sends {MAX_FILES} at a time{#if remainingKnown}; you have {availableTokens} uploads
									left this month{/if}.
							{:else if batchTier === 'day'}
								The Day Pass sends {MAX_FILES} at a time{#if remainingKnown}; you have {availableTokens}
									uploads left on it{/if}.
							{:else}
								Your plan sends {MAX_FILES} at a time{#if remainingKnown}; you have {availableTokens}
									uploads left this month{/if}.
							{/if}
						</p>
						{#if (batchTier === 'guest' || batchTier === 'free') && !passPending}
							<div class="mt-1 flex flex-wrap items-start gap-x-3 gap-y-2">
								{#if dayPassEnabled()}
									<!-- Day Pass+ (300) once the drop outnumbers a Day Pass's 100,
									     Day Pass Max (1,000) past 300, matching ImageUpload's batch box. -->
									{@const pass = passForDrop(n)}
									<div class="flex flex-col items-start gap-1 sm:max-w-xs">
										<DayPassButton
											prewarm
											trigger="magic_flow_batch_cap"
											source="batch_cap_box"
											onPaid={handlePassPaid}
											tier={pass.tier}
											properties={{ files_dropped: n }}
											class="rounded-full bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-3.5 py-1.5 text-xs font-black text-white shadow-[0_2px_8px_rgba(240,98,146,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(240,98,146,0.5)]"
										>
											{pass.name} ({pass.tier === 'max'
												? dayPassMaxPrice
												: pass.tier === 'plus'
													? dayPassPlusPrice
													: dayPassPrice}): {BATCH_LIMIT_PAID}
											per batch, {pass.ops} uploads today
										</DayPassButton>
										<p class="text-xs font-medium text-cocoa-deep/70">
											{batchTier === 'guest'
												? `The ${pass.name} needs no signup, lasts 24 hours and takes files up to 75MB.`
												: `The ${pass.name} lasts 24 hours and takes files up to 75MB; when it ends, your free ${FREE_PLAN_QUOTA} starts fresh.`}
										</p>
									</div>
								{:else}
									<a
										href="/pricing"
										onclick={() =>
											posthog.capture('upgrade_cta_clicked', {
												trigger: 'magic_flow_batch_cap',
												source: 'batch_cap_box'
											})}
										class="rounded-full bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-3.5 py-1.5 text-xs font-black text-white shadow-[0_2px_8px_rgba(240,98,146,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(240,98,146,0.5)]"
									>
										Upgrade from {cheapestPlanPrice}/mo for {BATCH_LIMIT_PAID} at a time
									</a>
								{/if}
								{#if batchTier === 'guest'}
									<GoogleSignupInline
										next={page.url.pathname + page.url.search}
										newTab={files.length > 0}
										trigger="magic_flow_batch_cap"
										source="batch_cap_box"
										heading={`Or sign up free: ${FREE_PLAN_QUOTA} uploads a month, ${MAX_FILES} per batch`}
										emailHref={registerHref}
										onEmailClick={() =>
											posthog.capture('signup_cta_clicked', {
												trigger: 'magic_flow_batch_cap',
												source: 'batch_cap_box'
											})}
									/>
								{:else if dayPassEnabled() && n > BATCH_LIMIT_PAID}
									<a
										href="/pricing"
										onclick={() =>
											posthog.capture('upgrade_cta_clicked', {
												trigger: 'magic_flow_batch_cap',
												source: 'batch_cap_box'
											})}
										class="py-1.5 text-xs font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
									>
										Compare plans
									</a>
								{/if}
							</div>
							<p class="mt-1 text-xs font-medium text-cocoa-deep/70">
								{batchTier === 'guest'
									? `Or send ${k === 1 ? 'this one' : `these ${k}`} now and come back with an account or a Day Pass for the rest.`
									: `Or send ${k === 1 ? 'this one' : `these ${k}`} now and add the next ${MAX_FILES} after.`}
							</p>
						{:else}
							<p class="mt-1 text-xs font-medium text-cocoa-deep/70">
								Send {k === 1 ? 'this one' : `these ${k}`}, then add the rest.
							</p>
							{#if batchTier === 'day' && remainingKnown && n > availableTokens}
								<p class="mt-1 text-xs font-medium text-cocoa-deep/70">
									More than your pass covers?
									<a
										href="/pricing"
										onclick={() =>
											posthog.capture('upgrade_cta_clicked', {
												trigger: 'magic_flow_batch_cap',
												source: 'batch_cap_box'
											})}
										class="font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
									>
										Seller is {SELLER_OPS} uploads a month.
									</a>
								</p>
							{/if}
						{/if}
						<LimitsWhy
							errorKey="batch_trimmed"
							surface="magic_flow_batch_cap"
							label="Why was my batch trimmed?"
							class="mt-1 self-start text-cocoa-latte"
						/>
					</div>
					<button
						type="button"
						onclick={() => (batchTrim = null)}
						class="-mt-0.5 -mr-1 flex h-6 w-6 flex-shrink-0 cursor-pointer items-center justify-center rounded-full text-cocoa-milk/60 transition-colors hover:bg-white/70 hover:text-mochi-pink"
						aria-label="Dismiss"
					>
						<svg
							class="h-3.5 w-3.5"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
							stroke-width="3"
						>
							<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
						</svg>
					</button>
				</div>
			{/if}

			{#if pdfFree && !passPending}
				<!-- Said as soon as the PDF is in the tray, not after a prompt: what
				     Free will do with it, and what it will not. -->
				<div
					class="animate-fade-in mx-4 mt-3 flex flex-col gap-1 rounded-2xl border border-mochi-pink/15 bg-mochi-strawberry/70 px-4 py-3 sm:mx-6"
					role="status"
				>
					<p class="text-xs font-bold text-cocoa-ink sm:text-sm">
						Free: compress your PDF, or get the images inside it in a ZIP.
					</p>
					<p class="text-xs font-medium text-cocoa-deep/70">
						Up to {PDF_FREE_PAGES} pages and 20 MB per PDF, and each PDF counts as one image.
						Longer PDFs, and merging, splitting or turning pages into images, need a Day Pass or a paid
						plan.
					</p>
					<div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
						{#if dayPassEnabled()}
							<DayPassButton
								prewarm
								trigger="magic_flow_pdf_gate"
								source="pdf_gate_box"
								onPaid={handlePassPaid}
								class="rounded-full bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-3.5 py-1.5 text-xs font-black text-white shadow-[0_2px_8px_rgba(240,98,146,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(240,98,146,0.5)]"
							>
								Day Pass ({dayPassPrice}): every PDF tool for 24 hours
							</DayPassButton>
						{/if}
						<a
							href="/pricing"
							onclick={() =>
								posthog.capture('upgrade_cta_clicked', {
									trigger: 'magic_flow_pdf_gate',
									source: 'pdf_gate_box'
								})}
							class="py-1.5 text-xs font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
						>
							Compare plans
						</a>
					</div>
				</div>
			{/if}

			<div class="flex flex-col gap-3 px-4 pt-4 pb-3 sm:px-6 sm:pt-5">
				{#if files.length > 0 && !prompt.trim() && !isProcessing}
					<!-- Files alone do nothing here, and the send button stays off until
					     there is a prompt, so say what comes next. -->
					<p class="animate-fade-in -mb-2 text-sm font-bold text-mochi-pink-deep">{t.nextStep}</p>
				{/if}
				<input
					bind:this={fileInputEl}
					id="pfa-file-input"
					type="file"
					multiple
					accept={fileAccept}
					onchange={handleFileSelect}
					aria-label="Upload files"
					class="sr-only"
				/>

				<div class="relative">
					{#if !prompt && !isFocused}
						<div
							aria-hidden="true"
							class="pointer-events-none absolute inset-0 flex items-start py-1 text-base leading-relaxed font-medium text-cocoa-milk/55 transition-opacity duration-300 sm:text-lg {placeholderVisible
								? 'opacity-100'
								: 'opacity-0'}"
						>
							{placeholders[placeholderIndex % placeholders.length]}
						</div>
					{/if}
					<textarea
						bind:this={textareaEl}
						bind:value={prompt}
						oninput={handlePromptInput}
						onkeydown={handleKeydown}
						onfocus={() => {
							isFocused = true;
							warmAuth();
						}}
						onblur={() => (isFocused = false)}
						aria-label="Describe what you want"
						rows="2"
						class="max-h-[200px] min-h-[48px] w-full resize-none [appearance:none] overflow-y-auto border-0 bg-transparent px-0 py-1 text-base leading-relaxed font-medium text-cocoa-ink placeholder-transparent focus:ring-0 focus:outline-none sm:text-lg"
					></textarea>
				</div>
			</div>

			<!-- Suggestions live inside the card, directly under the prompt field:
			     they are completions for what you are about to type, and the resting
			     composer had a large empty band here doing nothing. Keeping them
			     outside also left three stacked centre-aligned rows under the card. -->
			<div class="flex flex-wrap gap-2 px-4 pb-4 sm:px-6">
				{#if showFormatPicker || showRotatePicker}
					<!-- Back button -->
					<button
						onclick={closePickers}
						class="inline-flex flex-shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/60 bg-white/80 px-3 py-1.5 text-xs font-semibold text-cocoa-milk shadow-sm backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-mochi-pink hover:text-mochi-pink hover:shadow-md"
					>
						<svg
							class="h-2.5 w-2.5 flex-shrink-0"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
							stroke-width="2.5"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
							/>
						</svg>
						Back
					</button>
					<!-- Sub-options -->
					{#each showFormatPicker ? formatSuggestions : rotateSuggestions as s}
						<button
							onclick={() => {
								fillPrompt(s.prompt);
								closePickers();
							}}
							class="inline-flex flex-shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/60 bg-gradient-to-r from-[#FF6B9D]/8 to-white/60 px-4 py-1.5 text-xs font-semibold text-cocoa-milk shadow-sm backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-mochi-pink hover:bg-white/80 hover:text-mochi-pink hover:shadow-md"
						>
							{s.label}
						</button>
					{/each}
				{:else}
					<!-- Recent prompts (/flow only). Ahead of the static suggestions
					     because "what I did last time" beats "what we suggest", and
					     styled plainly so ours and theirs stay distinguishable. The
					     arrow-key recall does the same job for keyboard users, but
					     this is the half of the audience on a phone. -->
					{#each recentPrompts as r}
						<button
							onclick={() => {
								posthog.capture('prompt_history_used', { source: 'chip', mode: uploadMode });
								fillPrompt(r.text);
							}}
							title={r.text}
							class="inline-flex max-w-[14rem] flex-shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-cocoa-milk/15 bg-white/60 px-4 py-1.5 text-xs font-semibold text-cocoa-milk/90 shadow-sm backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-mochi-pink hover:bg-white/80 hover:text-mochi-pink hover:shadow-md"
						>
							<svg
								class="h-3 w-3 flex-shrink-0 opacity-50"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
								stroke-width="2"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
								/>
							</svg>
							<span class="truncate">{r.text}</span>
						</button>
					{/each}
					{#if recentPrompts.length > 0}
						<button
							onclick={forgetPrompts}
							aria-label="Clear recent prompts"
							title="Clear recent prompts"
							class="inline-flex flex-shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent px-2 py-1.5 text-cocoa-milk/40 transition-all duration-200 hover:border-cocoa-milk/15 hover:bg-white/60 hover:text-mochi-pink"
						>
							<svg
								class="h-3.5 w-3.5"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
								stroke-width="2.5"
							>
								<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
							</svg>
						</button>
						<span class="mx-1 h-5 w-px flex-shrink-0 self-center bg-cocoa-milk/10"></span>
					{/if}
					<!-- Main suggestions -->
					{#each suggestions as s}
						<button
							onclick={() => fillPrompt(s.prompt)}
							class="inline-flex flex-shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/60 bg-gradient-to-r from-[#FF6B9D]/8 to-white/60 px-4 py-1.5 text-xs font-semibold text-cocoa-milk shadow-sm backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-mochi-pink hover:bg-white/80 hover:text-mochi-pink hover:shadow-md"
						>
							<span class="h-1.5 w-1.5 flex-shrink-0 rounded-full opacity-80 {s.dot}"
							></span>{s.label}
						</button>
					{/each}
					{#if uploadMode !== 'pdf' && uploadMode !== 'video'}
						<!-- Convert to… expander -->
						<button
							onclick={() => {
								showFormatPicker = true;
								showRotatePicker = false;
							}}
							class="inline-flex flex-shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/60 bg-gradient-to-r from-[#FF6B9D]/8 to-white/60 px-4 py-1.5 text-xs font-semibold text-cocoa-milk shadow-sm backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-mochi-pink hover:bg-white/80 hover:text-mochi-pink hover:shadow-md"
						>
							<svg
								class="h-2.5 w-2.5 flex-shrink-0"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
								stroke-width="2.5"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M19.5 12c0-1.232-.046-2.453-.138-3.662a4.006 4.006 0 00-3.7-3.7 48.678 48.678 0 00-7.324 0 4.006 4.006 0 00-3.7 3.7c-.017.22-.032.441-.046.662M19.5 12l3-3m-3 3l-3-3m-12 3c0 1.232.046 2.453.138 3.662a4.006 4.006 0 003.7 3.7 48.656 48.656 0 007.324 0 4.006 4.006 0 003.7-3.7c.017-.22.032-.441.046-.662M4.5 12l3 3m-3-3l-3 3"
								/>
							</svg>
							{t.convertToLabel}
						</button>
						<!-- Rotate… expander -->
						<button
							onclick={() => {
								showRotatePicker = true;
								showFormatPicker = false;
							}}
							class="inline-flex flex-shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/60 bg-gradient-to-r from-[#FF6B9D]/8 to-white/60 px-4 py-1.5 text-xs font-semibold text-cocoa-milk shadow-sm backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-mochi-pink hover:bg-white/80 hover:text-mochi-pink hover:shadow-md"
						>
							<svg
								class="h-2.5 w-2.5 flex-shrink-0"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
								stroke-width="2.5"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
								/>
							</svg>
							{t.rotateLabel}
						</button>
					{/if}
				{/if}
			</div>
			{#if limitNoticeShown && passOffered}
				<div
					role="status"
					class="animate-fade-in mx-3 mb-3 flex flex-col gap-3 rounded-2xl border border-mochi-pink/20 bg-mochi-blush px-4 py-3.5 sm:mx-4 sm:flex-row sm:items-center sm:gap-5"
				>
					<div class="min-w-0 flex-1 text-sm leading-snug text-cocoa-deep">
						<p class="font-black text-cocoa-ink">{passHeading}</p>
						<p class={['mt-1', !pricesSettled && 'invisible']}>{passBody}</p>
						<p class="mt-1 text-xs text-cocoa-deep/80">
							{t.passOnce}
							{#if files.length === 0}{t.limitVideo}{/if}
						</p>
					</div>
					<div class={['flex flex-col items-center gap-1 sm:shrink-0', !pricesSettled && 'invisible']}>
						{@render passCta('notice')}
					</div>
				</div>
			{:else if limitNoticeShown}
				<div
					role="status"
					class="animate-fade-in mx-3 mb-3 flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-2xl border border-mochi-pink/20 bg-mochi-blush px-4 py-3 sm:mx-4"
				>
					<p class="min-w-[13rem] flex-1 text-sm leading-snug text-cocoa-deep">
						<strong class="font-black text-cocoa-ink"
							>{availableTokens > 0
								? t.limitOver(files.length, availableTokens)
								: isAuthenticated
									? t.limitAccount
									: t.limitGuest(GUEST_QUOTA)}</strong
						>
						{#if !isAuthenticated}{t.limitOffer(FREE_PLAN_QUOTA)}{/if}
						{#if availableTokens <= 0 && files.length === 0}{t.limitVideo}{/if}
					</p>
					<a
						href={isAuthenticated ? '/pricing' : registerHref}
						target={files.length > 0 || generatedImages.length > 0 ? '_blank' : undefined}
						onclick={() => {
							if (!isAuthenticated)
								posthog.capture('signup_cta_clicked', { trigger: 'flow_limit_notice', source: 'flow' });
						}}
						data-attr="flow_limit_notice"
						class="shrink-0 rounded-full bg-mochi-pink px-4 py-2 text-sm font-black text-white shadow-sm transition-colors hover:bg-mochi-pink-deep"
						>{isAuthenticated ? t.limitPlans : t.limitSignUp}</a
					>
				</div>
			{/if}
			<!-- A container, so the bar below fits the card rather than the screen: on
			     the homepage the card is a narrow column on a tablet too. -->
			<div class="@container border-t border-white/40 bg-white/20 backdrop-blur-md">
				{#if isProcessing && isRetrying}
					<div
						class="flex items-center gap-2 bg-amber-50/80 px-3 py-2 text-xs font-medium text-amber-800 sm:px-4"
						role="status"
						aria-live="polite"
					>
						<LazyMochi pose="dizzy" size={24} />
						Unstable connection. Pausing and retrying…
					</div>
				{/if}
				{#if isProcessing}
					<div class="relative h-1 overflow-hidden bg-white/20">
						{#if displayPhase === 'thinking' && speculating && uploadPercent > 0 && uploadPercent < 100}
							<!-- Bytes are already moving while the prompt parses: show how far,
							     over a faint pulse that still says "thinking". -->
							<div
								class="absolute inset-0 animate-pulse bg-gradient-to-r from-mochi-pink to-[#e040a0] opacity-25"
							></div>
							<div
								class="relative h-full bg-gradient-to-r from-mochi-pink to-[#e040a0] shadow-[0_0_10px_rgba(240,98,146,0.5)] transition-all duration-300 ease-out"
								style="width: {uploadPercent}%"
							></div>
						{:else if displayPhase === 'thinking' || displayPhase === 'packing'}
							<div
								class="absolute inset-0 animate-pulse bg-gradient-to-r from-mochi-pink to-[#e040a0] opacity-60"
							></div>
						{:else if displayPhase === 'working'}
							{#if uploadPercent < 100}
								<div
									class="h-full bg-gradient-to-r from-mochi-pink to-[#e040a0] shadow-[0_0_10px_rgba(240,98,146,0.5)] transition-all duration-300 ease-out"
									style="width: {uploadPercent}%"
								></div>
							{:else}
								<div
									class="animate-shimmer absolute inset-0 bg-gradient-to-r from-matcha-green via-matcha-leaf to-matcha-green bg-[length:200%_100%] opacity-80"
								></div>
							{/if}
						{/if}
					</div>
				{/if}

				<div class="flex items-center gap-2 px-3 py-2 sm:px-4">
					<!-- Controls -->
					<label
						for="pfa-file-input"
						class="inline-flex flex-shrink-0 cursor-pointer items-center justify-center rounded-xl p-1.5 text-cocoa-milk/60 transition-all hover:bg-white/60 hover:text-mochi-pink"
						aria-label="Attach images"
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
								d="M18.375 12.739l-7.693 7.693a4.5 4.5 0 01-6.364-6.364l10.94-10.94A3 3 0 1119.5 7.372L8.552 18.32m.009-.01l-.01.01m5.699-9.941l-7.81 7.81a1.5 1.5 0 002.112 2.13"
							/>
						</svg>
					</label>
					<!-- In a narrow card the two toggles together push the send button past
					     the edge. They choose how the next run goes, so they step aside
					     while one is running, and the first gets a shorter label. -->
					{#if showAiStyle}
						<div
							class="h-4 w-px flex-shrink-0 bg-white/40 {isProcessing ? 'hidden @xl:block' : ''}"
						></div>
						<button
							type="button"
							aria-label={aiStyle === 'blend' ? 'Background: blend' : 'Background: exact'}
							onclick={() => {
								setAiStyle(aiStyle === 'blend' ? 'exact' : 'blend');
								posthog.capture('ai_background_style_changed', { style: aiStyle });
							}}
							title={aiStyle === 'blend'
								? 'AI backgrounds: Google blends your product into the scene. Click to keep the product exact instead.'
								: 'AI backgrounds: your product stays pixel for pixel and your photo is not sent to Google. Click to blend instead.'}
							class="flex-shrink-0 cursor-pointer text-[10px] font-extrabold tracking-widest whitespace-nowrap text-[#AD1457] uppercase underline decoration-dotted underline-offset-2 transition-colors hover:text-mochi-pink {isProcessing
								? 'hidden @xl:block'
								: ''}"
						>
							<span class="@xl:hidden">Bg:</span><span class="hidden @xl:inline">Background:</span>
							{aiStyle === 'blend' ? 'blend' : 'exact'}
						</button>
					{/if}
					{#if canSaveRemote && files.length > 0}
						<div
							class="h-4 w-px flex-shrink-0 bg-white/40 {isProcessing ? 'hidden @xl:block' : ''}"
						></div>
						<label
							class="flex-shrink-0 cursor-pointer items-center gap-1.5 {isProcessing
								? 'hidden @xl:flex'
								: 'flex'}"
							title={savingRemote
								? `Save results to ${destinationName} instead of downloading`
								: `Save results to ${bucketConnected ? (bucketName ?? 'your bucket') : driveFolder} instead of downloading`}
						>
							<div class="relative">
								<input
									type="checkbox"
									checked={savingRemote}
									onchange={() => {
										// Off flips back to downloading. On picks the connected
										// destination — or the one already remembered, when
										// someone has both.
										destination = savingRemote ? 'download' : bucketConnected ? 'bucket' : 'drive';
										localStorage.setItem(DEST_PREF_KEY, destination);
										posthog.capture('remote_output_toggled', {
											destination
										});
									}}
									class="sr-only"
								/>
								<div
									class="block h-3.5 w-7 rounded-full border transition-all duration-300 {savingRemote
										? 'border-[#F8BBD0] bg-[#F8BBD0]'
										: 'border-[#F8BBD0]/40 bg-mochi-rose shadow-inner'}"
								></div>
								<div
									class="dot absolute top-0.5 left-0.5 h-2.5 w-2.5 rounded-full bg-white shadow-sm transition-transform duration-300 {savingRemote
										? 'translate-x-3.5 transform'
										: ''}"
								></div>
							</div>
							{#if hasBothDestinations && savingRemote}
								<!-- Only when there are genuinely two places results could go.
								     A chooser that never has a second option is noise, so the
								     label stays a plain word for everyone else. -->
								<button
									type="button"
									onclick={(e) => {
										e.preventDefault();
										destination = destination === 'bucket' ? 'drive' : 'bucket';
										localStorage.setItem(DEST_PREF_KEY, destination);
										posthog.capture('remote_output_switched', { destination });
									}}
									title="Switch destination"
									class="cursor-pointer text-[10px] font-extrabold tracking-widest text-[#AD1457] uppercase underline decoration-dotted underline-offset-2 transition-colors hover:text-mochi-pink"
								>
									{destinationLabel}
								</button>
							{:else}
								<span
									class="text-[10px] font-extrabold tracking-widest uppercase transition-colors duration-300 {savingRemote
										? 'text-[#AD1457]'
										: 'text-cocoa-milk/50'}"
								>
									{savingRemote ? destinationLabel : bucketConnected ? 'Bucket' : 'Drive'}
								</span>
							{/if}
						</label>
					{/if}
					<div class="h-4 w-px flex-shrink-0 bg-white/40"></div>
					<!-- Status text -->
					<span
						class="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium tracking-wide text-cocoa-milk/50 {userPlan ===
							'free' &&
						files.length === 0 &&
						!isProcessing
							? 'leading-snug'
							: isProcessing
								? ''
								: 'truncate'}"
					>
						{#if isProcessing}
							<!-- The mascot squishing beside the live phase text (outer span
							     stays overflow-visible so the squash never clips). Only until
							     the plan arrives: its box below shows the same mascot, and two
							     at once read as a duplicate. -->
							{#if !agentMessage}
								<span class="flex flex-shrink-0" out:collapseAway>
									<LazyMochi pose="squish" size={28} />
								</span>
							{/if}
							<span class="flex min-w-0 flex-1 items-center gap-1.5 truncate">
								{#if displayPhase === 'thinking'}
									{#key thinkingText}<span class="animate-fade-in truncate">
											{thinkingText}
										</span>{/key}
									{#if speculating && uploadPercent > 0}
										<span class="flex-shrink-0 text-cocoa-milk/40">
											· {uploadPercent < 100 ? `${uploadPercent}% uploaded` : 'uploaded'}
										</span>
									{/if}
								{:else if displayPhase === 'working'}
									{#if uploadPercent < 100}
										<span class="truncate">
											{uploadMode === 'video' ? 'Converting' : 'Uploading'}{(inputCount ||
												totalFiles) > 1
												? ` ${inputCount || totalFiles} ${uploadMode === 'pdf' ? 'PDFs' : uploadMode === 'video' ? 'files' : 'images'}`
												: '…'}{uploadMode !== 'video'
												? ` (${uploadPercent}%)`
												: uploadPercent < 100
													? ` (${uploadPercent}%)`
													: '…'}
										</span>
									{:else}
										<span class="truncate">{processingLabel}</span>
									{/if}
								{:else if displayPhase === 'packing'}
									<span class="truncate">Packing your zip file…</span>
								{/if}
							</span>
						{:else if bucketStored > 0}
							Saved {bucketStored}
							{bucketStored === 1 ? 'image' : 'images'} to {destinationName}
						{:else if files.length === 0 && prompt.trim() && isAuthenticated}
							No files: this makes a new AI image, {AI_CREDITS + 1} credits
						{:else if files.length === 0}
							{#if userPlan === 'free'}
								<!-- "No files yet" gives way on a phone, and the line may wrap
									there rather than truncate: the cap is the part worth reading. -->
								<span class="hidden sm:inline">{t.noFilesYet} ·</span>
								{#if !remainingKnown}
									{t.freeBatchHint}
								{:else}
									<span class="text-cocoa-milk"
										>{isAuthenticated
											? t.leftAccount(availableTokens)
											: t.leftGuest(availableTokens, GUEST_QUOTA)}</span
									>
								{/if}
							{:else}
								{t.noFilesYet}
							{/if}
						{:else if uploadMode === 'pdf'}
							{files.length} {files.length === 1 ? 'PDF' : 'PDFs'} attached
						{:else if uploadMode === 'video'}
							{files.length} {files.length === 1 ? 'file' : 'files'} attached
						{:else}
							{files.length} {files.length === 1 ? 'image' : 'images'} attached
						{/if}
					</span>
					{#if isProcessing && (inputCount || files.length) >= NOTIFY_MIN_FILES}
						<NotifyMeLink surface="flow" class="flex-shrink-0" />
					{/if}
					<!-- Info tooltip -->
					<button
						onclick={() => (showInfoTooltip = !showInfoTooltip)}
						class="flex h-6 w-6 flex-shrink-0 cursor-pointer items-center justify-center rounded-full text-cocoa-milk/40 transition-all hover:bg-white/60 hover:text-cocoa-milk/70"
						aria-label={t.infoHowLabel}
					>
						<svg
							class="h-3.5 w-3.5"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
							stroke-width="2.5"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z"
							/>
						</svg>
					</button>
					<!-- Send button -->
					<button
						onclick={submit}
						disabled={!prompt.trim() || isProcessing}
						aria-label={isProcessing ? 'Processing…' : 'Submit'}
						class="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl font-bold transition-all duration-300
                        {prompt.trim() && !isProcessing
							? 'cursor-pointer bg-gradient-to-br from-mochi-pink-light to-mochi-pink text-white shadow-[0_2px_8px_rgba(240,98,146,0.4)] hover:-translate-y-0.5 hover:shadow-[0_4px_16px_rgba(240,98,146,0.6)]'
							: isProcessing
								? 'cursor-wait border border-mochi-pink/30 bg-mochi-pink/15 text-mochi-pink'
								: 'cursor-not-allowed border border-mochi-pink/25 bg-white/70 text-mochi-pink/45'}"
					>
						{#if isProcessing}
							<svg
								class="h-4 w-4 animate-spin"
								fill="none"
								viewBox="0 0 24 24"
								aria-hidden="true"
							>
								<circle
									class="opacity-25"
									cx="12"
									cy="12"
									r="10"
									stroke="currentColor"
									stroke-width="3"
								></circle>
								<path
									class="opacity-85"
									fill="currentColor"
									d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z"
								></path>
							</svg>
						{:else}
							<svg
								class="h-4 w-4 translate-x-[1px]"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
								stroke-width="2.5"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"
								/>
							</svg>
						{/if}
					</button>
				</div>
			</div>
		</div>

		{#if showInfoTooltip}
			<div
				class="absolute right-3 bottom-14 z-50 w-64 rounded-2xl border border-white/60 bg-white/95 p-4 shadow-xl shadow-pink-100/40 backdrop-blur-md"
			>
				<div
					class="absolute right-[48px] -bottom-1.5 h-3 w-3 rotate-45 border-r border-b border-white/60 bg-white/95 sm:right-[52px]"
				></div>
				<p class="mb-1 text-[10px] font-black tracking-widest text-mochi-pink uppercase">
					{t.infoHowLabel}
				</p>
				<p class="mb-3 text-xs leading-relaxed text-cocoa-ink/75">
					{t.infoHowBody}
				</p>
				<p class="mb-1 text-[10px] font-black tracking-widest text-mochi-pink uppercase">
					{t.infoFormatsLabel}
				</p>
				<!-- Format names are product nouns, the same in every language. -->
				<p class="mb-3 text-xs leading-relaxed text-cocoa-ink/75">
					JPG · PNG · WebP · AVIF · JPEG XL · HEIC · HEIF · HIF · SVG
				</p>
				<p class="mb-1 text-[10px] font-black tracking-widest text-mochi-pink uppercase">
					{t.infoPdfLabel}
				</p>
				<p class="mb-3 text-xs leading-relaxed text-cocoa-ink/75">
					{t.infoPdfBody}
				</p>
				<p class="mb-1 text-[10px] font-black tracking-widest text-mochi-pink uppercase">
					{t.infoAvLabel}
				</p>
				<p class="text-xs leading-relaxed text-cocoa-ink/75">
					MP4 · WebM · MKV · MOV · MP3 · WAV · AAC · FLAC · OGG {t.infoAvBody}
				</p>
			</div>
			<button
				class="fixed inset-0 -z-10 cursor-default"
				onclick={() => (showInfoTooltip = false)}
				aria-label="Close"
				tabindex="-1"
			></button>
		{/if}
	</div>

	{#if agentMessage}
		<div class="animate-fade-in mt-3 px-1">
			<div
				class="flex items-start gap-3 rounded-2xl border border-l-[3px] py-3.5 pr-5 pl-4 shadow-sm transition-colors duration-500 {agentOutcome ===
				'success'
					? 'border-matcha-green/50 border-l-matcha-leaf bg-gradient-to-r from-[#F1F8E9] to-mochi-bg shadow-green-100/60'
					: agentOutcome === 'error'
						? 'border-amber-200 border-l-amber-400 bg-gradient-to-r from-amber-50 to-mochi-bg shadow-amber-100/60'
						: 'border-mochi-pink/20 border-l-mochi-pink bg-gradient-to-r from-mochi-rose to-mochi-bg shadow-pink-100/60'}"
			>
				{#if agentOutcome === 'success' && resultPose}
					<!-- Centred: a success is nearly always label, plan, result, and the
					     mochi beside the small label alone sat high. The error pose
					     below stays at the top, since that box can grow long. -->
					<LazyMochi pose={resultPose} size={32} class="self-center" />
				{:else if agentOutcome === 'success'}
					<svg
						class="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-matcha-leaf"
						fill="none"
						stroke="currentColor"
						stroke-width="3"
						viewBox="0 0 24 24"
						aria-hidden="true"
					>
						<path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
					</svg>
				{:else if agentOutcome === 'error'}
					<LazyMochi pose="dizzy" size={32} class="-my-1" />
				{:else if isProcessing}
					<LazyMochi pose="squish" size={32} class="self-center" />
				{:else}
					<svg
						class="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-mochi-pink"
						fill="currentColor"
						viewBox="0 0 24 24"
						aria-hidden="true"
					>
						<path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" />
					</svg>
				{/if}
				<div class="min-w-0 flex-1">
					<p
						class="mb-0.5 text-[10px] font-black tracking-widest uppercase {agentOutcome ===
						'success'
							? 'text-[#2E5C31]'
							: agentOutcome === 'error'
								? 'text-amber-700'
								: 'text-mochi-pink'}"
					>
						Magic Flow
					</p>
					<p class="text-sm leading-relaxed font-medium text-cocoa-ink/80">
						{typedMessage}{#if typedMessage.length < agentMessage.length}<span
								class="animate-pulse text-mochi-pink"
							>
								▍
							</span>{/if}
					</p>
					{#if agentOutcomeText}
						<p
							class="animate-fade-in mt-1 text-xs font-bold {agentOutcome === 'success'
								? 'text-[#2E5C31]'
								: 'text-amber-700'}"
						>
							{agentOutcomeText}
						</p>
						{#if agentOutcome === 'error' && agentOutcomeKey}
							<UploadHelpLink
								errorKey={agentOutcomeKey}
								surface="magic_flow_status"
								class="mt-1 text-amber-700"
							/>
						{/if}
					{/if}
					{#if skippedRequests.length > 0}
						<p class="animate-fade-in mt-1 text-xs font-bold text-amber-700">
							Skipped, not supported yet: {skippedRequests.join(', ')}
						</p>
					{/if}
					{#if sizeNote}
						<p class="animate-fade-in mt-1 text-xs font-bold text-amber-700">{sizeNote}</p>
					{/if}
					{#if blendNote && !isProcessing && agentOutcome === 'success'}
						<div class="animate-fade-in mt-2" data-testid="blend-note" aria-live="polite">
							{#if blendNote === 'shown'}
								<p class="text-xs leading-relaxed text-cocoa-ink/80">
									AI can change small details and tidy away wear, so check the result before you use
									it. Selling something used? Keep the product exact instead.
								</p>
								<button
									type="button"
									onclick={() => {
										setAiStyle('exact');
										blendNote = 'switched';
										posthog.capture('ai_background_style_changed', {
											style: 'exact',
											source: 'blend_note'
										});
									}}
									class="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-pink-100 bg-white px-3 py-1.5 text-xs font-bold text-mochi-pink transition-all hover:bg-pink-50"
								>
									Keep product exact next time
								</button>
							{:else}
								<p class="text-xs leading-relaxed text-cocoa-ink/80">
									Done. Your next AI background will keep the product exactly as you photographed it.
								</p>
							{/if}
						</div>
					{/if}
					{#if upscaleOffered && !isProcessing}
						<div class="animate-fade-in mt-2 flex flex-wrap gap-2">
							<button
								type="button"
								onclick={runUpscale}
								class="inline-flex items-center gap-1.5 rounded-xl bg-mochi-pink px-3 py-1.5 text-xs font-bold text-white transition-all hover:bg-mochi-pink-deep"
							>
								{upscaleOffered.edge ? `Upscale to ${upscaleOffered.edge}px` : 'Upscale 2x'}
							</button>
							<button
								type="button"
								onclick={declineUpscale}
								class="inline-flex items-center gap-1.5 rounded-xl border border-pink-100 bg-white px-3 py-1.5 text-xs font-bold text-mochi-pink transition-all hover:bg-pink-50"
							>
								Keep original size
							</button>
						</div>
					{/if}
					{#if extendOffered && !isProcessing}
						<div class="animate-fade-in mt-2 flex flex-wrap gap-2" data-testid="extend-offer">
							<button
								type="button"
								onclick={runExtend}
								class="inline-flex items-center gap-1.5 rounded-xl bg-mochi-pink px-3 py-1.5 text-xs font-bold text-white transition-all hover:bg-mochi-pink-deep"
							>
								Extend with AI · {AI_CREDITS + 1} credits
							</button>
							<button
								type="button"
								onclick={declineExtend}
								class="inline-flex items-center gap-1.5 rounded-xl border border-pink-100 bg-white px-3 py-1.5 text-xs font-bold text-mochi-pink transition-all hover:bg-pink-50"
							>
								Just crop to {extendOffered.shape}
							</button>
						</div>
					{/if}
					{#if aiPhotoAsk && !isProcessing}
						<div class="animate-fade-in mt-2" data-testid="ai-photo-ask">
							<p class="text-xs leading-relaxed font-bold text-cocoa-ink">
								{aiPhotoAsk === 'blend'
									? 'Can we send your photo to Google?'
									: aiPhotoAsk === 'extend'
										? 'This needs an AI model to see your photo'
										: 'This needs to send your photo to Google'}
							</p>
							<p class="mt-1 text-xs leading-relaxed text-cocoa-ink/80">
								{aiPhotoAsk === 'blend'
									? 'Google’s image model blends your product into the scene, with matching light and shadows. Or keep the product exact: we cut it out on our own servers and only your words go to Google.'
									: aiPhotoAsk === 'extend'
										? 'An image model on Cloudflare (FLUX.2 from Black Forest Labs) paints the new edges. Your own pixels are put back exactly as they were.'
										: 'Google’s image model makes the edit from your photo.'}
								Only send photos you have the right to share. We’ll remember this, and you can change
								it in your
								<a href="/dashboard" target="_blank" class="font-bold text-mochi-pink underline">
									dashboard
								</a>.
								<a href="/privacy" target="_blank" class="font-bold text-mochi-pink underline">
									Privacy policy
								</a>
							</p>
							<p class="mt-1 text-xs font-bold text-cocoa-ink">
								Paused: nothing has gone to {aiPhotoAsk === 'extend' ? 'the model' : 'Google'} and nothing
								has been charged.
							</p>
							<div class="mt-2 flex flex-wrap gap-2">
								<button
									type="button"
									onclick={allowAiPhoto}
									disabled={savingAiOptin}
									class="inline-flex items-center gap-1.5 rounded-xl bg-mochi-pink px-3 py-1.5 text-xs font-bold text-white transition-all hover:bg-mochi-pink-deep disabled:opacity-60"
								>
									{aiPhotoAsk === 'blend'
										? 'Allow and blend'
										: aiPhotoAsk === 'extend'
											? 'Allow and extend'
											: 'Allow and edit'}
								</button>
								<button
									type="button"
									onclick={declineAiPhoto}
									disabled={savingAiOptin}
									class="inline-flex items-center gap-1.5 rounded-xl border border-pink-100 bg-white px-3 py-1.5 text-xs font-bold text-mochi-pink transition-all hover:bg-pink-50 disabled:opacity-60"
								>
									{aiPhotoAsk === 'blend'
										? 'Keep product exact'
										: aiPhotoAsk === 'extend'
											? 'Just crop it'
											: 'Don’t send it'}
								</button>
							</div>
						</div>
					{/if}
					{#if noopOffered && !isProcessing}
						<button
							type="button"
							onclick={runDefaultPlan}
							class="animate-fade-in mt-2 inline-flex items-center gap-1.5 rounded-xl border border-pink-100 bg-white px-3 py-1.5 text-xs font-bold text-mochi-pink transition-all hover:bg-pink-50"
						>
							Compress anyway
						</button>
					{/if}
					{#if aiCostOffer && !isProcessing}
						<button
							type="button"
							onclick={runAiBackgrounds}
							class="animate-fade-in mt-2 inline-flex items-center gap-1.5 rounded-xl border border-pink-100 bg-white px-3 py-1.5 text-xs font-bold text-mochi-pink transition-all hover:bg-pink-50"
						>
							Make {aiCostOffer.images} AI images · {aiCostOffer.credits} credits
						</button>
					{/if}
				</div>
			</div>
		</div>
	{/if}

	{#if showAiNudge && !isProcessing}
		<div class="animate-fade-in mt-3 px-1" data-testid="ai-nudge">
			<div
				class="relative rounded-2xl border border-mochi-pink/20 bg-white/70 py-3.5 pr-12 pl-4 shadow-sm"
			>
				<GoogleSignupInline
					next={aiNudgeNext}
					newTab={files.length > 0}
					trigger="ai_nudge"
					source="flow_result"
					heading="Next: put it on a new background with AI. A free account includes up to 4 AI images a month."
					emailHref={`/auth/register?next=${encodeURIComponent(aiNudgeNext)}`}
					onEmailClick={() =>
						posthog.capture('signup_cta_clicked', { trigger: 'ai_nudge', source: 'flow_result' })}
				/>
				<button
					type="button"
					onclick={() => {
						showAiNudge = false;
						posthog.capture('ai_signup_nudge_dismissed');
					}}
					class="absolute top-2.5 right-2.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-cocoa-milk/60 transition-all hover:bg-cocoa-milk/10 hover:text-cocoa-milk"
					aria-label="Dismiss"
				>
					<svg
						class="h-3.5 w-3.5"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
						stroke-width="2.5"
						aria-hidden="true"
					>
						<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
					</svg>
				</button>
			</div>
		</div>
	{/if}

	{#if failedFiles.length > 0}
		<div class="animate-fade-in mt-3 px-1">
			<div
				class="flex items-start gap-3 rounded-2xl border border-l-[3px] border-amber-200 border-l-amber-400 bg-amber-50 py-3.5 pr-5 pl-4"
			>
				<LazyMochi pose="sheepish" size={28} class="-my-0.5" />
				<div>
					<p class="mb-1 text-xs font-bold text-amber-800">
						{failedFiles.length === 1 ? '1 file' : `${failedFiles.length} files`} couldn't be processed.
						Try re-uploading:
					</p>
					<ul class="space-y-0.5 text-xs text-amber-700">
						{#each failedFiles as f}
							<li><span class="font-medium">{f.name}</span>: {f.reason}</li>
						{/each}
					</ul>
				</div>
			</div>
		</div>
	{/if}

	{#if generatedImages.length > 0}
		<div class="animate-fade-in mt-3 px-1">
			<div class="rounded-2xl border border-pink-100 bg-white/70 p-4 shadow-sm backdrop-blur-md">
				<div class="mb-3 flex items-center justify-between gap-2">
					<p class="text-[10px] font-black tracking-widest text-mochi-pink uppercase">Generated</p>
					<div class="flex items-center gap-2">
						<button
							onclick={regenerate}
							disabled={isProcessing}
							class="inline-flex items-center gap-1.5 rounded-xl border border-pink-100 bg-white px-3 py-1.5 text-xs font-bold text-mochi-pink transition-all hover:bg-pink-50 disabled:cursor-not-allowed disabled:opacity-50"
						>
							<svg
								class="h-3.5 w-3.5"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
								stroke-width="2.5"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
								/>
							</svg>
							Regenerate{createParams ? ` · ${createCost(createParams)} credits` : ''}
						</button>
						<button
							onclick={downloadAllGen}
							class="inline-flex items-center gap-1.5 rounded-xl bg-mochi-pink px-3 py-1.5 text-xs font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-mochi-pink-deep"
						>
							<svg
								class="h-3.5 w-3.5"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
								stroke-width="2.5"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
								/>
							</svg>
							Download all (ZIP)
						</button>
					</div>
				</div>
				<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
					{#each generatedImages as g (g.name)}
						<div
							class="group relative overflow-hidden rounded-xl border border-pink-50 bg-mochi-bg"
						>
							<img
								src={g.url}
								alt={g.label}
								loading="lazy"
								class="aspect-square w-full bg-white object-contain"
							/>
							<div class="flex items-center justify-between gap-1 px-2 py-1.5">
								<span class="min-w-0 flex-1 truncate text-[10px] font-bold text-cocoa-milk">
									{#if g.isOriginal}<span class="text-mochi-pink">
											★
										</span>{/if}{g.label}{#if g.width}<span class="opacity-60">
											· {g.width}×{g.height}
										</span>{/if}
								</span>
								<button
									onclick={() => downloadGen(g)}
									aria-label="Download {g.label}"
									class="flex-shrink-0 rounded-lg p-1 text-cocoa-milk/60 transition-all hover:bg-pink-50 hover:text-mochi-pink"
								>
									<svg
										class="h-3.5 w-3.5"
										fill="none"
										stroke="currentColor"
										viewBox="0 0 24 24"
										stroke-width="2.5"
									>
										<path
											stroke-linecap="round"
											stroke-linejoin="round"
											d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
										/>
									</svg>
								</button>
							</div>
						</div>
					{/each}
				</div>
			</div>
		</div>
	{/if}
</div>

<!-- The Day Pass button and the small way to the plans, for the notice and the modal. -->
{#snippet passCta(source: 'notice' | 'modal')}
	<DayPassButton
		trigger="flow_free_limit"
		{source}
		prewarm={source === 'modal' || files.length > 0}
		onPaid={handlePassPaid}
		class="w-full rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-5 py-3 text-center text-sm font-black text-white shadow-[0_2px_8px_rgba(240,98,146,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(240,98,146,0.5)]"
		>{t.passButton(dayPassPrice)}</DayPassButton
	>
	{#if source === 'modal'}
		<p class="mt-1 text-xs text-cocoa-milk">{t.passOnce}</p>
	{/if}
	<a
		href="/pricing"
		target={files.length > 0 || generatedImages.length > 0 ? '_blank' : undefined}
		onclick={() =>
			posthog.capture('upgrade_cta_clicked', { trigger: 'flow_free_limit', source })}
		class="px-3 py-1.5 text-xs font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-deep"
		>{t.limitPlans}</a
	>
{/snippet}

{#if showUpgradeCta}
	<div
		use:portal
		class="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
		onclick={() => (showUpgradeCta = false)}
		role="dialog"
		aria-modal="true"
	>
		<div
			class="relative w-full max-w-sm rounded-3xl bg-white p-8 shadow-2xl"
			onclick={(e) => e.stopPropagation()}
		>
			<button
				onclick={() => (showUpgradeCta = false)}
				class="absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-cocoa-milk/8 text-cocoa-milk/50 transition-all hover:bg-cocoa-milk/15 hover:text-cocoa-milk"
				aria-label="Close"
			>
				<svg
					class="h-4 w-4"
					fill="none"
					stroke="currentColor"
					viewBox="0 0 24 24"
					stroke-width="2.5"
				>
					<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
				</svg>
			</button>
			<div class="mb-4">
				<LazyMochi pose="sheepish" size={64} />
			</div>
			{#if upgradeCtaMode === 'ai_images'}
				<h3 class="mb-2 text-lg font-bold text-cocoa-ink">
					You've used your 4 AI images this month
				</h3>
				<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
					{#if userPlan === 'day'}A Day Pass doesn't add more.{/if}
					Seller gives you up to 50 a month, in 2K instead of 1K. Compressing and converting still work
					as normal with what you have left.
				</p>
			{:else if upgradeCtaMode === 'ai_credits'}
				<h3 class="mb-2 text-lg font-bold text-cocoa-ink">Not enough credits for that</h3>
				<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
					An AI image uses {AI_CREDITS} credits, plus 1 for each file you get back. Upgrade for more,
					or wait for your allowance to reset.
				</p>
			{:else if upgradeCtaMode === 'pdf'}
				<h3 class="mb-2 text-lg font-bold text-cocoa-ink">This PDF tool is on paid plans</h3>
				<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
					Merging or splitting a PDF, or turning its pages into images, needs a paid plan or a Day Pass. Compressing a PDF and
					pulling the images out of one are free up to {PDF_FREE_PAGES} pages, and so is turning
					images into a PDF.
				</p>
			{:else if upgradeCtaMode === 'pdf_limit'}
				<h3 class="mb-2 text-lg font-bold text-cocoa-ink">This PDF is too big for your plan</h3>
				<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
					{#if userPlan === 'free'}
						Free compresses PDFs and pulls their images out, up to {PDF_FREE_PAGES} pages and 20 MB. The Day
						Pass and every paid plan take up to {PDF_MAX_PAGES} pages and 100 MB.
					{:else}
						Your plan compresses PDFs and extracts images up to {PDF_MAX_PAGES} pages, but the other PDF tools
						stop at {PDF_PAGE_CAP_STANDARD}. Growth runs all of them up to {PDF_MAX_PAGES}.
					{/if}
				</p>
			{:else if passOffered}
				<h3 class="mb-2 text-lg font-bold text-cocoa-ink">{passHeading}</h3>
				<p
					class={['mb-5 text-sm leading-relaxed text-cocoa-milk', !pricesSettled && 'invisible']}
				>
					{passBody}
				</p>
			{:else}
				<h3 class="mb-2 text-lg font-bold text-cocoa-ink">You've used your quota</h3>
				<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
					You've reached your plan's processing limit. Upgrade to get more images per month and
					unlock batch processing up to 25 files.
				</p>
			{/if}
			{#if upgradeCtaMode === 'quota' && passOffered}
				<div class={['mb-3 flex flex-col items-center gap-1', !pricesSettled && 'invisible']}>
					{@render passCta('modal')}
				</div>
			{:else}
				<a
					href="/pricing"
					class="mb-3 block w-full rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink py-3 text-center font-black text-white shadow-lg shadow-pink-200/50 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-pink-300/60"
				>
					Upgrade plan
				</a>
			{/if}
			<button
				onclick={() => (showUpgradeCta = false)}
				class="block w-full cursor-pointer rounded-2xl border border-cocoa-milk/15 py-3 text-center font-bold text-cocoa-milk transition-all duration-200 hover:bg-cocoa-milk/5"
			>
				Maybe later
			</button>
		</div>
	</div>
{/if}

{#if showSignupCta}
	<div
		use:portal
		class="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
		onclick={() => (showSignupCta = false)}
		role="dialog"
		aria-modal="true"
	>
		<div
			class="relative w-full max-w-sm rounded-3xl bg-white p-8 shadow-2xl"
			onclick={(e) => e.stopPropagation()}
		>
			<button
				onclick={() => (showSignupCta = false)}
				class="absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-cocoa-milk/8 text-cocoa-milk/50 transition-all hover:bg-cocoa-milk/15 hover:text-cocoa-milk"
				aria-label="Close"
			>
				<svg
					class="h-4 w-4"
					fill="none"
					stroke="currentColor"
					viewBox="0 0 24 24"
					stroke-width="2.5"
				>
					<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
				</svg>
			</button>
			<div class="mb-4">
				<LazyMochi pose={signupCtaMode === 'ai' ? 'celebrate' : 'sheepish'} size={64} />
			</div>
			{#if signupCtaMode === 'ai'}
				<h3 class="mb-2 text-lg font-bold text-cocoa-ink">Try AI images free</h3>
				<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
					Create a free account for up to 4 AI images, backgrounds or edits a month, from the same
					25 free credits you compress with.
				</p>
			{:else}
				<h3 class="mb-2 text-lg font-bold text-cocoa-ink">You've hit the free limit</h3>
				<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
					Without an account you get 3 free images per month. Create a free account for 25
					images/month, or upgrade for even more.
				</p>
			{/if}
			<a
				href={registerHref}
				target={files.length > 0 ? '_blank' : undefined}
				class="mb-3 block w-full rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink py-3 text-center font-black text-white shadow-lg shadow-pink-200/50 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-pink-300/60"
			>
				Create free account
			</a>
			<div class="mb-3">
				<GoogleSignupInline
					next={page.url.pathname + page.url.search}
					newTab={files.length > 0}
					trigger="limit_reached_modal"
					source="limit_modal"
					block
				/>
			</div>
			<a
				href="/pricing"
				class="block w-full rounded-2xl border border-cocoa-milk/15 py-3 text-center font-bold text-cocoa-milk transition-all duration-200 hover:bg-cocoa-milk/5"
			>
				See plans
			</a>
		</div>
	</div>
{/if}

<style>
	.victory-glow {
		animation: victory-pulse 1.8s ease-out forwards;
	}

	@keyframes victory-pulse {
		0% {
			box-shadow:
				0 8px 32px 0 rgba(240, 98, 146, 0.15),
				0 0 0 0 rgba(165, 214, 167, 0);
		}
		20% {
			box-shadow:
				0 8px 32px 0 rgba(165, 214, 167, 0.5),
				0 0 60px 12px rgba(165, 214, 167, 0.35);
		}
		60% {
			box-shadow:
				0 8px 32px 0 rgba(165, 214, 167, 0.3),
				0 0 40px 8px rgba(165, 214, 167, 0.2);
		}
		100% {
			box-shadow:
				0 8px 32px 0 rgba(240, 98, 146, 0.15),
				0 0 0 0 rgba(165, 214, 167, 0);
		}
	}

	/* Dark: the same crisp green as ImageUpload's dark pulse (pale matcha at
	   half opacity is a fog on the dark page), starting and ending on the dark
	   pane's own shadow so it doesn't jump when the class comes off. Same
	   four layers in every frame so they interpolate. */
	:global(html[data-theme='dark'] .theme-root) .victory-glow {
		animation-name: victory-pulse-dark;
	}
	@keyframes victory-pulse-dark {
		0%,
		100% {
			box-shadow:
				0 2px 6px -2px rgba(0, 0, 0, 0.4),
				0 18px 48px -12px rgba(240, 98, 146, 0.16),
				0 40px 80px -32px rgba(0, 0, 0, 0.5),
				inset 0 1px 0 0 rgba(255, 255, 255, 0.06);
		}
		20% {
			box-shadow:
				0 0 0 1px rgba(129, 199, 132, 0.55),
				0 0 48px 6px rgba(102, 187, 106, 0.24),
				0 40px 80px -32px rgba(0, 0, 0, 0.5),
				inset 0 1px 0 0 rgba(255, 255, 255, 0.06);
		}
		60% {
			box-shadow:
				0 0 0 1px rgba(129, 199, 132, 0.3),
				0 0 36px 4px rgba(102, 187, 106, 0.14),
				0 40px 80px -32px rgba(0, 0, 0, 0.5),
				inset 0 1px 0 0 rgba(255, 255, 255, 0.06);
		}
	}

	/* The compose bar is the largest object on /flow and the actual product, so
	   it has to hold its own against the hero type above it. The previous values
	   (40%/10% white on a white border) dissolved into the page's pink wash: the
	   top edge was invisible and only the shadow hinted the card was there.
	   Higher fill opacity + a pink hairline + a layered pink shadow read as a
	   lifted surface against both the wash and the cream background. */
	.liquid-glass {
		background: linear-gradient(
			135deg,
			rgba(255, 255, 255, 0.72) 0%,
			rgba(255, 255, 255, 0.38) 100%
		);
		backdrop-filter: blur(24px);
		-webkit-backdrop-filter: blur(24px);
		border: 1px solid rgba(240, 98, 146, 0.14);
		box-shadow:
			0 2px 6px -2px rgba(108, 63, 49, 0.06),
			0 18px 48px -12px rgba(240, 98, 146, 0.26),
			0 40px 80px -32px rgba(240, 98, 146, 0.18),
			inset 0 1px 0 0 rgba(255, 255, 255, 0.9),
			inset 0 -1px 0 0 rgba(255, 255, 255, 0.35);
	}

	/* The dark-mode trial (see $lib/theme.ts): the white glass
	   becomes a warm dark pane with the same pink hairline and glow. */
	:global(html[data-theme='dark'] .theme-root) .liquid-glass {
		background: linear-gradient(135deg, rgba(48, 37, 41, 0.86) 0%, rgba(35, 28, 30, 0.72) 100%);
		border-color: rgba(240, 98, 146, 0.22);
		box-shadow:
			0 2px 6px -2px rgba(0, 0, 0, 0.4),
			0 18px 48px -12px rgba(240, 98, 146, 0.16),
			0 40px 80px -32px rgba(0, 0, 0, 0.5),
			inset 0 1px 0 0 rgba(255, 255, 255, 0.06);
	}
	:global(html[data-theme='dark'] .theme-root) .liquid-bubble {
		background: rgba(255, 255, 255, 0.05);
		border-color: rgba(255, 255, 255, 0.1);
		box-shadow:
			inset 0 1px 2px rgba(255, 255, 255, 0.06),
			0 4px 12px rgba(0, 0, 0, 0.3);
	}

	.liquid-bubble {
		background: rgba(255, 255, 255, 0.25);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		box-shadow:
			inset 0 2px 4px rgba(255, 255, 255, 0.6),
			inset 0 -2px 4px rgba(0, 0, 0, 0.05),
			0 4px 12px rgba(240, 98, 146, 0.1);
		border: 1px solid rgba(255, 255, 255, 0.5);
	}

	/* The empty tray's drop area: flatter than a file tile, with a dashed edge
	   strong enough to read as somewhere to drop. */
	.add-files-empty,
	:global(html[data-theme='dark'] .theme-root) .add-files-empty {
		border: 2px dashed rgba(240, 98, 146, 0.38);
		box-shadow: none;
	}
	.add-files-empty:hover,
	:global(html[data-theme='dark'] .theme-root) .add-files-empty:hover {
		border-color: #f06292;
	}

	.liquid-glow {
		box-shadow:
			0 0 0 2px rgba(240, 98, 146, 0.4),
			0 0 40px rgba(240, 98, 146, 0.2),
			inset 0 0 20px rgba(255, 255, 255, 0.5);
	}

	.no-scrollbar {
		-ms-overflow-style: none;
		scrollbar-width: none;
	}
	.no-scrollbar::-webkit-scrollbar {
		display: none;
	}

	@keyframes fade-in {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}
	.animate-fade-in {
		animation: fade-in 0.3s ease-out forwards;
	}

	@keyframes shimmer {
		0% {
			background-position: 200% 0;
		}
		100% {
			background-position: -200% 0;
		}
	}
	.animate-shimmer {
		animation: shimmer 1.8s ease-in-out infinite;
	}
</style>
