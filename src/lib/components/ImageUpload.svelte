<script lang="ts">
	import { untrack } from 'svelte';
	import { zipBlobs } from '$lib/zipWorker';
	import { saveBlob } from '$lib/saveBlob';
	import { deliverFile, saveFile, waitsForTap } from '$lib/saveFile';
	import { SvelteSet } from 'svelte/reactivity';
	import { readUsageBadge, writeUsageBadge, type UsageBadge } from '$lib/authHint';
	import { env } from '$env/dynamic/public';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import {
		getPlan,
		getPlanSnapshot,
		getSessionToken,
		invalidatePlanCache,
		resolveRemaining,
		GUEST_QUOTA,
		FREE_PLAN_QUOTA,
		type UsageResponse
	} from '$lib/user';
	import { posthog } from '$lib/analytics';
	import { clientQuery } from '$lib/apiClient';
	// For core's images_processed event (see $lib/apiClient).
	const TOOL_CLIENT = clientQuery('tool_page');
	import { createBatchTitle, notifyBatchDone, NOTIFY_MIN_FILES } from '$lib/batchNotify';
	import NotifyMeLink from '$lib/components/NotifyMeLink.svelte';
	import { formatFileSize } from '$lib/formatSize';
	import { withRetry } from '$lib/uploadRetry';
	import {
		uploadChunked,
		CHUNK_THRESHOLD_BYTES,
		type ChunkedUploadParams
	} from '$lib/uploadChunked';
	import { wsAvailable } from '$lib/uploadWs';
	import { UploadAhead } from '$lib/uploadAhead';
	import { readTargetScale } from '$lib/targetOutcome';
	import { resolveUploadSize, effectiveSize, uploadBodyOf } from '$lib/uploadSize';
	import { checkTruncation, truncationVerdictOf } from '$lib/truncationCheck';
	import {
		uploadErrorMessage,
		type UploadErrorKey,
		readXhrErrorText,
		trackUpload413,
		readRejectLabel,
		readDetectedHeader,
		readDecoderHeader,
		trackReject
	} from '$lib/uploadError';
	import { isNetworkError } from '$lib/chunkRecovery';
	import {
		trackTransfer,
		probeReadable,
		transferProps,
		type TransferState
	} from '$lib/xhrTransfer';
	import UploadHelpLink from '$lib/components/UploadHelpLink.svelte';
	import LimitsWhy from '$lib/components/LimitsWhy.svelte';
	import { portal } from '$lib/portal';
	import { formatPrice, USD_PRICES } from '$lib/currency';
	import { getImagePreview, releaseImagePreview } from '$lib/imagePreview';
	import GoogleSignupInline from '$lib/components/GoogleSignupInline.svelte';
	import DayPassButton from '$lib/components/DayPassButton.svelte';
	import LazyMochi, { loadMochi } from '$lib/components/mochi/LazyMochi.svelte';
	import type { MochiPose } from '$lib/components/mochi/pose';
	import { recordToolUse } from '$lib/recentTools';
	import { withoutMacMetadata, MAC_METADATA_ONLY_MESSAGE } from '$lib/macMetadata';
	import {
		DAY_PASS_ACTION,
		DAY_PASS_MAX_OPS,
		DAY_PASS_OPS,
		DAY_PASS_PLUS_OPS,
		dayPassEnabled,
		dayPassNext,
		dayPassSignIn,
		passForDrop,
		prewarmDayPass,
		resendDayPassLink,
		resumeDayPassReturn,
		retryPaidCheckout,
		dayPassOwed,
		startDayPassCheckout,
		type DayPassActivation,
		type PassTier
	} from '$lib/dayPass';

	const API_URL = env.PUBLIC_API_URL || 'https://api.mochify.app';
	const WORKER_URL = env.PUBLIC_WORKER_URL || 'https://id.mochify.app';

	type FileProgress = {
		file: File;
		progress: number;
		phase: 'uploading' | 'processing' | 'downloading';
		status: 'pending' | 'processing' | 'complete' | 'error';
		error?: string;
		/** Guide section for this file's failure; drives the banner's help link. */
		errorKey?: UploadErrorKey;
		/** X-Mochify-Decoder, kept only to disambiguate the corrupt-image anchor. */
		errorDecoder?: string;
		errorRejectLabel?: string;
		/** Network failures only: what the upload had done (see xhrTransfer.ts). */
		errorTransfer?: TransferState;
		thumbnailUrl?: string;
	};

	const props = $props();
	let {
		types = '.JPG, .JPEG, .PNG, .WEBP, .AVIF, .HEIC, .HEIF, .HIF, .JXL',
		showTypes = true,
		output = 'jpg',
		class: className = '',
		queryParams = '',
		showExifOption = false,
		showSmartMode = false,
		// Start with smartCompress on, for the page whose whole point it is, and
		// what its switch is called there.
		smartModeDefault = false,
		smartModeLabel = 'Smart Mode',
		showDayPass = false,
		// Stripping metadata is the safe default everywhere except the camera
		// pages: a photographer converting HIF wants ISO, shutter, lens and
		// copyright to survive the trip to JPEG. Those pages opt out, which does
		// mean GPS rides along too, so the Strip EXIF toggle is always shown
		// alongside it.
		stripExifDefault = true,
		// Pixel-exact output. Off everywhere by default; the pages that turn it
		// on are the ones whose whole premise is a lossless re-encode (PNG→JXL),
		// where a lossy default would quietly contradict the page's own copy.
		// showLosslessOption additionally renders the toggle so a user with a
		// photographic PNG can drop back to lossy, which is much smaller for
		// photo content even though it is the wrong default for graphics.
		losslessDefault = false,
		showLosslessOption = false,
		// A long-edge resize the page opts into, shown as a switch beside Strip
		// EXIF once files are in. Equal width and height WITHOUT smartCrop fits
		// the photo inside that box, keeps its proportions and never upscales, so
		// a photo already under the target comes back untouched — the same rule
		// the square cropper relies on. A page that sets width/height in its own
		// queryParams should not also turn this on.
		showResizeOption = false,
		resizeLongEdge = 1600,
		resizeLabel = 'Resize',
		resizeDefault = true,
		// A choice of long edges instead of the single switch above, for inputs
		// with no fixed pixel size: an SVG is drawn at whichever size is picked,
		// so the page offers several and "Original" (the size the file declares)
		// as the default. Shown above the dropzone rather than with the toggles,
		// because the SVG pages' how-to has the visitor pick a size first. Uses
		// the same equal width/height box as the switch; set one or the other.
		resizeOptions = [] as number[],
		resizeOptionsLabel = 'Size',
		// A byte ceiling on every output (core's `targetBytes`), for the
		// compress-to-KB pages. Core lowers quality first and scales down only if
		// that is not enough, and the result line reports the final size, the
		// final pixel size and whether it was scaled. Decimal: 50 KB is 50,000
		// bytes, which passes a form that counts 1,024 to the KB as well.
		targetBytes = 0,
		// A number box with a KB / MB choice instead of a preset ceiling, for the
		// general page. Overrides targetBytes.
		showTargetInput = false,
		// Enlarge with core's model, up to 2x, for the enlarge page. Goes with
		// resizeOptions: the first choice (0) is a plain 2x, the others are the
		// long edge to reach. A photo already that size is resized down as usual.
		upscale = false
	} = props;
	const uid = $props.id();
	const resizeGroupName = `resize-${uid}`;
	const hasOutputOverride = $derived('output' in props);

	let stripExif: boolean = $state(stripExifDefault);
	let resizeLongEdgeOn: boolean = $state(resizeDefault);
	// 0 = Original: no width/height sent, so the file keeps its own size.
	let resizeChoice: number = $state(0);
	const resizeTarget = $derived(resizeOptions.length > 0 ? resizeChoice : resizeLongEdge);
	const resizeApplies = $derived(
		resizeOptions.length > 0
			? resizeChoice > 0
			: showResizeOption && resizeLongEdgeOn && resizeLongEdge > 0
	);
	// Core 400s a ceiling under 1,024 bytes; 2 KB is the smallest whole number
	// of KB above that, and nothing real fits in less anyway.
	const TARGET_MIN_BYTES = 2000;
	const TARGET_DEFAULT = { KB: 100, MB: 1 } as const;
	let targetAmount: number | null = $state(TARGET_DEFAULT.KB);
	let targetUnit = $state<'KB' | 'MB'>('KB');
	// Switching unit keeps the target sensible rather than the bare number:
	// "100" in MB is bigger than any file the uploader takes. An untouched
	// default swaps to the other unit's default (100 KB <-> 1 MB); a typed
	// value is converted so the size stays the same (2500 KB -> 2.5 MB).
	function setTargetUnit(unit: 'KB' | 'MB') {
		if (unit === targetUnit) return;
		const from = targetUnit;
		targetUnit = unit;
		if (targetAmount == null || targetAmount <= 0) return;
		if (targetAmount === TARGET_DEFAULT[from]) {
			targetAmount = TARGET_DEFAULT[unit];
			return;
		}
		const converted = unit === 'MB' ? targetAmount / 1000 : targetAmount * 1000;
		targetAmount = Math.round(converted * 1000) / 1000;
	}
	const targetCeiling = $derived(
		showTargetInput
			? targetAmount && targetAmount > 0
				? Math.floor(targetAmount * (targetUnit === 'MB' ? 1_000_000 : 1000))
				: 0
			: targetBytes
	);
	// Core's cap (Upscale.h kMaxPixels). Checked here first so an oversized photo
	// is not uploaded only to be refused; core still decides for files whose size
	// this browser cannot read (HEIC outside Safari).
	const UPSCALE_MAX_PIXELS = 2_100_000;
	function upscaleRefusal(w: number, h: number): string | null {
		if (!w || !h || w * h <= UPSCALE_MAX_PIXELS) return null;
		const enlarges = resizeTarget === 0 || (w < resizeTarget && h < resizeTarget);
		if (!enlarges) return null;
		return `This photo is ${w} x ${h}, and enlarging takes photos up to about 2 megapixels (1600 x 1300). It should already be big enough for most listings.`;
	}
	/** One line per finished file: what size it was and what it is now. */
	let enlargeResults: string[] = $state([]);
	async function enlargeLine(
		name: string,
		from: { width: number; height: number },
		blob: Blob,
		target: number
	): Promise<string | null> {
		const to = await outputDimensions(blob);
		if (!to) return null;
		const now = `${to.width} x ${to.height}`;
		if (!from.width || !from.height) return `“${name}” is now ${now}.`;
		const was = Math.max(from.width, from.height);
		const is = Math.max(to.width, to.height);
		if (is === was) return `“${name}” was already ${now}, so its size is unchanged.`;
		const change = `“${name}”: ${from.width} x ${from.height} to ${now}.`;
		if (is < was) return `${change} It was already bigger than that, so it was resized down.`;
		return target > is + 1 ? `${change} That is 2x, the most it can be enlarged.` : change;
	}
	const targetInvalid = $derived(showTargetInput && targetCeiling < TARGET_MIN_BYTES);
	// One line per output of the last run when a ceiling was set. `bytes` is
	// the image itself (ImageUpload never asks for a ZIP or a bucket write), so
	// it, not X-Mochify-Target, decides whether the limit was met.
	type TargetResult = {
		name: string;
		bytes: number;
		ceiling: number;
		width?: number;
		height?: number;
		scale?: number;
	};
	let targetResults: TargetResult[] = $state([]);
	let smartCompress: boolean = $state(smartModeDefault);
	let lossless: boolean = $state(losslessDefault);
	let isDragging: boolean = $state(false);

	// A file we accepted the type of but cannot convert on this plan. It still
	// gets a card in the tray — silently discarding the user's drop is what made
	// the size ceiling feel like a bug rather than a plan limit — but it is held
	// apart from selectedFiles so it never enters the upload pipeline.
	type BlockedFile = {
		file: File;
		size: number;
		/** Over the paid ceiling: no plan takes it, so no route is offered. */
		overMax: boolean;
		thumbnailUrl?: string;
	};

	let selectedFiles: File[] = $state([]);
	let fileProgress: FileProgress[] = $state([]);
	let oversizedFiles: BlockedFile[] = $state([]);
	// Legal files the batch cap (or the monthly allowance) kept out of this
	// batch. They used to be sliced off and dropped, so a guest who dropped ten
	// had to find and re-pick seven of them; now they wait, frosted, and move
	// into selectedFiles as room opens (see refillFromQueue). Never uploaded
	// from here: only selectedFiles enters the pipeline.
	type QueuedFile = { file: File; thumbnailUrl?: string };
	let queuedFiles: QueuedFile[] = $state([]);

	// The queue won the `batch-queue` experiment (2026-10-26 to 11-23: about
	// twice the paying visitors of the pre-queue uploader, which discarded the
	// overflow), so every visitor gets it now.
	let replayStarted = false;
	$effect(() => () => {
		if (replayStarted) posthog.stopSessionRecording();
	});
	let imageType: string = $state(output);
	// Only these three encoders can emit pixel-exact bytes — the backend 400s a
	// lossless request naming jpg or avif. The type selector can move the output
	// off JXL after the toggle has been set, so both the param and the toggle
	// itself are gated on the CURRENT format rather than on the user's intent.
	const LOSSLESS_FORMATS = ['jxl', 'webp', 'png'];
	const losslessApplies = $derived(LOSSLESS_FORMATS.includes(imageType));
	let isLoading: boolean = $state(false);
	// The /flow compose card's green flash (PromptFormApp's victoryGlow), on a
	// run where every file worked and every target was met, so green always
	// means "all done". Partial, rate-limited and missed-target runs skip it.
	let victoryGlow: boolean = $state(false);
	let victoryTimer: ReturnType<typeof setTimeout> | undefined;
	function triggerVictoryGlow() {
		if (victoryTimer) clearTimeout(victoryTimer);
		victoryGlow = true;
		victoryTimer = setTimeout(() => (victoryGlow = false), 1800);
	}
	// Hard rejections only: unsupported type, unreadable, or a failed run.
	// Batch truncation and oversize both have their own dedicated UI (the
	// batch-cap banner and the per-file error card), so neither lands here.
	let errorMessage: string = $state('');
	// Which guide section answers the message currently in the banner. Kept
	// beside errorMessage rather than derived from it: the message is prose that
	// gets reworded, the key is the stable thing the help link is built from.
	let errorKey: UploadErrorKey | undefined = $state(undefined);
	let errorDecoder: string | undefined = $state(undefined);
	// Mirrors the run-local hitRateLimit so the success banner (which is where a
	// 429 actually surfaces, alongside the files that did convert) can offer the
	// allowance explainer after the run has finished.
	let quotaExhausted: boolean = $state(false);
	let successMessage: string = $state('');
	// The mascot beside the success message: only for a run where everything
	// went through. A partial run or a 429 keeps the plain check, since a
	// celebrating mochi next to "2 failed" reads wrong. Also sent as
	// `mascot_pose` on manual_compress_completed for the before/after read.
	let resultPose: MochiPose | null = $state(null);
	// The run's one download, kept so the success banner can name it and offer
	// it again: we can't see where the browser put it (silent save, a save-as
	// prompt the visitor dismissed, a custom folder, iOS Files). Only a run that
	// produced a single file or zip keeps it; a multi-part run would hold every
	// part in memory. Raw so Svelte doesn't try to proxy the Blob.
	let lastDownload: { blob: Blob; name: string } | null = $state.raw(null);
	let totalOriginalSize: number = $state(0);
	let fileInputElement: HTMLInputElement;
	// Two at once, so the next file uploads while core processes the previous
	// one; upload bandwidth is shared, so more would not upload any faster. Kept
	// below /flow's 4 because this runs on the public solution pages, mostly for
	// anonymous users, against the same 4 core workers. Files are pulled by a
	// pool (a slow file does not hold up a whole batch), and the bar shows one
	// phase for the run (see setPhase in compressImage).
	const CONCURRENT_UPLOADS = 2;

	// ---- Tier limits ------------------------------------------------------
	// Guest and Free share the per-batch and per-file ceilings; the only thing
	// an account buys is the monthly allowance (3 -> 25). Only a paid plan lifts
	// the batch and file-size caps, which is why the batch-cap upsell has to
	// offer Pro and cannot promise anything from signing up.
	const BATCH_LIMIT_STANDARD = 3;
	// 10 when enlarging: it is seconds of server time a photo, not a fraction of one.
	const BATCH_LIMIT_PAID = $derived(upscale ? 10 : 25);

	const FILE_SIZE_LIMIT_STANDARD = 20 * 1024 * 1024;
	const FILE_SIZE_LIMIT_PAID = 75 * 1024 * 1024;
	// Files past the batch cap are held in the queue rather than discarded, up
	// to this many. A queued File is a handle, not its bytes, so this is cheap;
	// it is sized to hif-to-jpg's camera-shoot drops (mean 52 files per cap hit,
	// max 1,710, content-ops 2026-10-19 baseline; 37 people in December 2026
	// dropped more than the 500 this used to be, up to 2,490, and lost the rest
	// without a word). Anything past it is counted in `notHeld` and said. Only the
	// first QUEUE_VISIBLE get a (frosted) thumbnail decoded for them.
	const QUEUE_HOLD_LIMIT = 3000;
	const QUEUE_VISIBLE = 4;
	// What the Day Pass actually buys (DAY_PASS_OPS), and Day Pass+'s
	// (DAY_PASS_PLUS_OPS), in the unit the count walls are denominated in.
	// Named because the pass has to be explained wherever it is offered: "Day
	// Pass" tells a first-time visitor nothing, "100 conversions in 24 hours"
	// tells them whether it solves the problem in front of them. Day Pass+ is
	// offered instead wherever the files on the page outnumber a Day Pass, and
	// Day Pass Max (DAY_PASS_MAX_OPS) wherever they outnumber Day Pass+.
	// Seller's monthly allowance, quoted on the batch-cap box for drops too big
	// for a Day Pass. Keep in step with /pricing.
	const SELLER_OPS = 300;
	// The next tier's allowance, quoted to a subscriber who runs out. Keep in
	// step with /pricing and the tokens worker's PLAN_LIMITS.
	const PRO_OPS = 1200;
	const GROWTH_OPS = 5000;

	// Prices in cents, the unit Polar quotes. These are what everyone sees
	// unless Polar holds a price in the visitor's own currency: this component
	// renders on prerendered pages, so the country is only knowable after
	// hydration (see /api/prices).
	const DAY_PASS_USD = USD_PRICES.dayPass;
	const DAY_PASS_PLUS_USD = USD_PRICES.dayPassPlus;
	const DAY_PASS_MAX_USD = USD_PRICES.dayPassMax;
	const CHEAPEST_PAID_MONTHLY_USD = 799;

	type LocalPrices = { currency: string; prices: Record<string, number> };
	let localPrices = $state<LocalPrices | null>(null);
	let pricesRequested = false;

	const priceCurrency = $derived(localPrices?.currency ?? 'usd');
	const dayPassPrice = $derived(
		formatPrice(localPrices?.prices?.dayPass ?? DAY_PASS_USD, priceCurrency)
	);
	const dayPassPlusPrice = $derived(
		formatPrice(localPrices?.prices?.dayPassPlus ?? DAY_PASS_PLUS_USD, priceCurrency)
	);
	const dayPassMaxPrice = $derived(
		formatPrice(localPrices?.prices?.dayPassMax ?? DAY_PASS_MAX_USD, priceCurrency)
	);
	// Said wherever the pass is sold, because most Indian buyers look for UPI and
	// nothing before Polar's form mentioned it. Keyed on the currency, not the
	// country: Polar shows UPI on checkouts priced in INR.
	const upiOffered = $derived(priceCurrency === 'inr');
	const passPrice = (tier: PassTier) =>
		tier === 'max' ? dayPassMaxPrice : tier === 'plus' ? dayPassPlusPrice : dayPassPrice;
	/** Name, price and allowance of the pass that covers a drop of `n` files. */
	const passOffer = (n: number) => {
		const pass = passForDrop(n);
		return { ...pass, price: passPrice(pass.tier) };
	};
	/** `plan_offered` for a pass, as the batch-cap box's clicks record it. */
	const passPlanOffered = (tier: PassTier) =>
		tier === 'max' ? 'day_pass_max' : tier === 'plus' ? 'day_pass_plus' : 'day_pass';
	const cheapestPlanPrice = $derived(
		formatPrice(localPrices?.prices?.sellerMonthly ?? CHEAPEST_PAID_MONTHLY_USD, priceCurrency)
	);
	// Quoted by the batch-cap box for drops bigger than Seller's month.
	const proPlanPrice = $derived(
		formatPrice(localPrices?.prices?.proMonthly ?? USD_PRICES.proMonthly, priceCurrency)
	);
	const growthPlanPrice = $derived(
		formatPrice(localPrices?.prices?.growthMonthly ?? USD_PRICES.growthMonthly, priceCurrency)
	);

	// Deliberately lazy. Every price string below sits inside an upgrade wall,
	// a batch-cap banner or the file-too-large modal, none of which can appear
	// before the visitor hands us files — so fetching here keeps the price
	// ahead of the first wall while sparing the request on every landing-page
	// view. Failure is silent: USD is already on screen and stays.
	async function loadLocalPrices() {
		if (pricesRequested) return;
		pricesRequested = true;
		try {
			const res = await fetch('/api/prices');
			if (!res.ok) return;
			const body = (await res.json()) as { pricing: LocalPrices | null };
			if (body.pricing) localPrices = body.pricing;
		} catch {
			/* stay on USD */
		}
	}

	type UserTier = 'guest' | 'free' | 'pro';

	let plan: 'free' | 'seller' | 'pro' | 'day' | 'growth' = $state('free');
	let isAuthed: boolean = $state(false);
	// Monthly ops for an authenticated plan, as reported by /api/usage — not a
	// local copy of the pricing table. Guests get GUEST_QUOTA instead. This is the
	// caller's own allowance, so never quote it in a signup offer: use FREE_PLAN_QUOTA.
	let planQuota = $state(25);

	// The single tier value every limit and every string keys off.
	//
	// Plan is tested first: getPlan() only ever answers non-'free' for a caller
	// with a session, so a paid plan implies authentication even in the window
	// before getSessionToken() resolves — checking isAuthed first would briefly
	// demote a Pro user to guest limits on mount. isAuthed then separates guest
	// from free, which plan alone cannot do, since getPlan() answers 'free' for
	// signed-out callers too.
	const userTier: UserTier = $derived(plan !== 'free' ? 'pro' : isAuthed ? 'free' : 'guest');
	// The limit messages split the paid tier further: a Day Pass holder's
	// allowance is the pass, and a subscriber is never offered a Day Pass
	// (their route is the next tier up). Limits themselves still key off userTier.
	type LimitTier = 'guest' | 'free' | 'day' | 'seller' | 'pro' | 'growth';
	const limitTier = $derived((userTier === 'pro' ? plan : userTier) as LimitTier);
	const isSubscriber = $derived(
		limitTier === 'seller' || limitTier === 'pro' || limitTier === 'growth'
	);
	const batchLimit = $derived(userTier === 'pro' ? BATCH_LIMIT_PAID : BATCH_LIMIT_STANDARD);
	const maxFileSize = $derived(
		userTier === 'pro' ? FILE_SIZE_LIMIT_PAID : FILE_SIZE_LIMIT_STANDARD
	);
	const maxFileSizeMb = $derived(Math.round(maxFileSize / 1024 / 1024));
	const paidFileSizeMb = FILE_SIZE_LIMIT_PAID / 1024 / 1024;
	const monthlyQuota = $derived(userTier === 'guest' ? GUEST_QUOTA : planQuota);

	// Gates the usage badge. Both lookups are async and the initial state reads
	// as a guest, so rendering before they settle would flash "3 guest uploads
	// remaining this month" at a signed-in Pro user — on a funnel page, the one
	// number they'd be most annoyed to see misreported.
	let tierResolved: boolean = $state(false);
	// The session token as last looked up, for upload-ahead, and how many drops
	// are still being taken in. See `ahead` below.
	let lastJwt: string | null = null;
	let ingesting = $state(0);

	$effect(() => {
		// Untracked: a Day Pass activation refreshes page data, and re-running this
		// would set the paid tier before recheckTier() sees it change, so the
		// waiting files would never start.
		const sessionToken = untrack(() => page.data.session?.token as string | undefined);
		const sessionPromise = sessionToken ? Promise.resolve(sessionToken) : getSessionToken();
		void sessionPromise.then(async (jwt) => {
			isAuthed = !!jwt;
			lastJwt = jwt;
			if (!jwt) {
				plan = 'free';
				planQuota = FREE_PLAN_QUOTA;
				tierResolved = true;
				return;
			}
			const snapshot = await getPlanSnapshot();
			plan = snapshot.plan;
			planQuota = snapshot.quota;
			tierResolved = true;
			// Signed-in only, deliberately. For someone with an account the
			// remaining count is a budget they already know they have, and
			// showing it on arrival is useful. For a guest it is a scarcity
			// number attached to a product they have not tried yet, which is
			// more likely to close the tab than to convert; their count is
			// fetched on first drop instead (see processFiles). It also keeps
			// the anonymous majority of landing-page traffic, bots and bounces
			// included, from costing a /v1/usage or /api/usage call per pageview.
			void checkTokenLimit();
		});
	});

	// What the last ingest staged versus what it was offered, when the monthly
	// allowance cut the tray: a guest with 1 upload left who drops 3 gets 1
	// staged. Held as a pair so the banner can name both numbers, and cleared by
	// anything that invalidates them: a new ingest, a manual removal, a run, or
	// a reset. The batch cap needs no such pair: the queue itself is the record.
	let allowanceTrim = $state<{ staged: number; offered: number } | null>(null);

	let showSignupCta = $state(false);
	let showUpgradeCta = $state(false);
	let shaking = $state(false);
	let showUsageHint = $state(false);

	// Buyers come back to whichever page they were converting on, with the
	// converter's own query params intact. The endpoint validates this and adds
	// `day_pass_success=1` itself, so the toast below can't be faked by a link.
	const dayPassReturnTo = $derived(dayPassNext(page.url));
	// Signups from here come back here, files and converter included. A bare
	// /auth/register fell back to /dashboard, which sells Flow instead.
	const registerHref = $derived(`/auth/register?next=${encodeURIComponent(dayPassReturnTo)}`);

	// Submitted by handleButtonClick, which offers the pass without a CTA of its
	// own (the main action button doubles as one for an oversized file). Every
	// other surface renders its own DayPassButton.
	let dayPassDirectForm: HTMLFormElement | undefined = $state();

	// Whether this page may offer the Day Pass at all: the host page has to opt
	// in AND the pass has to be live. Named once because every upsell surface has
	// to ask, and a surface that forgets either half either hides a live offer or
	// posts to a checkout that isn't configured.
	const dayPassOffered = $derived(!!showDayPass && dayPassEnabled());

	let dayPassSuccess = $state(false);
	let dayPassResumeTried = false;
	$effect(() => {
		const returned = page.url.searchParams.has('day_pass_success');
		if (returned) {
			dayPassSuccess = true;
			const clean = new URL(page.url.href);
			clean.searchParams.delete('day_pass_success');
			history.replaceState({}, '', clean.toString());
		}
		// A payment that left the page was never activated by the overlay. Do
		// that now, whether the buyer landed back through the success URL or
		// found their own way; with nothing to resume, the toast keeps pointing
		// at the emailed link.
		if (dayPassResumeTried) return;
		dayPassResumeTried = true;
		void resumeDayPassReturn(returned).then((resumed) => {
			if (resumed)
				handleDayPassPaid(resumed.checkoutUrl, resumed.activation, true, resumed.pass);
			// Paid here earlier and still not activated: say so, rather than
			// leave the limit wall reading as an invitation to pay again.
			else if (dayPassOwed()) dayPassSuccess = dayPassActivating = true;
		});
	});

	// Payment completed in the checkout overlay, so this page (and any files on
	// it) is still here. A guest with no account is signed in by `activateDayPass`
	// before this runs, and a signed-in buyer needs nothing: either way the
	// webhook grants the plan within seconds, so poll for it instead of waiting
	// for a focus change that may never come. A guest whose email already has an
	// account signs in (in a new tab, so the files stay) and the focus re-check
	// unlocks this one; only the leftover cases still depend on the magic link.
	let dayPassPaidAuthed = $state(false);
	let dayPassNeedsSignIn = $state(false);
	// The paid checkout, for "Resend the link" (see `resendDayPassLink`).
	let paidCheckoutUrl: string | null = $state(null);
	let resendState: { text: string; again?: boolean } | null = $state(null);
	let resending = $state(false);
	async function resendLink() {
		if (!paidCheckoutUrl || resending) return;
		resending = true;
		resendState = await resendDayPassLink(paidCheckoutUrl);
		resending = false;
	}
	// Paid, but activation never answered (see `retryPaidCheckout`).
	let dayPassActivating = $state(false);
	let retryingOwed = $state(false);
	async function retryOwedPass() {
		if (retryingOwed) return;
		retryingOwed = true;
		try {
			const retried = await retryPaidCheckout();
			if (retried)
				handleDayPassPaid(retried.checkoutUrl, retried.activation, retried.paid, retried.pass);
			else dayPassActivating = false;
		} finally {
			retryingOwed = false;
		}
	}
	// Which pass was bought, so the note states its real allowance. Unknown when
	// the buyer lands back with nothing to resume; the note then gives no number.
	let paidPass: { name: string; ops: number } | null = $state(null);
	function handleDayPassPaid(
		checkoutUrl: string,
		activation: DayPassActivation,
		paid = true,
		pass: { name: string; ops: number } | null = null
	) {
		paidPass = pass;
		dayPassSuccess = true;
		dayPassActivating = !paid;
		if (activation === 'signed_in') isAuthed = true;
		dayPassPaidAuthed = isAuthed;
		dayPassNeedsSignIn = !isAuthed && activation === 'sign_in';
		paidCheckoutUrl = checkoutUrl;
		resendState = null;
		if (!isAuthed) return;
		let tries = 0;
		const poll = async () => {
			await recheckTier();
			if ((userTier === 'pro' && !insufficientTokens) || ++tries >= 10) return;
			setTimeout(poll, 3000);
		};
		setTimeout(poll, 2000);
	}

	let processPhase: 'idle' | 'uploading' | 'processing' | 'downloading' = $state('idle');
	let uploadPercent: number = $state(0);
	let downloadPercent: number = $state(0);
	// True while a chunked upload is stalled in withRetry's backoff loop after
	// a network drop. Drives the amber "unstable connection" banner.
	let isRetrying: boolean = $state(false);

	// Monthly-allowance tracking. Seeded on mount for signed-in users and on
	// first drop for everyone else — see the tier effect above.
	let availableTokens: number = $state(0);
	let hasCheckedTokens: boolean = $state(false);
	// A known zero, not an unknown: an unseeded bucket is Infinity and a failed
	// check leaves hasCheckedTokens false, so neither empties the batch. The
	// server's 429 stays the source of truth either way.
	const allowanceExhausted = $derived(
		hasCheckedTokens && Number.isFinite(availableTokens) && availableTokens <= 0
	);
	// Set once any usage check has finished, success or not: the cached badge
	// below must not outlive a failed check and sit there as a stale number.
	let tokenCheckSettled: boolean = $state(false);

	// Decimal and rounded DOWN to a tenth, so a file just under its ceiling never
	// reads as over it (49,960 bytes is "49.9 KB", not "50 KB").
	function formatKb(n: number): string {
		if (n >= 1_000_000) return `${Math.floor(n / 10_000) / 100} MB`;
		return `${Math.floor(n / 100) / 10} KB`;
	}

	// The ceiling as the visitor typed it: "50 KB", "1.5 MB".
	function formatLimit(n: number): string {
		return n >= 1_000_000 ? `${n / 1_000_000} MB` : `${n / 1000} KB`;
	}

	// Pixel size of a finished output. Decoded rather than worked out from the
	// input and X-Mochify-Target-Scale: HEIC rotation and core's rounding both
	// make the arithmetic drift by a pixel or a quarter turn.
	async function outputDimensions(
		blob: Blob
	): Promise<{ width: number; height: number } | undefined> {
		try {
			const bitmap = await createImageBitmap(blob);
			const size = { width: bitmap.width, height: bitmap.height };
			bitmap.close();
			return size;
		} catch {
			return undefined;
		}
	}

	function targetLine(r: TargetResult): string {
		const pixels = r.width ? `, ${r.width} x ${r.height} pixels` : '';
		if (r.bytes > r.ceiling)
			return `“${r.name}” could not be brought under ${formatLimit(r.ceiling)}. This is the smallest version that could be made: ${formatKb(r.bytes)}${pixels}.`;
		const scaled = r.scale
			? `Scaled down to ${Math.round(r.scale * 100)}% of its width and height to fit.`
			: 'Full width and height kept.';
		return `“${r.name}”: ${formatKb(r.bytes)}, within the ${formatLimit(r.ceiling)} limit${pixels}. ${scaled}`;
	}

	function handleFileSelect() {
		if (!fileInputElement?.files?.length) return;
		const selected = Array.from(fileInputElement.files);
		fileInputElement.value = '';
		filesAddedAt = performance.now();
		processFiles(selected);
	}

	function handleDragOver(event: DragEvent) {
		event.preventDefault();
		event.stopPropagation();
		isDragging = true;
		// Earliest possible signal that files are coming. Staging alone would
		// be late enough in the ordinary case, but a batch that trips the cap
		// on arrival renders its banner in the same tick as the drop.
		loadLocalPrices();
	}

	function handleDragLeave(event: DragEvent) {
		event.preventDefault();
		if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) {
			isDragging = false;
		}
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		event.stopPropagation();
		isDragging = false;
		if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
			filesAddedAt = performance.now();
			processFiles(Array.from(event.dataTransfer.files));
		}
	}

	// `token` lets a caller that already holds the session token skip a second
	// /api/auth/get-session round trip; omitted, it is fetched here.
	async function checkTokenLimit(token?: string | null): Promise<void> {
		try {
			const jwt = token === undefined ? await getSessionToken() : token;
			const response = await fetch(`${WORKER_URL}/v1/usage`, {
				headers: jwt ? { Authorization: `Bearer ${jwt}` } : {}
			});
			if (!response.ok) {
				throw new Error('Failed to check token limit');
			}
			const data = (await response.json()) as UsageResponse;
			availableTokens = resolveRemaining(data, !jwt);
			hasCheckedTokens = true;
		} catch (error) {
			console.error('Token check failed:', error);
			hasCheckedTokens = false;
		} finally {
			tokenCheckSettled = true;
		}
	}

	// Keep in sync with core's ImageValidator allowlist (utils/ImageValidator.h).
	// Anything accepted here that core rejects becomes a 415 the user can't
	// understand; anything core accepts that's missing here is silently
	// unreachable — which is how GIF sat unsupported despite decoding fine.
	const ACCEPTED_MIME_TYPES = new Set([
		'image/jpeg',
		'image/heic',
		'image/heif',
		'image/avif',
		'image/png',
		'image/jxl',
		'image/webp',
		'image/gif',
		'image/svg+xml'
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
		'svg'
	]);

	const OUTPUT_FORMAT_MAP: Record<string, string> = {
		'image/jpeg': 'jpg',
		'image/png': 'png',
		'image/webp': 'webp',
		'image/avif': 'avif',
		'image/jxl': 'jxl'
	};

	function detectOutputFormat(file: File): string {
		if (OUTPUT_FORMAT_MAP[file.type]) return OUTPUT_FORMAT_MAP[file.type];
		const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
		return OUTPUT_FORMAT_MAP[`image/${ext}`] ?? (ext === 'jpg' || ext === 'jpeg' ? 'jpg' : 'jpg');
	}

	// Thumbnails are generated async (one decode via the shared imagePreview
	// cache) but fileProgress/oversizedFiles are populated synchronously, so
	// each card starts with no thumbnailUrl and these fill it in once ready.
	// Both no-op for files already carrying a URL, so re-running processFiles()
	// on an unchanged file (e.g. re-ingesting an already-staged batch) doesn't
	// kick off a redundant decode.
	// Files whose thumbnail is being made right now, so their placeholder can
	// pulse; a placeholder that is not in here has no thumbnail coming (HEIC
	// outside Safari). Entries leave as soon as the preview settles, so this
	// never keeps a File alive. getImagePreview never rejects.
	const previewInFlight = new SvelteSet<File>();

	// A file name cut to fit a 64px tile. The end is kept, not the start: that is
	// where the number is, and it is what differs across one shoot.
	function tileName(name: string): string {
		const stem = name.replace(/\.[^.]+$/, '');
		return stem.length > 8 ? `…${stem.slice(-7)}` : stem;
	}
	function trackedPreview(file: File) {
		previewInFlight.add(file);
		return getImagePreview(file).finally(() => previewInFlight.delete(file));
	}

	function attachFileProgressThumbnail(file: File) {
		trackedPreview(file).then((preview) => {
			if (!preview.thumbUrl) return;
			const fp = fileProgress.find((x) => x.file === file);
			if (fp && !fp.thumbnailUrl) fp.thumbnailUrl = preview.thumbUrl;
		});
	}

	function attachBlockedThumbnail(file: File) {
		trackedPreview(file).then((preview) => {
			if (!preview.thumbUrl) return;
			const blocked = oversizedFiles.find((x) => x.file === file);
			if (blocked && !blocked.thumbnailUrl) blocked.thumbnailUrl = preview.thumbUrl;
		});
	}

	// Only the visible head of the queue is decoded; the rest sit behind the
	// "+N" tile and get theirs when they move up.
	function attachQueuedThumbnails() {
		queuedFiles.slice(0, QUEUE_VISIBLE).forEach(({ file, thumbnailUrl }) => {
			if (thumbnailUrl) return;
			trackedPreview(file).then((preview) => {
				if (!preview.thumbUrl) return;
				const held = queuedFiles.find((q) => q.file === file);
				if (held && !held.thumbnailUrl) held.thumbnailUrl = preview.thumbUrl;
			});
		});
	}

	// Front for files sent back out of the tray (they were next in line), back
	// for a new drop's overflow. Only a new drop can go past QUEUE_HOLD_LIMIT: a
	// file already held is never let go to make room for one coming back.
	let notHeld = $state(0);
	function holdInQueue(items: QueuedFile[], end: 'front' | 'back') {
		if (end === 'front') {
			queuedFiles = [...items, ...queuedFiles];
		} else {
			const room = Math.max(0, QUEUE_HOLD_LIMIT - queuedFiles.length);
			notHeld = Math.max(0, items.length - room);
			queuedFiles = [...queuedFiles, ...items.slice(0, room)];
		}
		attachQueuedThumbnails();
	}

	function removeQueued(file: File) {
		releaseImagePreview(file);
		queuedFiles = queuedFiles.filter((q) => q.file !== file);
		// The allowance notice counts the waiting files too: recount it, and drop
		// it once nothing is waiting, or it outlives the files it was about.
		if (allowanceTrim) {
			allowanceTrim =
				queuedFiles.length > 0
					? { ...allowanceTrim, offered: selectedFiles.length + queuedFiles.length }
					: null;
		}
		attachQueuedThumbnails();
	}

	// A 429 mid-run: whatever did not convert goes back to the front of the
	// queue, where it was dropped before the queue existed. Completed entries'
	// previews are the caller's to release.
	function returnUnfinishedToQueue() {
		holdInQueue(
			fileProgress
				.filter((fp) => fp.status !== 'complete')
				.map((fp) => ({ file: fp.file, thumbnailUrl: fp.thumbnailUrl })),
			'front'
		);
		selectedFiles = [];
		fileProgress = [];
	}

	// Moves the head of the queue into the tray whenever the tray has room: after
	// a run, after a removal. Staged, not started: the visitor still presses
	// Convert, so the cap stays one press per batch rather than vanishing.
	//
	// The allowance rule is the same one processFiles applies to a fresh drop:
	// some uploads left but fewer than staged trims back to what they cover; at
	// zero nothing moves, and the allowance box offers the routes over the queue.
	function refillFromQueue(): number {
		if (allowanceExhausted) return 0;
		const room = batchLimit - selectedFiles.length;
		if (room <= 0 || queuedFiles.length === 0) return 0;
		const pulled = queuedFiles.slice(0, room);
		queuedFiles = queuedFiles.slice(room);
		selectedFiles = [...selectedFiles, ...pulled.map((q) => q.file)];
		fileProgress = [
			...fileProgress,
			...pulled.map((q) => ({
				file: q.file,
				progress: 0,
				phase: 'uploading' as const,
				status: 'pending' as const,
				thumbnailUrl: q.thumbnailUrl
			}))
		];
		pulled.forEach((q) => {
			if (!q.thumbnailUrl) attachFileProgressThumbnail(q.file);
		});
		totalOriginalSize = selectedFiles.reduce((sum, file) => sum + file.size, 0);
		if (
			hasCheckedTokens &&
			Number.isFinite(availableTokens) &&
			selectedFiles.length > availableTokens
		) {
			trimToAvailable();
		}
		attachQueuedThumbnails();
		posthog.capture('batch_queue_refilled', {
			pulled: pulled.length,
			queued: queuedFiles.length,
			tier: userTier
		});
		return pulled.length;
	}

	async function processFiles(allFiles: File[]) {
		ingesting += 1;
		try {
			await ingestFiles(allFiles);
		} finally {
			ingesting -= 1;
		}
	}

	async function ingestFiles(allFiles: File[]) {
		// Limits must be in force before anything is sliced, so paid-user
		// ceilings (25 files, 75MB) apply to this drop rather than standard-tier
		// defaults. Once the mount-time lookup has settled, its tier is used and
		// the refresh runs alongside: waiting on it cost a fresh
		// /api/auth/get-session round trip before the tray showed anything, on
		// every drop. The plan is from a 5-minute cache either way, so the
		// mount-time tier is no staler than what this used to wait for. A drop
		// before mount settles still waits. userTier/batchLimit/maxFileSize are
		// derived, so they re-read the moment the refresh lands.
		const tierRefresh = getSessionToken().then(async (jwt) => {
			isAuthed = !!jwt;
			lastJwt = jwt;
			// A failed session check also reads as null, so a plan already known
			// to be paid is looked up again rather than dropped to free.
			if (!jwt && plan === 'free') {
				planQuota = FREE_PLAN_QUOTA;
				return jwt;
			}
			const snapshot = await getPlanSnapshot();
			plan = snapshot.plan;
			planQuota = snapshot.quota;
			return jwt;
		});
		if (!tierResolved) await tierRefresh;

		// A fresh ingest supersedes the previous one's notices.
		allowanceTrim = null;
		notHeld = 0;

		// Rejections raised by THIS ingest, committed in one place at the end.
		// They used to be written straight to errorMessage and read back later,
		// which meant a clean drop re-committed the previous drop's message: add a
		// .txt, then add a valid photo, and "1 file(s) not supported" stayed up
		// over a batch that was fine. One ingest now produces exactly one banner
		// state, and every exit path goes through commitIngestNotices.
		const rejections: { text: string; key?: UploadErrorKey }[] = [];

		function commitIngestNotices() {
			errorMessage = rejections.map((r) => r.text).join(' ');
			// First keyed rejection wins the help link: an ingest that rejects on
			// two different grounds is rare, and one link beats two competing ones.
			errorKey = rejections.find((r) => r.key)?.key;
			successMessage = '';
			resultPose = null;
			lastDownload = null;
		}

		const { kept, skipped: metadataSkipped } = await withoutMacMetadata(allFiles);
		allFiles = kept;
		if (allFiles.length === 0 && metadataSkipped > 0) {
			rejections.push({ text: MAC_METADATA_ONLY_MESSAGE, key: 'unsupported_format' });
			commitIngestNotices();
			return;
		}

		const invalidFiles = allFiles.filter((f) => {
			const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
			return !ACCEPTED_MIME_TYPES.has(f.type) && !ACCEPTED_EXTENSIONS.has(ext);
		});
		if (invalidFiles.length > 0) {
			rejections.push({
				text: `${invalidFiles.length} file(s) not supported. Accepted: JPG, JFIF, PNG, WebP, AVIF, HEIC, HEIF, HIF, JXL, GIF, SVG.`,
				key: 'unsupported_format'
			});
			allFiles = allFiles.filter((f) => {
				const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
				return ACCEPTED_MIME_TYPES.has(f.type) || ACCEPTED_EXTENSIONS.has(ext);
			});
			if (allFiles.length === 0) {
				commitIngestNotices();
				return;
			}
		}

		// Resolve true sizes before the guard: files picked from cloud providers
		// can misreport size===0, which would otherwise slip past this check and
		// the chunk routing below. resolveUploadSize measures real bytes when
		// needed (and caches them so the upload sends real content).
		const resolved = await Promise.all(
			allFiles.map(async (f) => ({ file: f, size: await resolveUploadSize(f, maxFileSize) }))
		);
		// Files we can't read at all (size===0 and the stream gave us nothing):
		// no upload path can succeed, so drop them up front with a clear reason
		// rather than letting them fail as a confusing server error.
		const unreadable = resolved.filter((r) => r.size.unreadable);
		const oversized = resolved.filter((r) => !r.size.unreadable && r.size.exceededLimit);

		if (unreadable.length > 0 || oversized.length > 0) {
			// Oversize is a plan limit, not a rejection: the file stays visible as
			// its own card carrying the ceiling it broke and the upgrade that
			// clears it. It never joins selectedFiles, so it cannot be uploaded.
			if (oversized.length > 0) {
				const alreadyBlocked = new Set(oversizedFiles.map((b) => `${b.file.name}-${b.file.size}`));
				const newlyBlocked = oversized
					.filter((r) => !alreadyBlocked.has(`${r.file.name}-${r.file.size}`))
					.map((r) => ({
						file: r.file,
						size: r.size.size,
						overMax: r.size.size > FILE_SIZE_LIMIT_PAID,
						thumbnailUrl: undefined as string | undefined
					}));
				// All of them are held, since a pass or plan converts them. The rows
				// group them, so only the first few need a thumbnail.
				oversizedFiles = [...oversizedFiles, ...newlyBlocked];
				newlyBlocked.slice(0, QUEUE_VISIBLE).forEach((b) => attachBlockedThumbnail(b.file));
				posthog.capture('file_size_blocked', {
					error_key: 'file_too_large',
					files: oversized.length,
					limit_mb: maxFileSizeMb,
					tier: userTier
				});
			}
			if (unreadable.length > 0) {
				rejections.push({
					text: `${unreadable.length} file${unreadable.length !== 1 ? 's' : ''} couldn't be read and ${unreadable.length === 1 ? 'was' : 'were'} skipped. If it's stored in iCloud or a cloud drive, open the original to download it first, then try again.`,
					key: 'incomplete_image'
				});
			}
			allFiles = resolved
				.filter((r) => !r.size.unreadable && !r.size.exceededLimit)
				.map((r) => r.file);
			if (allFiles.length === 0) {
				commitIngestNotices();
				return;
			}
		}

		// Bytes that stop before the container says they should. OBSERVE ONLY: the
		// files still upload. See the same block in PromptFormApp for why blocking
		// on this signal was wrong, and $lib/truncationCheck for what it measures.
		for (const f of allFiles) {
			const trunc = await checkTruncation(f);
			if (!trunc.truncated) continue;
			posthog.capture('upload_truncated_preflight', {
				container: trunc.container ?? 'unknown',
				reason: trunc.reason ?? 'unknown',
				short_by: trunc.shortBy ?? -1,
				size: f.size,
				surface: 'manual'
			});
		}

		// Queued files count as already added: re-dropping one must not stage a
		// second copy of it ahead of the queue.
		const existingFileKeys = new Set(
			[...selectedFiles, ...queuedFiles.map((q) => q.file)].map((f) => `${f.name}-${f.size}`)
		);
		const newFiles = allFiles.filter((f) => !existingFileKeys.has(`${f.name}-${f.size}`));

		// Everything that could be staged if there were no cap, then what the cap
		// allows now. The rest is held in the queue, not dropped.
		const eligibleFiles = [...selectedFiles, ...newFiles];
		const combinedFiles = eligibleFiles.slice(0, batchLimit);
		const addedCount = combinedFiles.length - selectedFiles.length;
		const overflow = eligibleFiles.slice(batchLimit);

		if (!hasOutputOverride && selectedFiles.length === 0 && newFiles.length > 0) {
			imageType = detectOutputFormat(newFiles[0]);
		}

		selectedFiles = combinedFiles;
		fileProgress = combinedFiles.map((file) => {
			const existing = fileProgress.find((fp) => fp.file === file);
			if (existing) return existing;
			return {
				file,
				progress: 0,
				phase: 'uploading' as const,
				status: 'pending' as const,
				thumbnailUrl: undefined
			};
		});
		combinedFiles.forEach(attachFileProgressThumbnail);
		totalOriginalSize = combinedFiles.reduce((sum, file) => sum + file.size, 0);

		// A cap overflow is not a rejection — the files are legal, there are just
		// too many for one batch on this tier — so they wait in the queue under
		// the batch box rather than the red error slot. Rejections raised earlier
		// in this ingest still go to the error banner, because they name files
		// that are not in the tray at all: the one outcome a user cannot diagnose
		// from what's on screen in front of them.
		if (addedCount === 0 && newFiles.length === 0) {
			// No key: nothing failed, so there is nothing for the guide to explain.
			rejections.push({ text: 'All selected files are already in the list.' });
		} else if (overflow.length > 0) {
			// Replay only cap-hit sessions, so the queue can be watched without
			// recording every visitor. Stopped again when
			// this uploader unmounts (the $effect below), so other pages and
			// their file lists are never recorded.
			if (!replayStarted) {
				replayStarted = true;
				posthog.startSessionRecording();
			}
			holdInQueue(
				overflow.map((file) => ({ file })),
				'back'
			);
			// Name kept for continuity with the pre-queue baseline; `dropped` now
			// counts files queued rather than discarded.
			posthog.capture('batch_cap_trimmed', {
				error_key: 'batch_trimmed',
				cap: batchLimit,
				dropped: overflow.length,
				queued: queuedFiles.length,
				tier: userTier
			});
		}
		commitIngestNotices();

		// Deliberately after truncation: sufficiency is judged against what is
		// actually staged (capped at batchLimit), never the raw dropped count, so
		// a 5-file drop on a 3-file plan asks for 3 operations and not 5. The
		// token fetched at the top of this ingest is reused, not fetched again.
		await checkTokenLimit(await tierRefresh);

		// Fewer uploads left than staged: stage what the allowance covers, the
		// way the batch cap does, and let the allowance box say so. At zero that
		// is nothing, so every file waits in the queue: three tiles that looked
		// ready to convert beside "Nothing has been uploaded" said two things.
		//
		// Never during a run: processFile writes results by tray index, so a trim
		// that lands mid-run (a drop while converting, or this ingest's token
		// check resolving after Convert was pressed) left an in-flight file
		// writing to a removed slot ("Cannot set properties of undefined"). The
		// server enforces the allowance anyway; a 429 re-queues the rest.
		if (
			!isLoading &&
			hasCheckedTokens &&
			Number.isFinite(availableTokens) &&
			selectedFiles.length > availableTokens
		) {
			const offered = selectedFiles.length + queuedFiles.length;
			trimToAvailable();
			allowanceTrim = { staged: selectedFiles.length, offered };
		}
	}

	// Decimal MB to one place, so a size reads the same as in Finder (26.6MB,
	// not the 25.32 MiB formatFileSize gives). The limits are enforced in MiB,
	// to match core (utils/PlanLimits.h), which is ~5% more than the MB the copy
	// states: the copy can under-promise but never over-promise.
	function sizeMb(bytes: number): string {
		return `${(bytes / 1_000_000).toFixed(1)}MB`;
	}

	$effect(() => {
		if (hasOutputOverride) {
			imageType = output;
		}
	});

	const stagedCount = $derived(selectedFiles.length);
	// Fetch the mascot once there is something to convert, so it is in hand by
	// the time the button shows it. A visit that never stages a file (and every
	// Lighthouse run) never loads it.
	$effect(() => {
		if (stagedCount > 0) void loadMochi();
	});

	// The badge as this signed-in user last saw it, shown from first paint after
	// hydration until the live count lands, so it no longer pops in a couple of
	// round trips late on prerendered pages ($lib/authHint). Read after mount,
	// not during hydration, so the server HTML and the first client render
	// agree. Gone the moment the live answer settles either way: the count
	// arrives, the visitor turns out to be a guest, or the check fails.
	let cachedBadge = $state<UsageBadge | null>(null);
	$effect(() => {
		cachedBadge = readUsageBadge();
	});
	const liveBadgeVisible = $derived(
		hasCheckedTokens && tierResolved && (isAuthed || stagedCount + queuedFiles.length > 0)
	);
	const showCachedBadge = $derived(
		!!cachedBadge && !liveBadgeVisible && !(tierResolved && (!isAuthed || tokenCheckSettled))
	);
	$effect(() => {
		if (!tierResolved) return;
		if (!isAuthed) writeUsageBadge(null);
		else if (hasCheckedTokens)
			writeUsageBadge({ label: usageLabel, ok: monthlyUploadsRemaining > 0 });
	});

	// Uploads left in the current calendar month. Falls back to the tier's full
	// quota on first visit, before the bucket is seeded (availableTokens = Infinity).
	const monthlyUploadsRemaining = $derived(
		Number.isFinite(availableTokens) ? availableTokens : monthlyQuota
	);

	// Usage copy is tier-specific because the number means something different in
	// each case: a guest's 3 is an anonymous allowance tied to their IP, a free
	// account's 25 is a quota they own, and a paid quota is large enough that the
	// fraction matters more than the remainder.
	const usageLabel = $derived(
		userTier === 'guest'
			? `${monthlyUploadsRemaining} guest upload${monthlyUploadsRemaining !== 1 ? 's' : ''} remaining this month`
			: userTier === 'free'
				? `${monthlyUploadsRemaining} / ${monthlyQuota} free monthly uploads left`
				: limitTier === 'day'
					? `${monthlyUploadsRemaining} / ${monthlyQuota} Day Pass uploads left`
					: `${monthlyUploadsRemaining} / ${monthlyQuota} monthly uploads left`
	);

	// The two limits are routinely confused with each other — users read "3" on
	// the badge and assume it is the batch cap, or trim to 3 and expect the
	// monthly count to stop falling. Say which is which, in the same breath.
	//
	// The reset clause used to say "on the 1st" for every tier, which is wrong
	// across the board: guest and free buckets are a rolling 30-day window
	// seeded on first use after the last one expired (TokenBucket.ts), not
	// calendar-anchored, and paid buckets reset on the Polar subscription's
	// billing date (see api/webhooks/polar), not the 1st either.
	const resetClause = $derived(
		userTier === 'guest'
			? 'Guest uploads are counted against your IP address and reset 30 days after you start using them'
			: userTier === 'free'
				? 'Your monthly allowance resets 30 days after you start using it'
				: 'Your monthly allowance resets on your billing date'
	);
	const usageHint = $derived(
		`${resetClause}. Separately, you can stage up to ${batchLimit} files (${maxFileSizeMb}MB each) in one go. That is a per-batch cap, not a monthly one, so you can run batch after batch until the monthly total runs out.`
	);

	// Applies to signed-in users too. This used to be guest-only, which meant an
	// account holder out of operations got no warning at all: they filled a
	// batch, waited out the upload, and took a 429 from the server. Telling them
	// before the upload is strictly better, and it is the same check either way.
	//
	// Safe against false positives by construction: an unseeded bucket resolves
	// to Infinity (see checkTokenLimit) so Number.isFinite screens it out, and a
	// failed check leaves hasCheckedTokens false, which fails open.
	//
	// At zero the batch is empty and everything waits in the queue (see
	// allowanceExhausted), so the wall also holds for an empty batch with files
	// queued behind it.
	const insufficientTokens = $derived(
		hasCheckedTokens &&
			Number.isFinite(availableTokens) &&
			(stagedCount > 0
				? stagedCount > availableTokens
				: queuedFiles.length > 0 && availableTokens <= 0)
	);

	// How many staged files the remaining tokens can actually cover. Only
	// meaningful while insufficientTokens holds, which already guarantees a
	// finite count strictly below stagedCount.
	const trimTarget = $derived(Number.isFinite(availableTokens) ? Math.max(0, availableTokens) : 0);

	// Secondary action on the token wall: convert what the allowance covers
	// instead of paying. The overflow goes back to the front of the queue, with
	// its thumbnails, rather than being discarded.
	function trimToAvailable() {
		if (!Number.isFinite(availableTokens)) return;
		if (selectedFiles.length <= trimTarget) return;
		holdInQueue(
			fileProgress
				.slice(trimTarget)
				.map((fp) => ({ file: fp.file, thumbnailUrl: fp.thumbnailUrl })),
			'front'
		);
		selectedFiles = selectedFiles.slice(0, trimTarget);
		fileProgress = fileProgress.slice(0, trimTarget);
		totalOriginalSize = selectedFiles.reduce((sum, file) => sum + file.size, 0);
		posthog.capture('token_wall_trimmed', { kept: trimTarget, tier: userTier, auto: true });
	}

	// Drop one blocked card. Kept separate from removeFile because the two lists
	// are separate: nothing here indexes into fileProgress.
	function removeOversized(files: File[]) {
		const drop = new Set(files);
		files.forEach((f) => releaseImagePreview(f));
		oversizedFiles = oversizedFiles.filter((b) => !drop.has(b.file));
	}

	// Blocked files the plan now takes (a Day Pass or upgrade just landed) go
	// through processFiles like a fresh drop, so they stage, overflow into the
	// queue and count against the allowance. Their cached thumbnails carry over.
	async function releaseOversized(): Promise<number> {
		const fits = oversizedFiles.filter((b) => b.size <= maxFileSize);
		if (fits.length === 0) return 0;
		const moving = new Set(fits.map((b) => b.file));
		oversizedFiles = oversizedFiles.filter((b) => !moving.has(b.file));
		await processFiles([...moving]);
		return fits.length;
	}

	// Upload-ahead: the next few files in the tray go up while the visitor is
	// still choosing settings ($lib/uploadAhead). Not while a drop is being taken
	// in: its last step is the allowance check, and a file the allowance does not
	// cover must not be sent, because the box then says nothing was uploaded.
	const ahead = new UploadAhead(API_URL);
	$effect(() => {
		ahead.sync(
			selectedFiles,
			lastJwt,
			tierResolved && ingesting === 0 && hasCheckedTokens && !insufficientTokens
		);
	});
	$effect(() => {
		const leave = () => ahead.cancelAll();
		window.addEventListener('pagehide', leave);
		return () => {
			window.removeEventListener('pagehide', leave);
			leave();
		};
	});

	const hasOversized = $derived(oversizedFiles.length > 0);
	// Whether the Convert/CTA block renders under the banner slot. With it, the
	// banner keeps a small gap above the button; without it (after a run, when
	// the tray is empty) the banner is the card's last thing and takes the
	// card's own inset, or it sat 12px off the bottom edge with 24px sides.
	const showSubmitBlock = $derived(stagedCount > 0 || hasOversized || insufficientTokens);
	// Over this tier's limit but within 75MB: a Day Pass or a paid plan takes
	// these. Only a guest or free account can have any.
	const inBandFiles = $derived(oversizedFiles.filter((b) => !b.overMax));

	// Signup opens beside this tab, not over it, when this tab holds files and
	// will re-check the tier on return (see recheckTier). Otherwise it navigates
	// in place.
	const registerInNewTab = $derived(stagedCount + queuedFiles.length > 0 || inBandFiles.length > 0);

	// The same for the plan links, which used to navigate in place and drop
	// everything staged and queued.
	const pricingTarget = $derived(registerInNewTab ? '_blank' : undefined);

	// Over 75MB: nothing takes these, so their rows carry no route and the
	// unlock button does not count them.
	const OVER_MAX_ROWS = 3;
	const overMaxFiles = $derived(oversizedFiles.filter((b) => b.overMax));
	const sizeRouteOffered = $derived(
		dayPassOffered && inBandFiles.length > 0 && (limitTier === 'guest' || limitTier === 'free')
	);

	// Backstop for the paths that never fire a dragover: the file picker, and
	// files handed over by a parent surface.
	$effect(() => {
		if (stagedCount > 0 || queuedFiles.length > 0 || hasOversized) loadLocalPrices();
	});

	// Everything the user handed us was oversized — there is nothing to convert,
	// so the CTA becomes the upgrade that would make the batch convertible.
	const blockedByFileSize = $derived(hasOversized && stagedCount === 0);

	// The allowance box's primary route. Guests and free accounts get the Day
	// Pass (it is the only thing that converts today), as does a pass holder
	// who has used theirs up. Subscribers never do: their route is the next tier.
	//
	// A pass holder only once the pass is used up: a second pass reseeds the
	// bucket at 100 rather than adding to it, so buying one with uploads still
	// left would throw those away.
	const allowanceDayPass = $derived(
		dayPassOffered &&
			(limitTier === 'guest' ||
				limitTier === 'free' ||
				(limitTier === 'day' && Number.isFinite(availableTokens) && availableTokens <= 0))
	);
	const nextTier = $derived(
		limitTier === 'seller'
			? { name: 'Pro', ops: PRO_OPS }
			: limitTier === 'pro'
				? { name: 'Growth', ops: GROWTH_OPS }
				: null
	);
	// What this tier's monthly allowance is called in the allowance box.
	const allowanceTotal = $derived(
		limitTier === 'guest'
			? GUEST_QUOTA
			: limitTier === 'day'
				? Math.max(monthlyQuota, DAY_PASS_OPS)
				: monthlyQuota
	);

	// The CTA states the outcome and the format, and recounts as thumbnails are
	// removed. 'jpeg' is normalised to JPG so the button matches the extension
	// the user actually receives.
	const outputLabel = $derived((imageType === 'jpeg' ? 'jpg' : imageType).toUpperCase());
	const convertLabel = $derived(
		upscale
			? `Enlarge ${stagedCount} image${stagedCount !== 1 ? 's' : ''}`
			: `Convert ${stagedCount} image${stagedCount !== 1 ? 's' : ''} to ${outputLabel}`
	);

	// ---- Queue copy (test arm) ---------------------------------------------
	// content-ops handoff 2026-10-23-batch-queue-messages. Files converted on
	// this page this visit, across runs, so the post-batch lines can say
	// "{done} done, {N} to go"; {N} is everything still here, batch and queue.
	let doneThisVisit = $state(0);
	const filesLeft = $derived(stagedCount + queuedFiles.length);
	// What the wall button offers to convert: the batch, or with nothing left
	// to spend (an empty batch), everything waiting.
	const wallCount = $derived(stagedCount > 0 ? stagedCount : filesLeft);
	// The batch-cap box offers a guest or free account the route that fits the
	// number of files dropped (content-ops handoff 2026-10-26-batch-cap-box-
	// routes-by-drop-size): the pass while it covers the drop, in one batch or
	// in batches of 25, then the smallest plan whose month holds it. One "25
	// per batch" line for every drop read as "not enough" at 60 files, and
	// offered a pass covering a quarter of a 400-file drop.
	//
	// Past a Day Pass's 100 the route is Day Pass+ (300 for $5) where the page
	// offers passes: drops over 100 are common on hif-to-jpg, and a buyer who
	// wants today's files done is not looking for a subscription. Past 300 it
	// is Day Pass Max (1,000): drops of 300+ converted best of any band
	// (3.7%, Oct-Dec 2026) while the biggest pass could not finish them, and a
	// monthly plan sold for one camera card is a cancellation waiting to happen.
	type CapRoute =
		| 'pass_one_batch'
		| 'pass_batches'
		| 'pass_plus'
		| 'pass_max'
		| 'seller'
		| 'pro'
		| 'growth';
	// Past 1,000 the biggest pass still leads, for the 1,000 it covers: until the
	// queue held that many files these drops were cut to 503 and saw it anyway,
	// and a one-off shoot is no reason to open with an $80 monthly plan.
	const capRoute = (n: number): CapRoute =>
		n <= BATCH_LIMIT_PAID
			? 'pass_one_batch'
			: n <= DAY_PASS_OPS
				? 'pass_batches'
				: n <= DAY_PASS_PLUS_OPS && dayPassOffered
					? 'pass_plus'
					: dayPassOffered
						? 'pass_max'
						: n <= SELLER_OPS
							? 'seller'
							: n <= PRO_OPS
								? 'pro'
								: 'growth';
	// The box's clicks carry the drop size and what was offered, so the click
	// rate per band reads straight off the click.
	const capClick = (n: number, planOffered: string) => ({
		trigger: 'batch_cap_banner',
		source: 'batch_cap_box',
		files_dropped: n,
		plan_offered: planOffered
	});
	// Change 4: shown once in this tab after a signup or a pass unlocks the queue.
	let unlockNote = $state('');

	// ---- Banner state -----------------------------------------------------
	// Everything below derives from staged files and the token count. Nothing
	// here is assigned imperatively, so no banner can outlive the state that
	// produced it: remove a file and the whole chain re-evaluates.

	type Banner =
		| { kind: 'error'; text: string }
		| { kind: 'allowance'; k: number; n: number }
		| { kind: 'batch-cap' }
		| { kind: 'limits-ok' }
		| null;

	// One banner at a time, picked by severity. Oversize no longer competes for
	// this slot — it renders per-file, on the card that broke the limit, which is
	// the only place that can name the offending file without listing names.
	//
	// Order: a rejection (nothing we can do with those bytes) outranks the
	// monthly wall (you cannot convert what is staged), which outranks the batch
	// trim (you can convert what is staged, just not all of it at once), which
	// outranks the all-clear.
	const activeBanner: Banner = $derived(
		errorMessage
			? { kind: 'error', text: errorMessage }
			: allowanceTrim
				? { kind: 'allowance', k: allowanceTrim.staged, n: allowanceTrim.offered }
				: insufficientTokens
					? { kind: 'allowance', k: trimTarget, n: stagedCount + queuedFiles.length }
					: queuedFiles.length > 0
						? { kind: 'batch-cap' }
						: hasCheckedTokens && stagedCount > 0 && monthlyUploadsRemaining > 0
							? { kind: 'limits-ok' }
							: null
	);

	// ---- Paywall shown -------------------------------------------------------
	// The monthly-allowance banner is the paywall. Its first showing sends
	// paywall_shown, the first step of the checkout funnel, and loads the
	// sheepish mochi that sits in its icon slot.
	let paywallSeen = false;
	$effect(() => {
		if (activeBanner?.kind !== 'allowance') {
			paywallSeen = false;
			return;
		}
		if (paywallSeen) return;
		paywallSeen = true;
		void loadMochi();
		posthog.capture('paywall_shown', { surface: 'manual', tier: limitTier });
	});

	// Change 2: a guest who has converted something, used the month, and still
	// has files here. The moment with the most intent, so the pass is primary.
	const guestWallWithQueue = $derived(
		limitTier === 'guest' &&
			activeBanner?.kind === 'allowance' &&
			activeBanner.k === 0 &&
			doneThisVisit > 0 &&
			filesLeft > 0
	);

	// Nothing left to spend, files waiting, and a pass is the way on: the banner
	// becomes one card holding the only Day Pass button, and the main button
	// steps aside. The two used to sell the same pass in two colors.
	const wallCard = $derived(
		activeBanner?.kind === 'allowance' &&
			activeBanner.k === 0 &&
			filesLeft > 0 &&
			(allowanceDayPass || guestWallWithQueue)
	);

	// The last few free uploads: some of the drop is staged, the rest waits.
	// Converting is still free, so Convert keeps the only filled button, the
	// banner above it just says so, and the ways to do the whole drop sit below.
	const lastUploads = $derived(
		activeBanner?.kind === 'allowance' &&
			activeBanner.k > 0 &&
			// Mid-drop the tray is briefly over the allowance, before the trim.
			(!insufficientTokens || ingesting > 0) &&
			dayPassOffered &&
			(limitTier === 'guest' || limitTier === 'free')
			? { k: activeBanner.k, n: activeBanner.n }
			: null
	);

	// The pass for files over the size limit: it has to cover those and
	// everything else waiting beside them.
	const sizePass = $derived(passOffer(filesLeft + inBandFiles.length));

	// The main button sells a pass in these two states; load the checkout while
	// it does, so the click only has to show it (see `prewarmDayPass`). Mirrors
	// the pass handleButtonClick opens. Not beside the wall card, whose own
	// button is the only one showing.
	const buttonSellsDayPass = $derived(
		!wallCard &&
			((blockedByFileSize && sizeRouteOffered) || (insufficientTokens && allowanceDayPass))
	);
	const buttonSellsTier = $derived<PassTier>(blockedByFileSize ? sizePass.tier : 'day');
	$effect(() => {
		if (buttonSellsDayPass && ingesting === 0)
			prewarmDayPass({ next: dayPassReturnTo, tier: buttonSellsTier });
	});
	function warmIfSelling() {
		if (buttonSellsDayPass) prewarmDayPass({ next: dayPassReturnTo, tier: buttonSellsTier });
	}

	function handleButtonClick() {
		if (isLoading) return;

		if (blockedByFileSize) {
			// Files over 75MB have no route, so a tray of only those has no action.
			if (inBandFiles.length === 0) return;
			if (sizeRouteOffered) {
				posthog.capture('day_pass_cta_clicked', {
					trigger: 'button_click_file_size',
					source: 'size_row',
					pass: sizePass.tier
				});
				// Opens the checkout as an overlay on this page. The hidden form below
				// is only the fallback now — see `startDayPassCheckout`.
				void startDayPassCheckout({
					next: dayPassReturnTo,
					trigger: 'button_click_file_size',
					tier: sizePass.tier,
					// The hidden form posts the Day Pass, so it is no fallback for a bigger pass.
					fallbackForm: sizePass.tier === 'day' ? dayPassDirectForm : null,
					onPaid: handleDayPassPaid
				});
			} else {
				// A free account does not lift the size limit, so a guest is not
				// sent to sign up for it: the modal's paid route is the fix.
				showUpgradeCta = true;
				posthog.capture('upgrade_cta_shown', { trigger: 'button_click_file_size' });
			}
			return;
		}

		// Shake only if they literally haven't added files (an empty batch with
		// files queued behind a used-up allowance is the wall, handled below)
		if (selectedFiles.length === 0 && !insufficientTokens) {
			shaking = true;
			setTimeout(() => (shaking = false), 400);
			return;
		}

		// Intercept the click when they lack the operations for this batch.
		// Signing up is not a fix for someone already signed in, so send them to
		// the upgrade path instead.
		//
		// Guests go straight to registration rather than through the signup
		// modal: the banner directly above this button already states both
		// offers in full, so the dialog would restate the choice the user just
		// made and charge them a second click for it. The modal still serves
		// its other callers (a 429, and the race guard in compressImage for a
		// click that beats the token check).
		if (insufficientTokens) {
			// Mirrors the allowance box's primary route (see allowanceButtonLabel).
			if (allowanceDayPass) {
				posthog.capture('day_pass_cta_clicked', {
					trigger: 'button_click_no_tokens',
					source: 'allowance_box',
					pass: 'day'
				});
				void startDayPassCheckout({
					next: dayPassReturnTo,
					trigger: 'button_click_no_tokens',
					fallbackForm: dayPassDirectForm,
					onPaid: handleDayPassPaid
				});
			} else if (!isAuthed) {
				posthog.capture('signup_cta_clicked', {
					trigger: 'button_click_no_tokens',
					source: 'allowance_box'
				});
				if (registerInNewTab) window.open(registerHref, '_blank');
				else void goto(registerHref);
			} else {
				posthog.capture('upgrade_cta_clicked', {
					trigger: 'button_click_no_tokens',
					source: 'allowance_box'
				});
				if (registerInNewTab) window.open('/pricing', '_blank');
				else void goto('/pricing');
			}
			return;
		}

		compressImage();
	}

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

	// `auto` is a paid run carrying on into the queue (see continueDrain).
	async function compressImage(auto = false) {
		if (!auto) transient429Retries = 0;
		// Hard re-entrancy guard. handleButtonClick already checks isLoading, but
		// the button was only aria-disabled (still clickable) and isLoading used to
		// latch late — after the awaits below — leaving a window where a second
		// activation started an overlapping run that rebuilt fileProgress mid-flight
		// and wiped the first run's completions (surfaced as "All files failed to
		// convert" on uploads that actually succeeded).
		if (isLoading) return;
		if (selectedFiles.length === 0) {
			errorMessage = 'Please select at least one image';
			return;
		}
		if (targetInvalid) {
			errorMessage = 'Enter a target size of 2 KB or more.';
			return;
		}

		// Latch before any await so no second activation can slip through the gap.
		// Cleared in the finally below and on the guest-quota early-return path.
		isLoading = true;
		// For manual_compress_completed: how long the run took, and how long the
		// files sat in the tray before Convert (only for files added since the
		// last run, and never for a run the queue started by itself).
		const runStartedAt = performance.now();
		const idleMs = !auto && filesAddedAt ? Math.round(runStartedAt - filesAddedAt) : undefined;
		filesAddedAt = 0;
		// Set again only by a run that finishes cleanly with more queued.
		continueDrain = false;

		const jwt = await getSessionToken();
		const uploadPlan = await getPlan();

		// Guest-quota race guard: the token check is async, and a fast click can
		// beat it — falling straight through handleButtonClick's insufficientTokens
		// gate (which needs hasCheckedTokens) and firing an upload the server only
		// rejects. Resolve the check here so an out-of-quota guest bails cleanly to
		// the signup CTA instead of sending a doomed upload (which surfaced as a
		// spurious "Network error").
		if (!jwt) {
			if (!hasCheckedTokens) await checkTokenLimit();
			if (Number.isFinite(availableTokens) && selectedFiles.length > availableTokens) {
				showSignupCta = true;
				posthog.capture('signup_cta_shown', { trigger: 'button_click_no_tokens' });
				isLoading = false;
				return;
			}
		}

		// One drain, however many runs the queue takes, is one finish to announce.
		if (!auto) {
			drainStart = { at: Date.now(), files: 0 };
			// A signup's note stands until they press Convert; a pass's until its run ends.
			if (!unlockNote.startsWith('Day Pass')) unlockNote = '';
		}
		drainStart.files += selectedFiles.length;

		posthog.capture('manual_compress_started', {
			files: selectedFiles.length,
			format: imageType,
			authed: !!jwt,
			// Separates "converted the trimmed 3" from an ordinary start in the
			// limit-box reads; the boxes' own CTAs carry the same source.
			...(auto
				? { source: 'queue_auto' }
				: activeBanner?.kind === 'batch-cap'
					? { source: 'batch_cap_box' }
					: activeBanner?.kind === 'allowance'
						? { source: 'allowance_box' }
						: hasOversized
							? { source: 'size_row' }
							: {})
		});

		errorMessage = '';
		errorKey = undefined;
		errorDecoder = undefined;
		successMessage = '';
		resultPose = null;
		lastDownload = null;
		if (!auto) targetResults = [];
		if (!auto) enlargeResults = [];
		allowanceTrim = null;
		processPhase = 'uploading';
		uploadPercent = 0;
		downloadPercent = 0;
		isRetrying = false;

		fileProgress = selectedFiles.map((file) => ({
			file,
			progress: 0,
			phase: 'uploading' as const,
			status: 'pending' as const,
			thumbnailUrl: fileProgress.find((fp) => fp.file === file)?.thumbnailUrl
		}));

		try {
			let totalCompressedSize = 0;
			const compressedBlobs: Blob[] = new Array(selectedFiles.length);
			const runTargets: TargetResult[] = [];
			let hitRateLimit = false;
			// The first 429's body: core's quota text, or something else (an edge
			// rule) that says the allowance was never the reason.
			let rateLimitText: string | undefined;
			// A 429 that arrived with ops still left on the balance.
			let transient429 = false;
			quotaExhausted = false;
			const totalBytes = selectedFiles.reduce((sum, f) => sum + effectiveSize(f), 0);
			let uploadedBytes = 0;

			// With two files in flight they are usually in different phases (one
			// uploading while the other processes), and writing processPhase from
			// both made the bar flick between them. Each file records its own phase
			// and the bar shows the earliest stage any in-flight file is in: the
			// batch's upload progress first, then a download, then processing.
			// Nothing in flight (between one file and the next) keeps the last value
			// rather than flashing the bar away.
			const filePhases: Record<number, 'uploading' | 'processing' | 'downloading'> = {};
			const showPhase = () => {
				for (const p of ['uploading', 'downloading', 'processing'] as const) {
					if (Object.values(filePhases).includes(p)) {
						processPhase = p;
						return;
					}
				}
			};
			const setPhase = (index: number, phase: 'uploading' | 'processing' | 'downloading') => {
				filePhases[index] = phase;
				showPhase();
			};

			const processFile = async (index: number) => {
				const file = selectedFiles[index];
				fileProgress[index].status = 'processing';

				try {
					const ALLOWED_FORMATS = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'jxl']);
					const safeType = ALLOWED_FORMATS.has(imageType) ? imageType : 'jpg';

					const sourceSize = upscale ? await getImagePreview(file) : undefined;
					const runTarget = resizeTarget;
					if (sourceSize) {
						const refusal = upscaleRefusal(sourceSize.width, sourceSize.height);
						if (refusal) {
							const error: any = new Error(refusal);
							error.errorKey = 'file_too_large';
							throw error;
						}
					}

					let blob: Blob;
					// X-Mochify-Target-Scale, from whichever route answered.
					let targetScale: number | undefined;
					// With WebSocket available every file takes the resumable path,
					// as on /flow: the bytes go over the socket (a drop costs one
					// 64 KB frame, not the file), and core holds the result until
					// it has downloaded. Same params as /v1/squish, solution-page
					// queryParams included. Where WebSocket is blocked, large files
					// fall back to 1 MB HTTP chunks inside uploadChunked and small
					// ones keep the single POST below.
					if (effectiveSize(file) > CHUNK_THRESHOLD_BYTES || wsAvailable()) {
						let lastLoaded = 0;
						const chunkedParams: ChunkedUploadParams = {
							type: safeType,
							stripExif: stripExif ? '1' : '0'
						};
						if (smartCompress) chunkedParams.smartCompress = '1';
						// Core 400s lossless with a byte ceiling, so the ceiling wins.
						if (lossless && LOSSLESS_FORMATS.includes(safeType) && !targetCeiling)
							chunkedParams.lossless = '1';
						if (resizeApplies) {
							chunkedParams.width = String(resizeTarget);
							chunkedParams.height = String(resizeTarget);
						}
						if (upscale) chunkedParams.upscale = '1';
						if (targetCeiling) chunkedParams.targetBytes = String(targetCeiling);
						if (queryParams)
							new URLSearchParams(queryParams).forEach((v, k) => (chunkedParams[k] = v));

						blob = await uploadChunked(uploadBodyOf(file), API_URL, chunkedParams, {
							jwt,
							client: TOOL_CLIENT,
							transport: 'ws',
							holdResult: true,
							ahead: (onProgress) =>
								ahead.claim(file, jwt, {
									onProgress,
									onRetryStateChange: (retrying) => (isRetrying = retrying)
								}),
							onTargetOutcome: (_, scale) => {
								targetScale = scale;
							},
							onUploadProgress: (loaded) => {
								const delta = loaded - lastLoaded;
								lastLoaded = loaded;
								uploadedBytes += delta;
								uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
							},
							onPhaseChange: (phase) => {
								setPhase(index, phase);
								if (phase === 'downloading') downloadPercent = 0;
							},
							onDownloadProgress: (loaded, total) => {
								downloadPercent = Math.round((loaded / total) * 100);
							},
							onRetryStateChange: (retrying) => {
								isRetrying = retrying;
							}
						});
					} else {
						blob = await withRetry(
							() =>
								new Promise<Blob>((resolve, reject) => {
									const xhr = new XMLHttpRequest();
									const transfer = trackTransfer(xhr, effectiveSize(file));
									let lastLoaded = 0;
									// Undo this attempt's contribution to the shared batch counter so
									// a retried upload doesn't double-count.
									const rollback = () => {
										uploadedBytes -= lastLoaded;
										lastLoaded = 0;
										uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
									};

									xhr.upload.addEventListener('progress', (e) => {
										const delta = e.loaded - lastLoaded;
										lastLoaded = e.loaded;
										uploadedBytes += delta;
										setPhase(index, 'uploading');
										uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
									});

									xhr.upload.addEventListener('load', () => {
										uploadedBytes += effectiveSize(file) - lastLoaded;
										lastLoaded = effectiveSize(file);
										uploadPercent = Math.min(Math.round((uploadedBytes / totalBytes) * 100), 100);
										setPhase(index, 'processing');
										downloadPercent = 0;
									});

									xhr.addEventListener('progress', (e) => {
										setPhase(index, 'downloading');
										if (e.lengthComputable) {
											downloadPercent = Math.round((e.loaded / e.total) * 100);
										}
									});

									xhr.addEventListener('load', () => {
										if (xhr.status >= 200 && xhr.status < 300) {
											targetScale = readTargetScale(xhr);
											resolve(xhr.response);
										} else {
											rollback();
											// Surface the server's own message (e.g. the plan-specific
											// 413 text) instead of a bare "Server error: 413", and log
											// the reported-vs-resolved size so we can confirm whether a
											// misreported cloud-file size drove the oversize upload.
											void (async () => {
												const serverText = await readXhrErrorText(xhr);
												const rejectLabel = readRejectLabel(xhr);
												if (xhr.status === 413) {
													trackUpload413({
														reportedSize: file.size,
														resolvedSize: effectiveSize(file),
														plan: uploadPlan
													});
												}
												// Pipeline-classified rejections (corrupt-image, jpeg-missing-dht,
												// engine-error) carry a label; capture the field rate per class.
												// `detected` carries the server's header-bytes diagnostic, which is
												// the only way to tell WHICH file type an unsupported-format 415 was
												// — core decides that from magic bytes before any decoder runs, so
												// there is nothing else downstream to inspect.
												if (rejectLabel) {
													trackReject({
														label: rejectLabel,
														status: xhr.status,
														source: 'squish',
														plan: uploadPlan,
														detected: readDetectedHeader(xhr),
														decoder: readDecoderHeader(xhr),
														// What the add-time pre-flight thought of this same file.
														// Joined with `decoder` above, this is the whole question:
														// of the corrupt-image rejections, how many did the
														// container already declare short, and how many short
														// files never got rejected at all.
														preflightTruncated: truncationVerdictOf(file)?.truncated,
														file
													});
												}
												const { message, key } = uploadErrorMessage(
													xhr.status,
													serverText,
													rejectLabel
												);
												const error: any = new Error(message);
												error.status = xhr.status;
												error.errorKey = key;
												error.serverText = serverText?.trim().slice(0, 200);
												// The decoder's own sentence splits corrupt-image into a
												// truly truncated file vs a decode gap on our side; it
												// rides along on the help-link event for that anchor only.
												error.decoder = readDecoderHeader(xhr);
												error.rejectLabel = rejectLabel;
												reject(error);
											})();
										}
									});

									xhr.addEventListener('error', () => {
										rollback();
										const error: any = new Error('Network error');
										error.retryable = true;
										error.errorKey = 'network_error';
										error.transfer = transfer();
										reject(error);
									});
									xhr.addEventListener('abort', () => {
										rollback();
										reject(new Error('Upload cancelled'));
									});

									const squishParams = new URLSearchParams({
										type: safeType,
										stripExif: stripExif ? '1' : '0'
									});
									if (smartCompress) squishParams.append('smartCompress', '1');
									if (lossless && LOSSLESS_FORMATS.includes(safeType) && !targetCeiling)
										squishParams.append('lossless', '1');
									if (resizeApplies) {
										squishParams.set('width', String(resizeTarget));
										squishParams.set('height', String(resizeTarget));
									}
									if (upscale) squishParams.set('upscale', '1');
									if (targetCeiling) squishParams.set('targetBytes', String(targetCeiling));
									if (queryParams)
										new URLSearchParams(queryParams).forEach((v, k) => squishParams.append(k, v));
									xhr.open('POST', `${API_URL}/v1/squish?${squishParams}&${TOOL_CLIENT}`);
									xhr.setRequestHeader('Content-Type', resolveContentType(file));
									if (jwt) xhr.setRequestHeader('Authorization', `Bearer ${jwt}`);
									xhr.responseType = 'blob';
									xhr.send(uploadBodyOf(file));
								}),
							'manual_squish'
						);
					}

					compressedBlobs[index] = blob;
					totalCompressedSize += blob.size;
					if (targetCeiling)
						runTargets[index] = {
							name: file.name,
							bytes: blob.size,
							ceiling: targetCeiling,
							scale: targetScale,
							...(await outputDimensions(blob))
						};
					if (sourceSize) {
						const line = await enlargeLine(file.name, sourceSize, blob, runTarget);
						if (line) enlargeResults = [...enlargeResults, line];
					}
					fileProgress[index].status = 'complete';
				} catch (error: any) {
					fileProgress[index].status = 'error';
					if (error.status === 429) {
						// Whether this is the allowance running out is decided once
						// the pool stops (see below): a 429 can also arrive with ops
						// left, and that visitor must not be shown an upgrade prompt.
						hitRateLimit = true;
						rateLimitText ??= error?.serverText ?? '';
						fileProgress[index].error = 'Rate limit exceeded';
						fileProgress[index].errorKey = 'quota_exhausted';
					} else {
						fileProgress[index].error = error instanceof Error ? error.message : 'Unknown error';
						fileProgress[index].errorKey = error?.errorKey;
						// A mixed batch only says "1 failed" above, so give the reason too.
						if (upscale && error?.errorKey === 'file_too_large')
							enlargeResults = [...enlargeResults, `“${file.name}” was not enlarged. ${error.message}`];
						fileProgress[index].errorDecoder = error?.decoder;
						fileProgress[index].errorRejectLabel = error?.rejectLabel;
						// After the last retry: can the browser still read the file at
						// all? A file it cannot read fails every attempt identically,
						// which is the Android picker case xhrTransfer.ts describes.
						if (error?.transfer)
							fileProgress[index].errorTransfer = {
								...error.transfer,
								file_readable: await probeReadable(uploadBodyOf(file))
							};
					}
				} finally {
					delete filePhases[index];
					showPhase();
				}
			};

			// A pool rather than fixed batches: each worker takes the next file as
			// soon as its last one is done, so one slow file never holds its
			// partner's slot idle. A 429 stops both workers taking NEW files; a
			// file already in flight still finishes. processFile never rejects (it
			// records every failure on fileProgress), so Promise.all is safe.
			let nextFile = 0;
			const worker = async () => {
				while (!hitRateLimit && nextFile < selectedFiles.length) await processFile(nextFile++);
			};
			// Core enlarges one tile at a time for everyone, so two photos in flight
			// would finish no sooner and take a second place in that line.
			const workers = upscale ? 1 : CONCURRENT_UPLOADS;
			await Promise.all(
				Array.from({ length: Math.min(workers, selectedFiles.length) }, worker)
			);
			const runTiming = {
				total_ms: Math.round(performance.now() - runStartedAt),
				bytes_in: totalBytes,
				...(idleMs === undefined ? {} : { idle_before_ms: idleMs }),
				...(auto ? { auto: true } : {})
			};

			// A 429 is the allowance running out only if the balance agrees. A
			// Day Pass holder was refused 43 files into 100 (2026-11-24): core
			// can answer a signed-in request from the anonymous IP bucket when
			// session validation blips, and an edge rule can 429 as well. With
			// ops left, the refused files are put back and retried, and nobody
			// is told to upgrade.
			if (hitRateLimit) {
				await checkTokenLimit();
				transient429 = hasCheckedTokens && availableTokens > 0;
				posthog.capture('manual_compress_rate_limited', {
					files: fileProgress.filter((fp) => fp.status === 'complete').length,
					format: imageType,
					server_text: rateLimitText || 'none',
					remaining_after: Number.isFinite(availableTokens) ? availableTokens : 'unseeded',
					transient: transient429,
					authed: !!jwt,
					auto_retry: transient429Retries
				});
				if (transient429) {
					fileProgress.forEach((fp) => {
						if (fp.errorKey === 'quota_exhausted') {
							fp.error = 'Not converted yet';
							fp.errorKey = 'rate_limited';
						}
					});
				} else {
					quotaExhausted = true;
					if (!jwt) {
						showSignupCta = true;
						posthog.capture('signup_cta_shown', { trigger: 'rate_limit' });
					} else {
						showUpgradeCta = true;
						posthog.capture('upgrade_cta_shown', { trigger: 'rate_limit' });
					}
				}
			}

			// Appended, so a paid drain that runs the queue in several passes
			// reports every file it converted, not just the last pass.
			if (runTargets.length) targetResults = [...targetResults, ...runTargets.filter(Boolean)];

			const successfulFiles = selectedFiles.filter((_, i) => fileProgress[i].status === 'complete');
			const failedFiles = selectedFiles.filter((_, i) => fileProgress[i].status === 'error');

			if (successfulFiles.length === 0) {
				if (hitRateLimit) {
					// Nothing converted, so the whole tray goes back in line rather
					// than being dropped; the refill re-stages it under the
					// allowance box once the token check reports zero.
					returnUnfinishedToQueue();
					const pulled = refillFromQueue();
					if (transient429) {
						continueDrain = await scheduleTransientRetry(pulled);
						successMessage = continueDrain ? TRANSIENT_429_RETRYING : TRANSIENT_429_MESSAGE;
					}
					return;
				}
				// Diagnostic: this throw fires only when nothing is marked complete
				// AND nothing carries an error — i.e. the per-file result writes went
				// missing. Capture the state so an occurrence tells us whether the
				// blobs actually came back (uploads succeeded but results were wiped)
				// vs a genuine all-fail. Remove once the "All files failed" reports stop.
				posthog.capture('manual_compress_all_failed_debug', {
					statuses: fileProgress.map((fp) => fp.status),
					blobSizes: compressedBlobs.map((b) => b?.size ?? null),
					selected: selectedFiles.length,
					hitRateLimit
				});
				const firstFailure = fileProgress.find((fp) => fp.error);
				const allFailed: any = new Error(firstFailure?.error ?? 'All files failed to convert');
				// No per-file key means nothing classified the failure, which is the
				// should-be-unreachable fallback: send those readers to the guide's
				// "Processing Failed" section rather than to a bare scroll.
				allFailed.errorKey = firstFailure?.errorKey ?? 'processing_failed';
				allFailed.decoder = firstFailure?.errorDecoder;
				allFailed.rejectLabel = firstFailure?.errorRejectLabel;
				allFailed.transfer = firstFailure?.errorTransfer;
				throw allFailed;
			}

			// Held rather than downloaded here: a paid run that carries on into the
			// queue adds to the same download (see flushResults in the finally).
			const extension = imageType === 'jpeg' ? 'jpg' : imageType;
			selectedFiles.forEach((file, i) => {
				if (fileProgress[i].status !== 'complete') return;
				heldResults.push({
					name: `${file.name.replace(/\.[^/.]+$/, '')}.${extension}`,
					blob: compressedBlobs[i]
				});
			});

			// Compare against the successful files' original sizes only, so failed
			// files don't inflate the reported savings.
			const successfulOriginalSize = successfulFiles.reduce((sum, f) => sum + f.size, 0);
			drainTotals.runs += 1;
			drainTotals.files += successfulFiles.length;
			doneThisVisit += successfulFiles.length;
			drainTotals.original += successfulOriginalSize;
			drainTotals.compressed += totalCompressedSize;

			// Output is not always smaller, and when it isn't that is usually the
			// point rather than a failure: hdr=generate attaches a gain map, a
			// resize can scale up, and PNG output from a photographic source grows
			// almost every time. So the delta is signed (positive = saved) and the
			// copy below is picked off its sign. Reporting it plainly beats hiding
			// the box, which would leave a successful conversion with no
			// confirmation that anything happened at all.
			const delta = successfulOriginalSize - totalCompressedSize;
			const grew = delta < 0;
			// Guarded: successfulFiles can only be empty on paths that don't reach
			// here, but a 0 denominator would put Infinity into the copy.
			const changePct = successfulOriginalSize
				? Math.abs((delta / successfulOriginalSize) * 100).toFixed(1)
				: '0.0';
			const deltaSize = formatFileSize(Math.abs(delta));
			const finalSize = formatFileSize(totalCompressedSize);

			if (successfulFiles.length > 0) recordToolUse(page.url.pathname);
			resultPose = hitRateLimit || failedFiles.length > 0 ? null : 'done';
			if (hitRateLimit) {
				const pendingFiles = fileProgress.filter((fp) => fp.status !== 'complete').length;
				successMessage = transient429
					? `${successfulFiles.length} converted. ${pendingFiles} file(s) didn't go through this time. ${TRANSIENT_429_MESSAGE}`
					: `Rate limit reached! ${successfulFiles.length} file(s) converted. ${pendingFiles} file(s) remain.`;
			} else if (failedFiles.length > 0) {
				posthog.capture('manual_compress_completed', {
					files: successfulFiles.length,
					failed: failedFiles.length,
					format: imageType,
					mascot_pose: resultPose,
					...runTiming
				});
				successMessage = `${successfulFiles.length} of ${selectedFiles.length} squished. ${grew ? `Now ${finalSize}.` : `Saved ${deltaSize}.`} ${failedFiles.length} failed.`;
			} else {
				posthog.capture('manual_compress_completed', {
					files: successfulFiles.length,
					// Signed, so growth stays visible in analytics rather than being
					// flattened to a positive "reduction".
					reduction: parseFloat(
						successfulOriginalSize ? ((delta / successfulOriginalSize) * 100).toFixed(1) : '0.0'
					),
					format: imageType,
					mascot_pose: resultPose,
					...runTiming,
					...(upscale ? { upscale_target: resizeTarget || '2x' } : {}),
					...(showSmartMode ? { smart_compress: smartCompress } : {}),
					space_saved_bytes: totalOriginalSize - totalCompressedSize,
					...(targetCeiling
						? {
								target_bytes: targetCeiling,
								target_missed: runTargets.filter((r) => r && r.bytes > r.ceiling).length,
								target_scaled: runTargets.filter((r) => r?.scale).length
							}
						: {})
				});
				const single = selectedFiles.length === 1;
				if (!runTargets.some((r) => r && r.bytes > r.ceiling)) triggerVictoryGlow();
				if (delta === 0) {
					successMessage = single
						? `Done! Size unchanged (${finalSize}).`
						: `Done! ${selectedFiles.length} images processed. ${finalSize} total, size unchanged.`;
				} else if (grew) {
					// "processed" rather than "optimised": the file got bigger, and
					// claiming otherwise next to a larger number reads as a bug.
					successMessage = single
						? `Done! Your image is now ${finalSize} (${changePct}% larger).`
						: `Done! ${selectedFiles.length} images processed. ${finalSize} total (${changePct}% larger).`;
				} else {
					successMessage = single
						? `Squished ${deltaSize} (${changePct}% smaller).`
						: `Done! ${selectedFiles.length} images optimized. Squished ${deltaSize} total.`;
				}
			}

			if (hitRateLimit) {
				fileProgress.forEach((fp) => {
					if (fp.status === 'complete') releaseImagePreview(fp.file);
				});
				returnUnfinishedToQueue();
			} else {
				// Only revoke thumbnails for entries being removed — failed/pending
				// files stay in the list and still need theirs.
				fileProgress.forEach((fp) => {
					if (fp.status === 'complete') releaseImagePreview(fp.file);
				});
				selectedFiles = selectedFiles.filter((_, i) => fileProgress[i].status !== 'complete');
				fileProgress = fileProgress.filter((fp) => fp.status !== 'complete');
			}
			totalOriginalSize = selectedFiles.reduce((sum, file) => sum + file.size, 0);

			if (fileInputElement) fileInputElement.value = '';
			await checkTokenLimit();
			// After the token check, so the refill applies the fresh allowance.
			const pulled = refillFromQueue();

			// A paid tier runs straight through the queue: they bought the pass or
			// plan so as not to press Convert per batch. Free tiers keep the press,
			// which is the thing the Day Pass removes. Any failure, a 429 or an
			// allowance that cannot cover the refill stops the run for the
			// visitor to look at; carrying on would retry a failing file forever.
			continueDrain =
				userTier === 'pro' &&
				pulled > 0 &&
				failedFiles.length === 0 &&
				!hitRateLimit &&
				!insufficientTokens;
			// A refused-with-ops-left batch carries on too, after a pause and only
			// a few times, so a limit that keeps refusing stops for the visitor.
			if (transient429 && !insufficientTokens) {
				const otherFailures = fileProgress.some(
					(fp) => fp.status === 'error' && fp.errorKey !== 'rate_limited'
				);
				if (!otherFailures) continueDrain = await scheduleTransientRetry(pulled);
				if (continueDrain)
					successMessage = successMessage.replace(TRANSIENT_429_MESSAGE, TRANSIENT_429_RETRYING);
			}
		} catch (error) {
			const failureKey: UploadErrorKey | undefined =
				(error as any)?.errorKey ?? (isNetworkError(error) ? 'network_error' : undefined);
			// The diagnosis rides on the failure itself, so one event says which
			// case it was without joining upload_reject by session. The fuller
			// record (pre-flight, HEIF items, file) is on that upload_reject.
			posthog.capture('manual_compress_failed', {
				error_key: failureKey ?? 'unknown',
				error: error instanceof Error ? error.message : String(error),
				reject_label: (error as any)?.rejectLabel ?? 'unknown',
				decoder: (error as any)?.decoder ?? 'unknown',
				...transferProps(error)
			});
			// An interrupted/offline fetch (Safari's "Load failed") is an expected
			// network condition, not a code bug — the breadcrumb above and the
			// error message below cover it; don't report it as an exception.
			if (!isNetworkError(error)) posthog.captureException(error);
			errorMessage = error instanceof Error ? error.message : 'Failed to compress images';
			errorKey = failureKey;
			errorDecoder = (error as any)?.decoder;
		} finally {
			// Every exit path downloads what it holds unless the queue run is
			// carrying on, and even then a full part goes out (RESULTS_PER_ZIP).
			if (!continueDrain) {
				await flushResults(true);
				// Only for a run that emptied tray and queue: anything left behind
				// (a failure, a 429) keeps the last run's message, which says so.
				if (drainTotals.runs > 1 && selectedFiles.length === 0 && queuedFiles.length === 0) {
					successMessage = drainSummary();
					resultPose = 'done';
				}
				drainTotals = { runs: 0, files: 0, original: 0, compressed: 0 };
				unlockNote = '';
				// Anything left in the tray after a run is a failure or a 429.
				const ok = !errorMessage && fileProgress.every((fp) => fp.status === 'complete');
				batchTitle.finish(ok);
				notifyBatchDone({
					surface: 'manual',
					ok,
					body: (ok ? successMessage : errorMessage || successMessage) || 'Your batch finished.',
					files: drainStart.files,
					startedAt: drainStart.at
				});
			} else if (heldResults.length >= RESULTS_PER_ZIP) {
				await flushResults(false);
			}
			isLoading = false;
			processPhase = 'idle';
			isRetrying = false;
			if (continueDrain) void compressImage(true);
		}
	}

	// Retries of a batch refused with ops still left (see the 429 re-check in
	// compressImage). Reset by every press of Convert.
	const TRANSIENT_429_RETRIES = 3;
	const TRANSIENT_429_MESSAGE =
		'Your allowance is fine. The server turned a few files away for a moment, so press Convert to send them again.';
	const TRANSIENT_429_RETRYING =
		'Your allowance is fine. The server turned a few files away for a moment, so they are being sent again.';
	let transient429Retries = 0;

	// Paid tiers retry the refused files on their own, as they run the queue
	// on their own; free tiers keep their one press per batch. Waits 5, 10,
	// then 15 s before saying go, and says no once the budget is spent.
	async function scheduleTransientRetry(pulled: number): Promise<boolean> {
		if (userTier !== 'pro' || pulled <= 0 || transient429Retries >= TRANSIENT_429_RETRIES)
			return false;
		transient429Retries += 1;
		isRetrying = true;
		await new Promise((r) => setTimeout(r, 5000 * transient429Retries));
		return true;
	}

	// Converted files waiting to be downloaded. One run of a free tier flushes
	// at its end, as before; a paid run through the queue keeps adding until
	// the queue is empty, so a 52-file shoot is one zip, not three. Past
	// RESULTS_PER_ZIP the results go out as numbered parts, because every held
	// blob is in memory and a 1,700-file drop held whole would take the tab
	// down. 100 is also the Day Pass allowance, so a pass holder gets one zip.
	const RESULTS_PER_ZIP = 100;
	let heldResults: { name: string; blob: Blob }[] = [];
	let zipPart = 0;
	// Not reactive: only ever read when a run finishes.
	let continueDrain = false;
	let drainTotals = { runs: 0, files: 0, original: 0, compressed: 0 };
	// Also not reactive: when the drain began and how many files it has run,
	// for the finished-batch notification.
	let drainStart = { at: 0, files: 0 };
	// When the visitor last added files; 0 once a run has used it. Not reactive.
	let filesAddedAt = 0;

	// The run's count in the tab title, for a visitor who switched away.
	const batchTitle = createBatchTitle();
	$effect(() => {
		if (!isLoading) return;
		const done = fileProgress.filter(
			(fp) => fp.status === 'complete' || fp.status === 'error'
		).length;
		batchTitle.progress(done, fileProgress.length);
	});
	$effect(() => () => batchTitle.reset());

	async function flushResults(final: boolean) {
		const entries = heldResults;
		heldResults = [];
		if (entries.length === 0) {
			if (final) zipPart = 0;
			return;
		}
		// A final flush after numbered parts is just the last part.
		const keep = final && zipPart === 0;
		lastDownload = null;
		if (final && zipPart === 0 && entries.length === 1) {
			const name = downloadBlob(entries[0].blob, entries[0].name);
			if (keep) lastDownload = { blob: entries[0].blob, name };
		} else {
			// Runs from compressImage's finally, so it must not throw: a throw
			// there would leave isLoading latched and the button dead.
			try {
				const zipBlob = await zipBlobs(entries);
				const name =
					final && zipPart === 0
						? 'compressed-images.zip'
						: `compressed-images-part-${++zipPart}.zip`;
				// A numbered part downloads even on an iPhone, which asks before
				// saving a zip: parts waiting for a tap would all sit in memory.
				if (keep) downloadBlob(zipBlob, name);
				else saveBlob(zipBlob, name);
				if (keep) lastDownload = { blob: zipBlob, name };
			} catch (error) {
				posthog.captureException(error);
				errorMessage = 'Your images converted, but the zip could not be built. Please try again.';
			}
		}
		if (final) zipPart = 0;
	}

	// The per-run message would only describe the last batch of a queue run.
	function drainSummary(): string {
		const delta = drainTotals.original - drainTotals.compressed;
		return delta < 0
			? `Done! ${drainTotals.files} images processed. ${formatFileSize(drainTotals.compressed)} total.`
			: `Done! ${drainTotals.files} images optimized. Squished ${formatFileSize(delta)} total.`;
	}

	// The signup and the Day Pass both happen in another tab: register is a
	// link, checkout opens its own tab, and an anonymous pass is activated by a
	// magic link from the buyer's inbox. This tab, which holds the files, used
	// to stay on the guest limits until a reload, and a reload loses the files.
	// So when the visitor comes back with files waiting and something to
	// unlock, the tier is read again: a signup lifts the allowance (the press
	// per batch stays), a Day Pass or plan lifts the cap and starts the run.
	//
	// Files over the size limit are held too, so a tray holding nothing but
	// those still has something to unlock.
	let recheckingTier = false;
	async function recheckTier() {
		const heldBySize = inBandFiles.length > 0;
		if (recheckingTier || isLoading) return;
		if (stagedCount === 0 && queuedFiles.length === 0 && !heldBySize) return;
		if (userTier === 'pro' && !insufficientTokens && !heldBySize) return;
		recheckingTier = true;
		try {
			const before = userTier;
			const wasBlocked = insufficientTokens;
			invalidatePlanCache();
			const jwt = await getSessionToken();
			isAuthed = !!jwt;
			lastJwt = jwt;
			// As in ingestFiles: null can be a failed check, not a signed-out user.
			if (jwt || plan !== 'free') {
				const snapshot = await getPlanSnapshot();
				plan = snapshot.plan;
				planQuota = snapshot.quota;
			} else {
				planQuota = FREE_PLAN_QUOTA;
			}
			// Re-read the allowance even on an unchanged tier: a subscriber who
			// topped up with a pass stays 'pro' but is no longer blocked.
			await checkTokenLimit();
			const upgraded = userTier !== before && (before === 'guest' || userTier === 'pro');
			const sizeLifted = oversizedFiles.some((b) => b.size <= maxFileSize);
			if (!upgraded && !(wasBlocked && !insufficientTokens) && !sizeLifted) return;
			if (isLoading) return;
			allowanceTrim = null;
			refillFromQueue();
			// After the refill, so what was already waiting keeps its place and the
			// released files stage (or queue) behind it.
			const released = await releaseOversized();
			if (isLoading) return;
			const here = selectedFiles.length + queuedFiles.length;
			const files = `${here} file${here !== 1 ? 's' : ''}`;
			if (limitTier === 'day' && !insufficientTokens)
				unlockNote = `Day Pass active. Converting your ${files} now.`;
			else if (before === 'guest' && userTier === 'free')
				unlockNote = `You're signed in: ${FREE_PLAN_QUOTA} uploads a month. Your ${files} ${here !== 1 ? 'are' : 'is'} still here.`;
			posthog.capture('queue_unlocked', {
				from: before,
				to: userTier,
				staged: selectedFiles.length,
				queued: queuedFiles.length,
				released_oversize: released
			});
			if (userTier === 'pro' && selectedFiles.length > 0 && !insufficientTokens) {
				void compressImage(true);
			}
		} finally {
			recheckingTier = false;
		}
	}

	$effect(() => {
		const onReturn = () => {
			if (document.visibilityState !== 'visible') return;
			void recheckTier();
			// A pass this browser paid for whose activation failed: try again
			// whenever the buyer comes back to the tab.
			if (dayPassOwed()) void retryOwedPass();
		};
		document.addEventListener('visibilitychange', onReturn);
		window.addEventListener('focus', onReturn);
		return () => {
			document.removeEventListener('visibilitychange', onReturn);
			window.removeEventListener('focus', onReturn);
		};
	});

	// Leaving mid-run would throw away results that were already charged for.
	$effect(() => {
		if (!isLoading) return;
		const warn = (e: BeforeUnloadEvent) => {
			if (heldResults.length === 0 && !continueDrain) return;
			e.preventDefault();
		};
		window.addEventListener('beforeunload', warn);
		return () => window.removeEventListener('beforeunload', warn);
	});

	function downloadBlob(blob: Blob, filename: string): string {
		if (!filename.includes('.')) {
			const extension = imageType === 'jpeg' ? 'jpg' : imageType;
			filename = `${filename}.${extension}`;
		}
		deliverFile(blob, filename);
		return filename;
	}

	function downloadAgain() {
		if (!lastDownload) return;
		posthog.capture('download_again_clicked', {
			zip: lastDownload.name.endsWith('.zip'),
			source: 'manual'
		});
		void saveFile(lastDownload.blob, lastDownload.name);
	}

	function resetForm() {
		fileProgress.forEach((fp) => releaseImagePreview(fp.file));
		oversizedFiles.forEach((b) => releaseImagePreview(b.file));
		queuedFiles.forEach((q) => releaseImagePreview(q.file));
		selectedFiles = [];
		fileProgress = [];
		oversizedFiles = [];
		notHeld = 0;
		queuedFiles = [];
		totalOriginalSize = 0;
		errorMessage = '';
		errorKey = undefined;
		errorDecoder = undefined;
		allowanceTrim = null;
		successMessage = '';
		resultPose = null;
		lastDownload = null;
		enlargeResults = [];
		targetResults = [];
		unlockNote = '';
		doneThisVisit = 0;
		imageType = output;
		if (fileInputElement) fileInputElement.value = '';
	}

	function removeFile(index: number) {
		releaseImagePreview(fileProgress[index].file);
		selectedFiles = selectedFiles.filter((_, i) => i !== index);
		fileProgress = fileProgress.filter((_, i) => i !== index);
		totalOriginalSize = selectedFiles.reduce((sum, file) => sum + file.size, 0);

		// The allowance notice names a staged count that this removal has just
		// made wrong, so it goes. Everything else re-evaluates on its own:
		// insufficientTokens and the CTA counter both derive from stagedCount,
		// and skip notices refer to files that never entered the tray at all.
		allowanceTrim = null;
		// The freed slot goes to the next queued file. Not mid-run: the run
		// indexes into selectedFiles.
		if (!isLoading) refillFromQueue();
	}

	const formats = [
		{ value: 'jpg', label: 'JPEG' },
		{ value: 'png', label: 'PNG' },
		{ value: 'webp', label: 'WebP' },
		{ value: 'avif', label: 'AVIF' },
		{ value: 'jxl', label: 'JXL' }
	];
</script>

<div
	class={`drop-card relative w-full overflow-hidden rounded-3xl border bg-white shadow-sm transition-all duration-300 ${isDragging ? 'is-dragging border-mochi-pink ring-2 ring-mochi-pink/25' : 'border-pink-50'} ${isLoading ? 'card-working' : ''} ${victoryGlow ? 'victory-glow' : ''} ${className}`.trim()}
	ondragover={handleDragOver}
	ondragleave={handleDragLeave}
	ondrop={handleDrop}
	role="region"
	aria-label="Upload images"
>
	<!-- Fallback target for the Day Pass offer made by the main action button
	     (see handleButtonClick). A form rather than a link because the checkout
	     is POST-only: the hosted Polar URL this replaced minted a real checkout
	     session on every crawl. Submitted natively only if the JSON fetch in
	     `startDayPassCheckout` fails. -->
	{#if dayPassOffered}
		<form
			bind:this={dayPassDirectForm}
			method="POST"
			action={DAY_PASS_ACTION}
			target="_blank"
			rel="noopener noreferrer"
			class="hidden"
		>
			<input type="hidden" name="next" value={dayPassReturnTo} />
			<input type="hidden" name="trigger" value="button_click_file_size" />
		</form>
	{/if}

	<!-- Hidden file input -->
	<input
		bind:this={fileInputElement}
		id="file-input"
		type="file"
		accept=".jpg,.jpeg,.jfif,.pjpeg,.pjp,.heic,.heif,.hif,.avif,.png,.jxl,.webp,.gif,.svg,image/jpeg,image/heic,image/heif,image/avif,image/png,image/jxl,image/webp,image/gif,image/svg+xml"
		multiple
		onchange={handleFileSelect}
		class="sr-only"
	/>

	<!-- Drag overlay -->
	{#if isDragging}
		<div
			class="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center rounded-[2rem] bg-white/40 backdrop-blur-md"
		>
			<div
				class="mb-3 flex h-14 w-14 animate-bounce items-center justify-center rounded-2xl bg-white/90 shadow-xl shadow-pink-200/50"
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
			<p class="text-lg font-bold tracking-tight text-cocoa-ink drop-shadow-md">
				Drop it like it's hot
			</p>
		</div>
	{/if}

	<!-- Remaining-uploads badge. Sits above the dropzone rather than in the footer
         so it reads as a property of the tool and not a footnote on the run. The
         hint carries the distinction the number alone cannot: monthly total vs
         per-batch cap.

         Shown on arrival to signed-in users, and only once files are staged to
         guests: a guest who has not tried the converter yet is the one visitor a
         scarcity count is most likely to lose. By the time they have committed
         files, the same number is answering a question they are actually asking. -->
	{#if showCachedBadge && cachedBadge}
		<!-- Last-known count while the live one loads; see cachedBadge. -->
		<div class="flex items-center gap-2 border-b border-pink-50 bg-mochi-bg px-4 py-2 sm:px-6">
			<span
				class="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-cocoa-deep shadow-[0_0_0_1px_rgba(135,95,66,0.12)]"
			>
				<span
					class="h-1.5 w-1.5 rounded-full {cachedBadge.ok ? 'bg-matcha-leaf' : 'bg-mochi-cherry'}"
				></span>
				{cachedBadge.label}
			</span>
		</div>
	{/if}
	{#if liveBadgeVisible}
		<div class="flex items-center gap-2 border-b border-pink-50 bg-mochi-bg px-4 py-2 sm:px-6">
			<span
				class="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-cocoa-deep shadow-[0_0_0_1px_rgba(135,95,66,0.12)]"
			>
				<span
					class="h-1.5 w-1.5 rounded-full {monthlyUploadsRemaining > 0
						? 'bg-matcha-leaf'
						: 'bg-mochi-cherry'}"
				></span>
				{usageLabel}
			</span>

			<div class="relative flex items-center">
				<button
					type="button"
					onclick={() => (showUsageHint = !showUsageHint)}
					onblur={() => (showUsageHint = false)}
					aria-expanded={showUsageHint}
					aria-label="How the upload limits work"
					class="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-cocoa-milk/50 transition-colors hover:bg-white hover:text-mochi-pink"
				>
					<svg class="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 20 20">
						<path
							fill-rule="evenodd"
							d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
							clip-rule="evenodd"
						/>
					</svg>
				</button>

				{#if showUsageHint}
					<div
						class="absolute top-full left-0 z-30 mt-2 w-64 rounded-2xl border border-pink-100 bg-white p-3 text-xs leading-relaxed font-medium text-cocoa-deep shadow-[0_8px_24px_rgba(74,44,44,0.14)]"
						role="tooltip"
					>
						{usageHint}
					</div>
				{/if}
			</div>
		</div>
	{/if}

	{#if dayPassSuccess}
		<div
			class="m-4 flex items-start gap-3 rounded-2xl border border-mochi-pink/20 bg-mochi-blush px-4 py-4 sm:m-6"
		>
			<div
				class="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-mochi-pink/10"
			>
				<svg class="h-4 w-4 text-mochi-pink" fill="currentColor" viewBox="0 0 20 20">
					<path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
					<path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
				</svg>
			</div>
			<div class="min-w-0 flex-1">
				{#if dayPassPaidAuthed}
					<p class="text-sm font-black text-cocoa-ink">Payment received</p>
					<p class="mt-0.5 text-xs text-cocoa-deep/70">
						Your {paidPass?.name ?? 'Day Pass'} switches on in a few seconds{paidPass
							? `: ${paidPass.ops.toLocaleString('en-US')} uploads for 24 hours`
							: ''}.
					</p>
				{:else if dayPassActivating}
					<p class="text-sm font-black text-cocoa-ink">
						Payment received. Your pass is still activating
					</p>
					<p class="mt-0.5 text-xs text-cocoa-deep/70">
						It is paid for, so there is no need to buy it again. If it does not switch on in a
						moment, try again, or use the link we emailed you.
					</p>
					<button
						type="button"
						onclick={retryOwedPass}
						disabled={retryingOwed}
						class="mt-1.5 text-xs font-extrabold text-mochi-pink underline underline-offset-2 disabled:cursor-default disabled:no-underline disabled:opacity-80"
					>
						{retryingOwed ? 'Activating…' : 'Try again'}
					</button>
				{:else if dayPassNeedsSignIn}
					<p class="text-sm font-black text-cocoa-ink">Payment received. Sign in to use it</p>
					<p class="mt-0.5 text-xs text-cocoa-deep/70">
						That email already has a Mochify account, and your Day Pass is on it.
						<a
							href={dayPassSignIn()}
							target="_blank"
							class="font-extrabold text-mochi-pink underline underline-offset-2">Sign in</a
						>{#if stagedCount + queuedFiles.length > 0}, then come back to this tab and your files
							pick up here{/if}.
					</p>
				{:else}
					<p class="text-sm font-black text-cocoa-ink">Payment received. Check your email</p>
					<p class="mt-0.5 text-xs text-cocoa-deep/70">
						We've sent a magic link to activate your {paidPass?.name ?? 'Day Pass'}. Click it to
						{paidPass
							? `unlock ${paidPass.ops.toLocaleString('en-US')} uploads for 24 hours`
							: 'switch it on for 24 hours'}.{#if stagedCount + queuedFiles.length > 0}{' '}
							Your files stay here and pick up when you come back to this tab.{/if}
					</p>
					{#if paidCheckoutUrl}
						<button
							type="button"
							onclick={resendLink}
							disabled={resending || (resendState !== null && !resendState.again)}
							class="mt-1.5 text-xs font-extrabold text-mochi-pink underline underline-offset-2 disabled:cursor-default disabled:no-underline disabled:opacity-80"
						>
							{resending ? 'Sending…' : (resendState?.text ?? 'Resend the link')}
						</button>
					{/if}
				{/if}
			</div>
			<button
				onclick={() => (dayPassSuccess = false)}
				aria-label="Dismiss"
				class="flex-shrink-0 text-cocoa-milk/40 transition-colors hover:text-cocoa-milk"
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
		</div>
	{/if}

	<!-- The ceiling is the whole point of the compress-to-KB pages, so it sits
	     above the dropzone where the visitor sees it before dropping anything:
	     a fixed chip on a size page, a number box on the general page. -->
	{#if showTargetInput}
		<div class="flex flex-wrap items-center gap-2 border-b border-pink-50 px-4 py-3 sm:px-6">
			<label for="target-{uid}" class="mr-1 text-xs font-semibold text-cocoa-deep"
				>Target size</label
			>
			<input
				id="target-{uid}"
				type="number"
				inputmode="decimal"
				min="0"
				step="any"
				bind:value={targetAmount}
				disabled={isLoading}
				aria-invalid={targetInvalid}
				class="target-size w-24 rounded-full border border-pink-100 px-3 py-1 text-sm font-bold text-cocoa-ink focus:border-mochi-pink focus:ring-2 focus:ring-mochi-pink/40 focus:outline-none disabled:opacity-60"
			/>
			<div class="flex gap-1" role="radiogroup" aria-label="Unit">
				{#each ['KB', 'MB'] as unit (unit)}
					<label class="cursor-pointer">
						<input
							type="radio"
							name="target-unit-{uid}"
							value={unit}
							checked={targetUnit === unit}
							onchange={() => setTargetUnit(unit as 'KB' | 'MB')}
							disabled={isLoading}
							class="peer sr-only"
						/>
						<span
							class="inline-block rounded-full border border-pink-100 px-3 py-1 text-xs font-bold text-cocoa-deep transition-colors peer-checked:border-mochi-pink peer-checked:bg-mochi-pink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-mochi-pink/40 peer-disabled:opacity-60 hover:border-mochi-pink/50"
							>{unit}</span
						>
					</label>
				{/each}
			</div>
			<span class="text-xs text-cocoa-milk">
				{targetInvalid ? 'Enter 2 KB or more.' : `or less, as ${imageType.toUpperCase()}`}
			</span>
		</div>
	{:else if targetCeiling}
		<div class="flex flex-wrap items-center gap-2 border-b border-pink-50 px-4 py-3 sm:px-6">
			<span class="mr-1 text-xs font-semibold text-cocoa-deep">Target size</span>
			<span
				class="inline-block rounded-full border border-mochi-pink bg-mochi-pink px-3 py-1 text-xs font-bold text-white"
				>{formatLimit(targetCeiling)} or less</span
			>
		</div>
	{/if}

	{#if resizeOptions.length > 0}
		<div
			class="flex flex-wrap items-center gap-2 border-b border-pink-50 px-4 py-3 sm:px-6"
			role="radiogroup"
			aria-label={resizeOptionsLabel}
		>
			<span class="mr-1 text-xs font-semibold text-cocoa-deep">{resizeOptionsLabel}</span>
			{#each [0, ...resizeOptions] as opt (opt)}
				<label class="cursor-pointer">
					<input
						type="radio"
						name={resizeGroupName}
						value={opt}
						bind:group={resizeChoice}
						disabled={isLoading}
						class="peer sr-only"
					/>
					<span
						class="inline-block rounded-full border border-pink-100 px-3 py-1 text-xs font-bold text-cocoa-deep transition-colors peer-checked:border-mochi-pink peer-checked:bg-mochi-pink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-mochi-pink/40 peer-disabled:opacity-60 hover:border-mochi-pink/50"
						>{opt === 0 ? (upscale ? '2x' : 'Original') : upscale ? `${opt.toLocaleString('en-US')}px` : opt}</span
					>
				</label>
			{/each}
		</div>
	{/if}

	<!-- The thumbnails and empty-state blocks both stay mounted and toggle via CSS
         (not {#if}/{:else}). With a conditional swap, the <label for="file-input">
         that opens the picker unmounts the instant the first file lands, and iOS
         Safari drops that first selection — you'd have to pick again. Keeping both
         <label> triggers permanently mounted (as PromptForm does) fixes it. -->
	<!-- ph-no-capture: session replay (cap-hit sessions only) blocks this tray,
	     so filenames and thumbnails never reach PostHog. -->
	<div
		class="ph-no-capture relative flex flex-wrap items-center gap-3 px-4 pt-6 pb-3 sm:px-6"
		class:hidden={selectedFiles.length === 0 && queuedFiles.length === 0}
	>
		{#each fileProgress as fp, index}
			<div class="group tile-fade-in relative flex-shrink-0">
				<div
					class="h-16 w-16 overflow-hidden rounded-2xl border border-pink-100 bg-mochi-bg p-1"
					title={fp.file.name}
				>
					{#if fp.thumbnailUrl}
						<img
							src={fp.thumbnailUrl}
							alt={fp.file.name}
							width="64"
							height="64"
							draggable="false"
							class="h-full w-full rounded-xl object-cover"
							onerror={() => {
								releaseImagePreview(fp.file);
								fp.thumbnailUrl = undefined;
							}}
						/>
					{:else}
						<div
							class="flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-xl bg-white/40 {previewInFlight.has(
								fp.file
							)
								? 'motion-safe:animate-pulse'
								: ''}"
						>
							<svg
								class="h-5 w-5 text-mochi-pink-soft"
								fill="none"
								stroke="currentColor"
								stroke-width="1.5"
								viewBox="0 0 24 24"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"
								/>
							</svg>
							<!-- No picture to go on (HIF and HEIC outside Safari), so the name is
							     what tells one tile from the next. -->
							<span
								class="max-w-full overflow-hidden text-[9.5px] leading-tight font-bold tracking-tight whitespace-nowrap text-cocoa-milk"
							>
								{tileName(fp.file.name)}
							</span>
						</div>
					{/if}
				</div>

				<!-- Status badge -->
				{#if fp.status === 'complete'}
					<div
						class="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-matcha-dark shadow-sm"
					>
						<svg class="h-3 w-3 text-white" fill="currentColor" viewBox="0 0 20 20">
							<path
								fill-rule="evenodd"
								d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
								clip-rule="evenodd"
							/>
						</svg>
					</div>
				{:else if fp.status === 'error'}
					<div
						class="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-mochi-cherry shadow-sm"
					>
						<svg class="h-3 w-3 text-white" fill="currentColor" viewBox="0 0 20 20">
							<path
								fill-rule="evenodd"
								d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
								clip-rule="evenodd"
							/>
						</svg>
					</div>
				{:else if fp.status === 'processing'}
					<div
						class="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-mochi-pink shadow-sm"
					>
						<svg class="h-3 w-3 animate-spin text-white" fill="none" viewBox="0 0 24 24">
							<circle
								class="opacity-25"
								cx="12"
								cy="12"
								r="10"
								stroke="currentColor"
								stroke-width="4"
							></circle>
							<path
								class="opacity-75"
								fill="currentColor"
								d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
							></path>
						</svg>
					</div>
				{/if}

				<!-- Remove button: hidden for the whole run, since removing any card
				     shifts the indices in-flight files write their results to. -->
				{#if !isLoading}
					<button
						onclick={() => removeFile(index)}
						class="absolute -top-2 -right-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-white/90 text-mochi-pink shadow-md backdrop-blur-sm transition-all hover:scale-110 hover:bg-white hover:text-red-500"
						title="Remove file"
						aria-label="Remove {fp.file.name}"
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
				{/if}
			</div>
		{/each}

		<!-- The queue: files past the batch cap, waiting for the next batch.
             Frosted so they read as "yours, not yet" rather than as part of this
             batch; the batch box below says what moves them. -->
		{#each queuedFiles.slice(0, QUEUE_VISIBLE) as queued (queued.file)}
			<!-- With the allowance used up every file waits here, and seeing your
			     own photos is the point of the wall, so they frost only lightly. -->
			<div
				class="group relative flex-shrink-0"
				title="{queued.file.name} ({allowanceExhausted ? 'waiting' : 'next batch'})"
			>
				<div
					class="relative h-16 w-16 overflow-hidden rounded-2xl border border-dashed border-pink-200 bg-mochi-bg p-1"
				>
					{#if queued.thumbnailUrl}
						<img
							src={queued.thumbnailUrl}
							alt="{queued.file.name}, {allowanceExhausted
								? 'waiting to convert'
								: 'waiting for the next batch'}"
							width="64"
							height="64"
							draggable="false"
							class="h-full w-full scale-110 rounded-xl object-cover {allowanceExhausted
								? 'opacity-80 blur-[1px]'
								: 'opacity-60 blur-[3px]'}"
						/>
					{:else}
						<div
							class="h-full w-full rounded-xl bg-pink-50 {previewInFlight.has(queued.file)
								? 'motion-safe:animate-pulse'
								: ''}"
						></div>
					{/if}
					<!-- On a disc so the clock reads over any photo now that the
					     thumbnail is only lightly frosted. bg-white is the dark card
					     in the dark theme, so one disc serves both. -->
					<div class="absolute inset-0 flex items-center justify-center">
						<svg
							class="h-6 w-6 rounded-full bg-white/90 p-0.5 text-mochi-pink shadow-sm"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							viewBox="0 0 24 24"
							aria-hidden="true"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
							/>
						</svg>
					</div>
				</div>
				<button
					onclick={() => removeQueued(queued.file)}
					class="absolute -top-2 -right-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-white/90 text-mochi-pink opacity-0 shadow-md backdrop-blur-sm transition-all group-hover:opacity-100 hover:scale-110 hover:bg-white hover:text-red-500 focus-visible:opacity-100"
					title="Remove file"
					aria-label="Remove {queued.file.name}"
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
		{#if queuedFiles.length > QUEUE_VISIBLE}
			<div
				class="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl border border-dashed border-pink-200 bg-mochi-petal text-sm font-black text-mochi-pink/80"
				title="{queuedFiles.length - QUEUE_VISIBLE} more waiting for the next batch"
			>
				+{queuedFiles.length - QUEUE_VISIBLE}
			</div>
		{/if}

		<!-- Add more -->
		<label
			for="file-input"
			class="flex h-16 w-16 flex-shrink-0 cursor-pointer items-center justify-center rounded-2xl border-2 border-dashed border-pink-200 bg-mochi-petal text-mochi-pink/70 transition-all hover:scale-105 hover:border-mochi-pink hover:text-mochi-pink"
			aria-label="Add more images"
		>
			<svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5">
				<path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
			</svg>
		</label>

		<div class="absolute right-8 bottom-0 left-8">
			<div
				class="h-[1px] w-full bg-gradient-to-r from-transparent via-cocoa-milk/15 to-transparent"
			></div>
			<div
				class="h-[1px] w-full bg-gradient-to-r from-transparent via-white/60 to-transparent"
			></div>
		</div>
	</div>
	<!-- Empty state -->
	<label
		for="file-input"
		class="drop-zone group m-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-pink-200 px-6 py-10 text-center transition-all hover:border-mochi-pink hover:bg-mochi-petal sm:m-6"
		class:is-dragging={isDragging}
		class:hidden={selectedFiles.length > 0 || queuedFiles.length > 0}
	>
		<div
			class="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-mochi-strawberry transition-transform duration-200 group-hover:scale-105"
		>
			<svg
				class="h-6 w-6 text-mochi-pink/70"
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
		<p class="text-sm font-semibold text-cocoa-ink">
			<!-- Nothing to drag on a touch screen. -->
			<span class="pointer-coarse:hidden"
				>Drop images here or <span class="text-mochi-pink">browse</span></span
			>
			<span class="hidden text-mochi-pink pointer-coarse:inline">Choose images</span>
		</p>
		<p class="text-xs text-cocoa-deep/60">
			{types} · max {batchLimit} files per batch, {maxFileSizeMb}MB each
		</p>
		<p class="text-xs text-cocoa-deep/60">Uploads start as soon as you add files</p>
	</label>

	<!-- Blocked cards: files we accepted but cannot convert on this plan. Rendered
         outside the staging tray because they are not staged. Two kinds, kept
         apart because only one has a fix: over this tier's limit but within
         75MB (a Day Pass or a paid plan takes it), and over 75MB (nothing does,
         so the row says so and offers no route; selling a pass against it was
         a false promise). Three or more in-band files collapse to one line. -->
	{#snippet blockedThumb(blocked: BlockedFile)}
		<div
			class="ph-no-capture h-10 w-10 flex-shrink-0 overflow-hidden rounded-xl border border-red-200 bg-white p-0.5"
		>
			{#if blocked.thumbnailUrl}
				<img
					src={blocked.thumbnailUrl}
					alt={blocked.file.name}
					width="40"
					height="40"
					draggable="false"
					class="h-full w-full rounded-lg object-cover opacity-60"
					onerror={() => {
						releaseImagePreview(blocked.file);
						blocked.thumbnailUrl = undefined;
					}}
				/>
			{:else}
				<div
					class="flex h-full w-full items-center justify-center rounded-lg text-[7px] font-bold tracking-wide text-mochi-cherry uppercase {previewInFlight.has(
						blocked.file
					)
						? 'motion-safe:animate-pulse'
						: ''}"
				>
					{blocked.file.name.split('.').pop()}
				</div>
			{/if}
		</div>
	{/snippet}
	{#snippet removeBlocked(files: File[], label: string)}
		<button
			onclick={() => removeOversized(files)}
			class="flex h-6 w-6 flex-shrink-0 cursor-pointer items-center justify-center rounded-full text-red-400 transition-colors hover:bg-white hover:text-red-600"
			aria-label={label}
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
	{/snippet}
	<!-- The batch-cap box's route for a guest or free account, by drop size
	     (see capRoute). Links rather than buttons: Convert is the box's only
	     primary action. -->
	{#snippet capRouteBlock(n: number)}
		{@const route = capRoute(n)}
		{@const primary =
			'cursor-pointer text-left text-xs font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot'}
		{@const arrow = ' ›'}
		{@const link =
			'cursor-pointer text-left text-xs font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot'}
		{@const facts = 'text-xs font-medium text-cocoa-deep/70'}
		{@const freshFree =
			limitTier === 'free' ? ` When it ends, your free ${FREE_PLAN_QUOTA} starts fresh.` : ''}
		{@const noSignup = limitTier === 'guest' ? 'No signup needed. ' : ''}
		{#if route === 'pass_batches' && dayPassOffered}
			<p class="mt-1 text-xs font-bold text-cocoa-deep">
				Your {n} files fit in a Day Pass: {DAY_PASS_OPS} uploads today, {BATCH_LIMIT_PAID} at a time.
			</p>
		{:else if route === 'pass_plus'}
			<p class="mt-1 text-xs font-bold text-cocoa-deep">
				Your {n} files fit in a Day Pass+: {DAY_PASS_PLUS_OPS} uploads today, {BATCH_LIMIT_PAID} at a
				time.
			</p>
		{:else if route === 'pass_max'}
			<p class="mt-1 text-xs font-bold text-cocoa-deep">
				{#if n > DAY_PASS_MAX_OPS}
					A Day Pass Max covers {DAY_PASS_MAX_OPS.toLocaleString('en-US')} of your {n.toLocaleString(
						'en-US'
					)} files today, {BATCH_LIMIT_PAID} at a time.
				{:else}
					Your {n} files fit in a Day Pass Max: {DAY_PASS_MAX_OPS.toLocaleString('en-US')} uploads today,
					{BATCH_LIMIT_PAID} at a time.
				{/if}
			</p>
		{:else if route === 'seller'}
			<p class="mt-1 text-xs font-bold text-cocoa-deep">
				{n} files is more than a Day Pass covers ({DAY_PASS_OPS} in 24 hours). Seller converts {SELLER_OPS}
				a month, {BATCH_LIMIT_PAID} at a time.
			</p>
		{:else if route === 'pro'}
			<p class="mt-1 text-xs font-bold text-cocoa-deep">
				{n} files is more than Seller's {SELLER_OPS} a month. Pro converts {PRO_OPS.toLocaleString(
					'en-US'
				)}
				a month, {BATCH_LIMIT_PAID} at a time.
			</p>
		{:else if route === 'growth'}
			<p class="mt-1 text-xs font-bold text-cocoa-deep">
				{n.toLocaleString('en-US')} files is more than Pro's {PRO_OPS.toLocaleString('en-US')} a month.
				Growth converts {GROWTH_OPS.toLocaleString('en-US')} a month, {BATCH_LIMIT_PAID} at a time.
			</p>
		{/if}
		<div class="mt-1.5 flex flex-col items-start gap-1 sm:max-w-sm">
			{#if route === 'pass_one_batch' || route === 'pass_batches' || route === 'pass_plus' || route === 'pass_max'}
				{#if dayPassOffered}
					{@const pass = passOffer(n)}
					<DayPassButton
						prewarm
						onPaid={handleDayPassPaid}
						trigger="batch_cap_banner"
						source="batch_cap_box"
						tier={pass.tier}
						properties={{
							files_dropped: n,
							plan_offered: passPlanOffered(pass.tier)
						}}
						class={primary}
					>
						{route === 'pass_one_batch'
							? `Day Pass (${dayPassPrice}): all ${n} in one batch`
							: `Convert ${n > pass.ops ? `${pass.ops.toLocaleString('en-US')} of them` : `all ${n}`} with a ${pass.name} (${pass.price})`}{arrow}
					</DayPassButton>
					<p class={facts}>
						{route === 'pass_one_batch'
							? `${noSignup}${DAY_PASS_OPS} uploads today, ${BATCH_LIMIT_PAID} at a time, files up to ${paidFileSizeMb}MB.${freshFree}`
							: `${noSignup}Lasts 24 hours; files up to ${paidFileSizeMb}MB.${freshFree}`}
						{#if upiOffered}Pay by UPI or card.{/if}
					</p>
					{#if route === 'pass_batches' || route === 'pass_plus'}
						<a
							href="/pricing"
							target={pricingTarget}
							onclick={() => posthog.capture('upgrade_cta_clicked', capClick(n, 'seller'))}
							class={link}
						>
							Converting this many every month? Seller is {SELLER_OPS} a month, {BATCH_LIMIT_PAID} at
							a time.
						</a>
					{:else if route === 'pass_max'}
						<!-- Past Seller's month, so the monthly alternative is Pro, or Growth
						     past Pro's. -->
						{@const monthly =
							n > PRO_OPS
								? { plan: 'growth', name: 'Growth', ops: GROWTH_OPS }
								: { plan: 'pro', name: 'Pro', ops: PRO_OPS }}
						<a
							href="/pricing"
							target={pricingTarget}
							onclick={() => posthog.capture('upgrade_cta_clicked', capClick(n, monthly.plan))}
							class={link}
						>
							Converting this many every month? {monthly.name} is {monthly.ops.toLocaleString('en-US')}
							a month, {BATCH_LIMIT_PAID} at a time.
						</a>
					{/if}
				{:else}
					<a
						href="/pricing"
						target={pricingTarget}
						onclick={() => posthog.capture('upgrade_cta_clicked', capClick(n, 'seller'))}
						class={primary}
					>
						Upgrade from {cheapestPlanPrice}/mo for {BATCH_LIMIT_PAID} at a time{arrow}
					</a>
				{/if}
				{#if limitTier === 'guest'}
					<GoogleSignupInline
						next={dayPassReturnTo}
						newTab={registerInNewTab}
						trigger="batch_cap_banner"
						source="batch_cap_box"
						heading={`Or sign up free: ${FREE_PLAN_QUOTA} uploads a month, ${BATCH_LIMIT_STANDARD} at a time`}
						emailHref={registerHref}
						onEmailClick={() => posthog.capture('signup_cta_clicked', capClick(n, 'signup'))}
					/>
				{/if}
			{:else}
				{@const offer =
					route === 'seller'
						? { name: 'Seller', price: cheapestPlanPrice, ops: SELLER_OPS }
						: route === 'pro'
							? { name: 'Pro', price: proPlanPrice, ops: PRO_OPS }
							: { name: 'Growth', price: growthPlanPrice, ops: GROWTH_OPS }}
				<a
					href="/pricing"
					target={pricingTarget}
					onclick={() => posthog.capture('upgrade_cta_clicked', capClick(n, route))}
					class={primary}
				>
					{offer.name} ({offer.price}/mo): {offer.ops.toLocaleString('en-US')} a month{arrow}
				</a>
				<p class={facts}>Files up to {paidFileSizeMb}MB.</p>
			{/if}
		</div>
	{/snippet}

	{#snippet sizeRoute()}
		{#if sizeRouteOffered}
			<DayPassButton
				prewarm
				onPaid={handleDayPassPaid}
				trigger="file_size_card"
				source="size_row"
				tier={sizePass.tier}
				class="underline underline-offset-2 hover:text-red-900"
			>
				{sizePass.name} ({sizePass.price}): files up to {paidFileSizeMb}MB
			</DayPassButton>
		{:else}
			<a
				href="/pricing"
				target={pricingTarget}
				onclick={() =>
					posthog.capture('upgrade_cta_clicked', { trigger: 'file_size_card', source: 'size_row' })}
				class="underline underline-offset-2 hover:text-red-900"
			>
				Seller and Pro: {paidFileSizeMb}MB files
			</a>
		{/if}
	{/snippet}
	{#if hasOversized}
		<div class="flex flex-col gap-2 px-4 sm:px-6 {stagedCount === 0 ? 'pt-4' : 'pt-3'}">
			{#if inBandFiles.length >= 3}
				<div
					class="flex items-center gap-3 rounded-2xl border border-red-100 bg-red-50 px-3 py-2.5"
				>
					{@render blockedThumb(inBandFiles[0])}
					<div class="min-w-0 flex-1 text-xs font-bold text-red-700">
						{inBandFiles.length} files are over the {maxFileSizeMb}MB free limit ({inBandFiles.length > 4
							? `up to ${sizeMb(Math.max(...inBandFiles.map((b) => b.size)))}`
							: inBandFiles.map((b) => sizeMb(b.size)).join(', ')}).
						{@render sizeRoute()}
						<LimitsWhy errorKey="file_too_large" surface="file_size_card" class="ml-1.5" />
					</div>
					{@render removeBlocked(
						inBandFiles.map((b) => b.file),
						`Remove the ${inBandFiles.length} files over ${maxFileSizeMb}MB`
					)}
				</div>
			{:else}
				{#each inBandFiles as blocked (blocked.file.name + blocked.file.size)}
					<div
						class="ph-no-capture flex items-center gap-3 rounded-2xl border border-red-100 bg-red-50 px-3 py-2.5"
					>
						{@render blockedThumb(blocked)}
						<div class="min-w-0 flex-1">
							<p class="truncate text-xs font-bold text-cocoa-ink">{blocked.file.name}</p>
							<div class="mt-0.5 text-xs font-bold text-red-700">
								Over the {maxFileSizeMb}MB free limit ({sizeMb(blocked.size)}).
								{@render sizeRoute()}
								<LimitsWhy errorKey="file_too_large" surface="file_size_card" class="ml-1.5" />
							</div>
						</div>
						{@render removeBlocked([blocked.file], `Remove ${blocked.file.name}`)}
					</div>
				{/each}
			{/if}
			{#each overMaxFiles.slice(0, OVER_MAX_ROWS) as blocked (blocked.file.name + blocked.file.size)}
				<div
					class="ph-no-capture flex items-center gap-3 rounded-2xl border border-red-100 bg-red-50 px-3 py-2.5"
				>
					{@render blockedThumb(blocked)}
					<div class="min-w-0 flex-1">
						<p class="truncate text-xs font-bold text-cocoa-ink">{blocked.file.name}</p>
						<div class="mt-0.5 text-xs font-bold text-red-700">
							This file is {sizeMb(blocked.size)}. No plan takes files over {paidFileSizeMb}MB;
							resize or compress it on your computer first.
							<LimitsWhy errorKey="file_too_large" surface="file_size_card" class="ml-1.5" />
						</div>
					</div>
					{@render removeBlocked([blocked.file], `Remove ${blocked.file.name}`)}
				</div>
			{/each}
			{#if overMaxFiles.length > OVER_MAX_ROWS}
				<p class="px-1 text-xs font-bold text-red-700">
					{overMaxFiles.length - OVER_MAX_ROWS} more {overMaxFiles.length - OVER_MAX_ROWS === 1
						? 'file is'
						: 'files are'} over {paidFileSizeMb}MB.
				</p>
			{/if}
			{#if sizeRouteOffered}
				<!-- Once under the rows, not per row: what the pass is, then the
                     subscription for anyone who will hit this every month. -->
				<p class="px-1 pb-3 text-xs font-medium text-cocoa-deep/70">
					{limitTier === 'guest'
						? 'The Day Pass needs no signup.'
						: `When the Day Pass ends, your free ${FREE_PLAN_QUOTA} starts fresh.`}
					Or
					<a
						href="/pricing"
						target={pricingTarget}
						onclick={() =>
							posthog.capture('upgrade_cta_clicked', {
								trigger: 'file_size_card',
								source: 'size_row'
							})}
						class="font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
						>Seller and Pro: {paidFileSizeMb}MB files every month.</a
					>
				</p>
			{/if}
		</div>
	{/if}

	<!-- Toggles -->
	{#if (showExifOption || showSmartMode || showResizeOption || (showLosslessOption && losslessApplies)) && selectedFiles.length > 0}
		<div class="flex flex-wrap gap-x-6 gap-y-3 px-4 pt-3 pb-3 sm:px-6">
			{#if showResizeOption}
				<label class="group flex cursor-pointer items-center gap-2.5 select-none">
					<input type="checkbox" bind:checked={resizeLongEdgeOn} class="sr-only" />
					<div
						class="relative h-5 w-10 rounded-full transition-all duration-300 {resizeLongEdgeOn
							? 'bg-mochi-pink shadow-[0_0_0_1px_#F06292]'
							: 'bg-cocoa-milk/20 shadow-[inset_0_1px_3px_rgba(0,0,0,0.15),0_0_0_1px_rgba(135,95,66,0.25)]'}"
					>
						<div
							class="absolute top-[3px] left-[3px] h-3.5 w-3.5 rounded-full bg-white shadow-md transition-transform duration-300 {resizeLongEdgeOn
								? 'translate-x-5'
								: ''}"
						></div>
					</div>
					<span
						class="text-xs font-semibold text-cocoa-deep transition-colors group-hover:text-cocoa-ink"
						>{resizeLabel}</span
					>
				</label>
			{/if}
			{#if showExifOption}
				<label class="group flex cursor-pointer items-center gap-2.5 select-none">
					<input type="checkbox" bind:checked={stripExif} class="sr-only" />
					<div
						class="relative h-5 w-10 rounded-full transition-all duration-300 {stripExif
							? 'bg-mochi-pink shadow-[0_0_0_1px_#F06292]'
							: 'bg-cocoa-milk/20 shadow-[inset_0_1px_3px_rgba(0,0,0,0.15),0_0_0_1px_rgba(135,95,66,0.25)]'}"
					>
						<div
							class="absolute top-[3px] left-[3px] h-3.5 w-3.5 rounded-full bg-white shadow-md transition-transform duration-300 {stripExif
								? 'translate-x-5'
								: ''}"
						></div>
					</div>
					<span
						class="text-xs font-semibold text-cocoa-deep transition-colors group-hover:text-cocoa-ink"
						>Strip EXIF</span
					>
				</label>
			{/if}
			{#if showLosslessOption && losslessApplies}
				<label class="group flex cursor-pointer items-center gap-2.5 select-none">
					<input type="checkbox" bind:checked={lossless} class="sr-only" />
					<div
						class="relative h-5 w-10 rounded-full transition-all duration-300 {lossless
							? 'bg-mochi-pink shadow-[0_0_0_1px_#F06292]'
							: 'bg-cocoa-milk/20 shadow-[inset_0_1px_3px_rgba(0,0,0,0.15),0_0_0_1px_rgba(135,95,66,0.25)]'}"
					>
						<div
							class="absolute top-[3px] left-[3px] h-3.5 w-3.5 rounded-full bg-white shadow-md transition-transform duration-300 {lossless
								? 'translate-x-5'
								: ''}"
						></div>
					</div>
					<span
						class="text-xs font-semibold text-cocoa-deep transition-colors group-hover:text-cocoa-ink"
						>Lossless</span
					>
				</label>
			{/if}
			{#if showSmartMode}
				<label class="group flex cursor-pointer items-center gap-2.5 select-none">
					<input type="checkbox" bind:checked={smartCompress} class="sr-only" />
					<div
						class="relative h-5 w-10 rounded-full transition-all duration-300 {smartCompress
							? 'bg-matcha-leaf shadow-[0_0_0_1px_#66BB6A]'
							: 'bg-cocoa-milk/20 shadow-[inset_0_1px_3px_rgba(0,0,0,0.15),0_0_0_1px_rgba(135,95,66,0.25)]'}"
					>
						<div
							class="absolute top-[3px] left-[3px] h-3.5 w-3.5 rounded-full bg-white shadow-md transition-transform duration-300 {smartCompress
								? 'translate-x-5'
								: ''}"
						></div>
					</div>
					<span
						class="text-xs font-semibold text-cocoa-deep transition-colors group-hover:text-cocoa-ink"
						>{smartModeLabel}</span
					>
				</label>
			{/if}
		</div>
	{/if}

	<!-- After a signup or a pass unlocks the queue in this tab (Change 4 of the
         queue handoff). Gives way to the run's own success message. -->
	{#if unlockNote && !successMessage}
		<div
			class="mx-4 mb-3 flex items-center gap-2 rounded-2xl border border-green-100 bg-matcha-cream px-4 py-3 text-xs font-bold text-matcha-ink sm:mx-6"
			role="status"
		>
			<!-- A pass that just went through celebrates; a signup keeps it plain. -->
			{#if unlockNote.startsWith('Day Pass')}
				<LazyMochi pose="celebrate" size={32} class="-my-1" />
			{/if}
			<span>{unlockNote}</span>
		</div>
	{/if}

	<!-- Success is orthogonal to the banner chain: it only exists after a run,
         when every ingest-time condition has already been cleared. -->
	{#if successMessage}
		<div
			class="mx-4 mb-3 flex items-start gap-2 rounded-2xl border border-green-100 bg-matcha-cream px-4 py-3 sm:mx-6"
		>
			{#if resultPose}
				<!-- Centred, unlike the check below it: the box is nearly always two
				     lines, and a mochi as tall as both looks adrift on the first. -->
				<LazyMochi pose={resultPose} size={32} class="self-center" />
			{:else}
				<svg
					class="mt-0.5 h-4 w-4 flex-shrink-0 text-matcha-leaf"
					fill="currentColor"
					viewBox="0 0 20 20"
				>
					<path
						fill-rule="evenodd"
						d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
						clip-rule="evenodd"
					/>
				</svg>
			{/if}
			<div class="flex flex-col gap-1">
				<!-- A missed size limit leads: "Squished 2 MB ..." above it would read
				     as success to a visitor whose form is about to reject the file. -->
				{#each targetResults.filter((r) => r.bytes > r.ceiling) as r, i (i)}
					<p class="text-xs font-bold text-matcha-ink">{targetLine(r)}</p>
				{/each}
				<p class="text-xs font-bold text-matcha-ink">{successMessage}</p>
				{#each enlargeResults as line, i (i)}
					<p class="text-xs text-matcha-ink">{line}</p>
				{/each}
				{#each targetResults.filter((r) => r.bytes <= r.ceiling) as r, i (i)}
					<p class="text-xs text-matcha-ink">{targetLine(r)}</p>
				{/each}
				{#if lastDownload}
					<p class="text-xs text-matcha-ink">
						<span class="font-bold break-all">{lastDownload.name}</span>
						{waitsForTap(lastDownload.blob.type)
							? 'is ready.'
							: "has been downloaded. Can't find it?"}
						<button
							type="button"
							onclick={downloadAgain}
							class="font-bold underline underline-offset-2 hover:text-[#1B5E20]"
						>
							{waitsForTap(lastDownload.blob.type) ? 'Save file' : 'Download again'}
						</button>
					</p>
				{/if}
				{#if quotaExhausted}
					<UploadHelpLink
						errorKey="quota_exhausted"
						surface="rate_limit_notice"
						label="What does this mean?"
						class="self-start text-matcha-ink"
					/>
				{/if}
			</div>
		</div>
	{/if}

	{#if notHeld > 0}
		<p class="mx-4 mb-3 text-xs font-bold text-cocoa-deep sm:mx-6" role="status">
			This page holds {QUEUE_HOLD_LIMIT.toLocaleString('en-US')} waiting files at a time, so {notHeld.toLocaleString(
				'en-US'
			)}
			{notHeld === 1 ? 'was' : 'were'} not added. Add {notHeld === 1 ? 'it' : 'them'} again once these are
			done.
		</p>
	{/if}

	<!-- Shared by the wall card and the banner slot: the visitor did nothing
	     wrong, so a sheepish mochi rather than a warning icon. The batch-cap
	     notice keeps the icon. -->
	{#snippet limitIcon()}
		{#if activeBanner?.kind === 'allowance'}
			<LazyMochi pose="sheepish" size={28} class="-my-0.5" />
		{:else}
			<svg class="mt-0.5 h-4 w-4 shrink-0 text-[#F57C00]" fill="currentColor" viewBox="0 0 20 20">
				<path
					fill-rule="evenodd"
					d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
					clip-rule="evenodd"
				/>
			</svg>
		{/if}
	{/snippet}

	<!-- Single banner slot. Exactly one of these renders (see activeBanner):
         error > allowance > batch-cap > limits-ok. A trimmed batch is a
         notice, not a failure, so only 'error' gets the red treatment. -->
	{#if wallCard}
		{@const pass = passOffer(filesLeft)}
		<!-- One main action, one quieter alternative. The pass is the only thing
		     that converts these files today, so it gets the card's one filled
		     button; signing up (or Seller) follows below the divider. -->
		<div
			class="mx-4 mb-4 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-4 sm:mx-6 sm:mb-6 sm:px-5"
		>
			<div class="flex items-start gap-2">
				{@render limitIcon()}
				<p class="text-sm font-bold text-cocoa-deep">
					{#if doneThisVisit > 0}
						{doneThisVisit} done, {filesLeft} to go.
					{:else if filesLeft === 1}
						Your image is ready.
					{:else}
						Your {filesLeft.toLocaleString('en-US')} images are ready.
					{/if}
					<span class="font-medium">
						{#if limitTier === 'day'}
							Your Day Pass has used its {allowanceTotal} uploads.
						{:else}
							You've used your {allowanceTotal} free uploads this month.
						{/if}
					</span>
				</p>
			</div>

			<DayPassButton
				prewarm
				onPaid={handleDayPassPaid}
				trigger="token_wall_banner"
				source="allowance_box"
				tier={pass.tier}
				class="mt-3 w-full rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-4 py-3.5 text-base font-bold text-balance text-white shadow-[0_4px_16px_rgba(240,98,146,0.35)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(240,98,146,0.5)]"
			>
				Convert {filesLeft > pass.ops
					? `${pass.ops.toLocaleString('en-US')} of them`
					: filesLeft === 1
						? 'it'
						: filesLeft === 2
							? 'both'
							: `all ${filesLeft.toLocaleString('en-US')}`} now: {pass.name}
				{pass.price}
			</DayPassButton>
			<p class="mt-2 text-center text-xs font-medium text-balance text-cocoa-deep/70">
				{pass.ops.toLocaleString('en-US')} uploads today. {#if upiOffered}Pay by UPI or card.{/if} One-time payment, {limitTier ===
				'guest'
					? 'no signup needed'
					: 'no subscription'}.
			</p>

			{#if limitTier === 'guest'}
				<div class="mt-4 mb-3 flex items-center gap-3">
					<span class="h-px flex-1 bg-cocoa-milk/20"></span>
					<p class="text-center text-xs font-bold text-balance text-cocoa-deep">
						or sign up free: {FREE_PLAN_QUOTA} uploads a month{filesLeft > BATCH_LIMIT_STANDARD
							? `, ${BATCH_LIMIT_STANDARD} at a time`
							: ''}
					</p>
					<span class="h-px flex-1 bg-cocoa-milk/20"></span>
				</div>
				<GoogleSignupInline
					centered
					next={dayPassReturnTo}
					newTab={registerInNewTab}
					trigger="token_wall_banner"
					source="allowance_box"
					emailHref={registerHref}
					onEmailClick={() =>
						posthog.capture('signup_cta_clicked', {
							trigger: 'token_wall_banner',
							source: 'allowance_box'
						})}
				/>
			{:else}
				<p class="mt-3 text-center text-xs">
					<a
						href="/pricing"
						target={pricingTarget}
						onclick={() =>
							posthog.capture('upgrade_cta_clicked', {
								trigger: 'token_wall_banner',
								source: 'allowance_box'
							})}
						class="font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
					>
						{limitTier === 'free'
							? `Or Seller: ${SELLER_OPS} a month, ${BATCH_LIMIT_PAID} per batch, ${paidFileSizeMb}MB files`
							: `For regular volume, Seller is ${SELLER_OPS} a month`}
					</a>
				</p>
			{/if}

			<div
				class="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-xs font-medium text-cocoa-deep/70"
			>
				<span>
					{#if limitTier === 'guest'}
						Free uploads reset monthly.
					{:else if limitTier === 'free'}
						Your free {FREE_PLAN_QUOTA} starts fresh after the pass.
					{:else}
						Your free {FREE_PLAN_QUOTA} starts fresh when this pass ends.
					{/if}
				</span>
				<LimitsWhy
					errorKey="quota_exhausted"
					surface="token_wall_banner"
					class="text-cocoa-latte"
				/>
			</div>
		</div>
	{:else if activeBanner}
		<div
			class="mx-4 flex items-start gap-2 rounded-2xl border px-4 py-3 sm:mx-6 {showSubmitBlock
				? 'mb-3'
				: 'mb-4 sm:mb-6'} {activeBanner.kind === 'error'
				? 'border-red-100 bg-red-50'
				: activeBanner.kind === 'limits-ok'
					? 'border-green-100 bg-matcha-cream'
					: 'border-amber-100 bg-amber-50'}"
		>
			{#if activeBanner.kind === 'error'}
				<!-- The red banner and its text carry the error; the dizzy mochi only
				     sets the tone, in the icon's slot. -->
				<LazyMochi pose="dizzy" size={28} class="-my-0.5" />
			{:else if activeBanner.kind === 'limits-ok'}
				<svg
					class="mt-0.5 h-4 w-4 shrink-0 text-matcha-leaf"
					fill="currentColor"
					viewBox="0 0 20 20"
				>
					<path
						fill-rule="evenodd"
						d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
						clip-rule="evenodd"
					/>
				</svg>
			{:else}
				{@render limitIcon()}
			{/if}

			<div class="flex flex-col gap-1">
				{#if activeBanner.kind === 'limits-ok'}
					<!-- The all-clear doubles as the caps reminder: the allowance the
                         run will draw from, then the two ceilings it must fit inside.
                         Stating them here, while files are staged, is what stops the
                         batch cap from being discovered by hitting it. -->
					{#if limitTier === 'guest'}
						<!-- The pill above already gives the total; this says what the batch
						     does to it. -->
						<p class="text-xs font-bold text-matcha-ink">
							This batch uses {stagedCount} of your {monthlyUploadsRemaining} remaining upload{monthlyUploadsRemaining !==
							1
								? 's'
								: ''} this month.
						</p>
						<p class="text-xs font-medium text-matcha-ink/80">
							Up to {batchLimit} files per batch, {maxFileSizeMb}MB each.
						</p>
					{:else}
						<p class="text-xs font-bold text-matcha-ink">
							{Math.max(0, monthlyUploadsRemaining - stagedCount)} uploads left
							{limitTier === 'day' ? 'on your Day Pass' : 'this month'} after this batch.
						</p>
						<p class="text-xs font-medium text-matcha-ink/80">
							Up to {batchLimit} files per batch, {maxFileSizeMb}MB each.
						</p>
					{/if}
				{:else if activeBanner.kind === 'batch-cap'}
					<!-- What happened, the route that fixes it, one line of facts about
                         that route, the secondary route, the fallback (content-ops
                         handoff 2026-10-20-uploader-limit-messages). It opens on the
                         count rather than the restriction: the first draft led with
                         "3 are also your uploads for this month", which a guest read
                         as "3 is all you get" before learning an account gives 25.

                         Only a paid plan or a Day Pass raises the per-batch cap, so
                         signing up is offered for what it actually buys (the monthly
                         allowance), never as a way round the cap. Subscribers are
                         never offered a Day Pass. -->
					{@const k = stagedCount}
					{@const n = stagedCount + queuedFiles.length}
					<!-- Content-ops handoff 2026-10-23-batch-queue-messages, Changes 1
					     and 3 (the arm that won `batch-queue`). Before
					     anything has converted, Convert is the only primary action,
					     so routes are links here; after a batch the line counts
					     what is done and what is left. -->
					{@const q = queuedFiles.length}
					{@const afterBatch = doneThisVisit > 0 && limitTier !== 'day' && userTier !== 'pro'}
					<p class="text-xs font-bold text-cocoa-deep">
						{#if afterBatch}
							{doneThisVisit} done, {n} to go. The next {k}
							{k === 1 ? 'is' : 'are'} ready.
						{:else}
							{k} of your {n} files {k === 1 ? 'is' : 'are'} in this batch.
							{#if limitTier === 'guest'}
								Convert {k === 1 ? 'it' : 'these'} free now; the other {q} wait here for a free account
								or a Day Pass.
							{:else if limitTier === 'free'}
								The next {BATCH_LIMIT_STANDARD} line up after each one{#if hasCheckedTokens}; you have {monthlyUploadsRemaining}
									uploads left this month{/if}.
							{:else}
								The rest follow on their own, {BATCH_LIMIT_PAID} at a time.
							{/if}
						{/if}
					</p>
					{#if limitTier === 'guest' || limitTier === 'free'}
						{@render capRouteBlock(n)}
					{:else if limitTier === 'day' && hasCheckedTokens && n > monthlyUploadsRemaining}
						<p class="mt-1 text-xs font-medium text-cocoa-deep/70">
							More than your pass covers?
							<a
								href="/pricing"
								target={pricingTarget}
								onclick={() =>
									posthog.capture('upgrade_cta_clicked', {
										trigger: 'batch_cap_banner',
										source: 'batch_cap_box'
									})}
								class="font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
								>Seller is {SELLER_OPS} uploads a month.</a
							>
						</p>
					{/if}
					<LimitsWhy
						errorKey="batch_trimmed"
						surface="batch_cap_banner"
						label={`Why ${batchLimit} at a time?`}
						class="mt-1.5 self-start text-cocoa-latte"
					/>
				{:else if activeBanner.kind === 'allowance'}
					<!-- The monthly allowance (or the pass's 100) cannot cover what was
                         dropped. Same shape as the batch box. At zero nothing was
                         staged for conversion; above zero the tray was trimmed to what
                         the allowance covers (see processFiles), and the box says so.

                         Guests, free accounts and pass holders lead with the Day Pass,
                         the one route that converts today. Subscribers are never
                         offered one; their route is the next tier. -->
					{@const k = activeBanner.k}
					{@const n = activeBanner.n}
					{#if lastUploads}
						<p class="text-sm font-bold text-cocoa-deep">
							{k} of your {n} images {k === 1 ? 'is' : 'are'} ready.
							<span class="font-medium">
								{k === 1 ? "It's your last free upload" : "They're your last free uploads"} this month.
							</span>
						</p>
					{:else}
						<p class="text-xs font-bold text-cocoa-deep">
							{#if k === 0}
								{#if limitTier === 'guest'}
									You've used your {GUEST_QUOTA} free uploads for this month without an account. Nothing
									has been uploaded.
								{:else if limitTier === 'free'}
									{#if doneThisVisit > 0 && filesLeft > 0}
										{doneThisVisit} done, {filesLeft} to go. You've used your {allowanceTotal} free uploads
										for this month.
									{:else}
										You've used your {allowanceTotal} free uploads for this month. Nothing has been uploaded.
									{/if}
								{:else if limitTier === 'day'}
									Your Day Pass has used its {allowanceTotal} uploads.
								{:else if nextTier}
									You've used this month's {allowanceTotal.toLocaleString('en-US')} uploads. {nextTier.name}
									is {nextTier.ops.toLocaleString('en-US')} a month.
								{:else}
									You've used this month's {allowanceTotal.toLocaleString('en-US')} uploads; the allowance
									resets on your billing date.
								{/if}
							{:else}
								{k} of your {n} files {k === 1 ? 'is' : 'are'} in this batch;
								{#if limitTier === 'guest'}
									{k === 1 ? "it's your last free upload" : "they're your last free uploads"} this month
									without an account.
								{:else if limitTier === 'free'}
									{k === 1 ? "it's your last free upload" : "they're your last free uploads"} this month.
								{:else if limitTier === 'day'}
									{k === 1
										? "it's the last upload on your Day Pass."
										: "they're the last uploads on your Day Pass."}
								{:else}
									{k === 1
										? "it's your last upload this month."
										: "they're your last uploads this month."}
									{#if nextTier}
										{nextTier.name} is {nextTier.ops.toLocaleString('en-US')} a month.
									{/if}
								{/if}
							{/if}
						</p>

						<div class="mt-1.5 flex flex-wrap items-start gap-x-3 gap-y-2">
							{#if allowanceDayPass}
								<DayPassButton
									prewarm
									onPaid={handleDayPassPaid}
									trigger="token_wall_banner"
									source="allowance_box"
									class="rounded-full bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-3.5 py-1.5 text-xs font-black text-white shadow-[0_2px_8px_rgba(240,98,146,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(240,98,146,0.5)]"
								>
									{limitTier === 'guest'
										? `Day Pass (${dayPassPrice}): ${DAY_PASS_OPS} uploads today, no signup needed`
										: limitTier === 'free'
											? `Day Pass (${dayPassPrice}): ${DAY_PASS_OPS} uploads today, then your free ${FREE_PLAN_QUOTA} starts fresh`
											: `New Day Pass (${dayPassPrice}): another ${DAY_PASS_OPS} uploads today`}
								</DayPassButton>
							{/if}
							{#if limitTier === 'guest'}
								<GoogleSignupInline
									next={dayPassReturnTo}
									newTab={registerInNewTab}
									trigger="token_wall_banner"
									source="allowance_box"
									heading={`Or sign up free: ${FREE_PLAN_QUOTA} uploads a month`}
									emailHref={registerHref}
									onEmailClick={() =>
										posthog.capture('signup_cta_clicked', {
											trigger: 'token_wall_banner',
											source: 'allowance_box'
										})}
								/>
							{:else if limitTier !== 'growth'}
								<a
									href="/pricing"
									target={pricingTarget}
									onclick={() =>
										posthog.capture('upgrade_cta_clicked', {
											trigger: 'token_wall_banner',
											source: 'allowance_box'
										})}
									class="py-1.5 text-xs font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
								>
									{limitTier === 'free'
										? `Or Seller: ${SELLER_OPS} a month, ${BATCH_LIMIT_PAID} per batch, ${paidFileSizeMb}MB files.`
										: limitTier === 'day'
											? `For regular volume, Seller is ${SELLER_OPS} a month.`
											: 'Compare plans'}
								</a>
							{/if}
						</div>
						{#if limitTier === 'day' && k === 0}
							<p class="mt-1 text-xs font-medium text-cocoa-deep/70">
								Or your free {FREE_PLAN_QUOTA} starts fresh when this pass ends.
							</p>
						{:else if k === 0 && limitTier === 'guest'}
							<p class="mt-1 text-xs font-medium text-cocoa-deep/70">
								Or wait for the monthly reset.
							</p>
						{:else if k > 0}
							<p class="mt-1 text-xs font-medium text-cocoa-deep/70">
								{#if stagedCount > k}
									Or
									<button
										type="button"
										onclick={trimToAvailable}
										class="cursor-pointer font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
										>trim to {k} file{k !== 1 ? 's' : ''}</button
									>
									and convert {k === 1 ? 'it' : 'them'} now.
								{:else}
									Or convert {k === 1 ? 'this one' : `these ${k}`} now.
								{/if}
							</p>
						{/if}
						<LimitsWhy
							errorKey="quota_exhausted"
							surface="token_wall_banner"
							class="mt-1.5 self-start text-cocoa-latte"
						/>
					{/if}
				{:else}
					<p
						class="text-xs font-bold {activeBanner.kind === 'error'
							? 'text-red-700'
							: 'text-cocoa-deep'}"
					>
						{activeBanner.text}
					</p>
					<!-- The banner has no auto-dismiss: it stands until the next
                         action, so the link is still here when the reader comes
                         back from the guide. Shown only when something actually
                         failed - a duplicate-files notice has nothing to explain. -->
					{#if activeBanner.kind === 'error' && errorKey}
						<UploadHelpLink
							{errorKey}
							surface="manual_banner"
							decoder={errorKey === 'incomplete_image' ? errorDecoder : undefined}
							class="mt-1 self-start text-red-700"
						/>
					{/if}
				{/if}
			</div>
		</div>
	{/if}

	<!-- Also mounts on a tray of nothing-but-blocked files: that is precisely the
         state whose only way forward is the size upsell, and gating this block on
         selectedFiles alone used to make blockedByFileSize unreachable. -->
	{#if showSubmitBlock}
		<!-- Submit / CTA button. Absent when the tray holds only files over 75MB:
             no plan takes them, so there is no action to offer. -->
		<div class="px-4 pb-4 sm:px-6" class:hidden={(blockedByFileSize && inBandFiles.length === 0) || (wallCard && !isLoading)}>
			<button
				onclick={handleButtonClick}
				onpointerenter={warmIfSelling}
				onpointerdown={warmIfSelling}
				onfocus={warmIfSelling}
				disabled={isLoading}
				aria-disabled={isLoading}
				class="group flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-3.5 font-bold transition-all duration-300
                {shaking ? 'animate-shake' : ''}
                {isLoading
					? 'cursor-wait border border-mochi-pink/25 bg-mochi-blush text-cocoa-deep/80'
					: insufficientTokens || blockedByFileSize
						? 'cursor-pointer bg-gradient-to-br from-[#FFD54F] to-[#FFCA28] text-[#5D4037] shadow-[0_4px_16px_rgba(255,202,40,0.35)] hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(255,202,40,0.5)]'
						: stagedCount > 0
							? 'cursor-pointer bg-gradient-to-br from-mochi-pink-light to-mochi-pink text-white shadow-[0_4px_16px_rgba(240,98,146,0.35)] hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(240,98,146,0.5)]'
							: 'cursor-not-allowed border border-cocoa-milk/15 bg-white/40 text-cocoa-milk/60'}"
			>
				{#if isLoading}
					<!-- The mascot squishing in place of a spinner. Same for every run
					     shape: one file, a batch, or a queue refilling 25 at a time,
					     since all of them hold isLoading for the whole run. -->
					<LazyMochi pose="squish" size={28} />
					<span
						>{upscale ? 'Enlarging' : 'Converting'}
							{stagedCount} image{stagedCount !== 1 ? 's' : ''}{upscale ? '' : ` to ${outputLabel}`}…{#if queuedFiles.length > 0}
							({queuedFiles.length} queued){/if}</span
					>

					<!-- Active CTAs instead of a dead disabled state -->
				{:else if insufficientTokens}
					<svg
						class="h-4 w-4 transition-transform group-hover:scale-110"
						fill="currentColor"
						viewBox="0 0 20 20"
					>
						<path
							fill-rule="evenodd"
							d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
							clip-rule="evenodd"
						/>
					</svg>
					<!-- Mirrors the banner's primary action rather than competing with
                     it. It used to say "Unlock with Day Pass — $2" while the banner
                     underneath offered a free account, so the two loudest elements
                     on the card pushed different products at the same moment. -->
					<span>
						{allowanceDayPass
								? `Get a Day Pass to convert ${wallCount} image${wallCount !== 1 ? 's' : ''}`
								: !isAuthed
									? `Create free account to convert ${wallCount} image${wallCount !== 1 ? 's' : ''}`
									: 'See plans to continue'}
					</span>
				{:else if blockedByFileSize}
					<svg
						class="h-4 w-4 transition-transform group-hover:scale-110"
						fill="currentColor"
						viewBox="0 0 20 20"
					>
						<path
							fill-rule="evenodd"
							d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
							clip-rule="evenodd"
						/>
					</svg>
					<!-- Counts only the 20-75MB files: nothing unlocks one over 75MB. -->
					<span>
						{sizeRouteOffered
							? `Unlock ${
									inBandFiles.length === oversizedFiles.length
										? `${inBandFiles.length} file${inBandFiles.length !== 1 ? 's' : ''}`
										: `${inBandFiles.length} of ${oversizedFiles.length} files`
								} with a ${sizePass.name} (${sizePass.price}): files up to ${paidFileSizeMb}MB`
							: `Upgrade for ${paidFileSizeMb}MB files`}
					</span>
				{:else}
					<svg
						class="h-4 w-4 {stagedCount > 0 ? 'transition-transform group-hover:scale-110' : ''}"
						fill="currentColor"
						viewBox="0 0 20 20"
					>
						<path
							fill-rule="evenodd"
							d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z"
							clip-rule="evenodd"
						/>
					</svg>
					<!-- States the outcome and the format, and recounts live as
                     thumbnails are removed. Multi-file runs still arrive as a ZIP;
                     that is a delivery detail the success line covers, not
                     something the CTA needs to lead with. -->
					<span>{convertLabel}</span>
				{/if}
			</button>
			{#if buttonSellsDayPass && upiOffered && !isLoading}
				<p class="mt-2 text-center text-xs font-bold text-cocoa-deep/70">
					Pay by UPI or card. One-time payment, no subscription.
				</p>
			{/if}
			{#if lastUploads && !isLoading}
				{@const n = lastUploads.n}
				{@const pass = passOffer(n)}
				<div class="mt-4 mb-2 flex items-center gap-3">
					<span class="h-px flex-1 bg-cocoa-milk/20"></span>
					<p class="text-center text-xs font-bold text-balance text-cocoa-deep">
						to convert {n > pass.ops ? `${pass.ops.toLocaleString('en-US')} of them` : n === 2 ? 'both' : `all ${n}`} today
					</p>
					<span class="h-px flex-1 bg-cocoa-milk/20"></span>
				</div>
				<div class="flex flex-col items-center gap-1 text-center">
					<DayPassButton
						prewarm
						onPaid={handleDayPassPaid}
						trigger="token_wall_banner"
						source="allowance_box"
						tier={pass.tier}
						properties={{ uploads_left: lastUploads.k }}
						class="py-1 text-sm font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
					>
						{pass.name}
						{pass.price}: {pass.ops.toLocaleString('en-US')} uploads ›
					</DayPassButton>
					<p class="text-xs font-medium text-balance text-cocoa-deep/70">
						{#if upiOffered}Pay by UPI or card.{/if} One-time payment, {limitTier === 'guest'
							? 'no signup needed'
							: 'no subscription'}.
					</p>
					{#if limitTier === 'guest'}
						<p class="mt-2 text-xs font-bold text-balance text-cocoa-deep">
							or sign up free: {FREE_PLAN_QUOTA} uploads a month, {BATCH_LIMIT_STANDARD} at a time
						</p>
						<GoogleSignupInline
							centered
							next={dayPassReturnTo}
							newTab={registerInNewTab}
							trigger="token_wall_banner"
							source="allowance_box"
							emailHref={registerHref}
							onEmailClick={() =>
								posthog.capture('signup_cta_clicked', {
									trigger: 'token_wall_banner',
									source: 'allowance_box'
								})}
						/>
					{:else}
						<a
							href="/pricing"
							target={pricingTarget}
							onclick={() =>
								posthog.capture('upgrade_cta_clicked', {
									trigger: 'token_wall_banner',
									source: 'allowance_box'
								})}
							class="mt-1 text-xs font-bold text-mochi-pink underline underline-offset-2 hover:text-mochi-pink-hot"
						>
							Or Seller: {SELLER_OPS} a month, {BATCH_LIMIT_PAID} per batch, {paidFileSizeMb}MB files
						</a>
					{/if}
					<LimitsWhy
						errorKey="quota_exhausted"
						surface="token_wall_banner"
						class="mt-1 text-cocoa-latte"
					/>
				</div>
			{/if}
		</div>

		<!-- Footer tray -->
		<div>
			{#if isLoading && isRetrying}
				<div
					class="flex items-center gap-2 border-t border-amber-200/70 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 sm:px-6"
					role="status"
					aria-live="polite"
				>
					<LazyMochi pose="dizzy" size={24} />
					Unstable connection detected. Pausing and retrying…
				</div>
			{/if}
			{#if isLoading}
				<div class="relative h-1 overflow-hidden bg-pink-50">
					{#if processPhase === 'uploading'}
						<div
							class="h-full bg-gradient-to-r from-mochi-pink to-[#e040a0] shadow-[0_0_10px_rgba(240,98,146,0.5)] transition-all duration-300 ease-out"
							style="width: {uploadPercent}%"
						></div>
					{:else if processPhase === 'processing'}
						<div
							class="animate-shimmer absolute inset-0 bg-gradient-to-r from-matcha-green via-matcha-leaf to-matcha-green bg-[length:200%_100%] opacity-80"
						></div>
					{:else if processPhase === 'downloading'}
						<div
							class="h-full bg-gradient-to-r from-matcha-green to-matcha-leaf shadow-[0_0_10px_rgba(165,214,167,0.5)] transition-all duration-300 ease-out"
							style="width: {downloadPercent}%"
						></div>
					{/if}
				</div>
			{/if}
			<div
				class="flex items-center justify-between gap-3 border-t border-pink-50 bg-mochi-bg px-4 py-2.5 sm:px-6"
			>
				{#if showTypes && !hasOutputOverride}
					<div class="flex flex-wrap items-center gap-1.5">
						{#each formats as fmt}
							<button
								onclick={() => (imageType = fmt.value)}
								class="cursor-pointer rounded-full px-2.5 py-1 text-xs font-bold tracking-wide transition-all duration-200 {imageType ===
								fmt.value
									? 'bg-mochi-pink text-white shadow-sm'
									: 'border border-cocoa-milk/20 bg-white/50 text-cocoa-deep hover:bg-white/70 hover:text-mochi-pink'}"
							>
								{fmt.label}
							</button>
						{/each}
					</div>
				{:else}
					<span></span>
				{/if}

				<span class="flex-shrink-0 text-xs font-medium whitespace-nowrap text-cocoa-deep/70">
					{#if isLoading}
						{#if processPhase === 'uploading'}
							Uploading… ({uploadPercent}%)
						{:else if processPhase === 'processing'}
							<span class="animate-pulse">⬡</span> Processing…
						{:else if processPhase === 'downloading'}
							Saving…
						{/if}
						{#if fileProgress.length + queuedFiles.length >= NOTIFY_MIN_FILES}
							· <NotifyMeLink surface="manual" />
						{/if}
					{:else if stagedCount > 0 || queuedFiles.length > 0 || hasOversized}
						<!-- "in this batch", not "ready": nothing has been processed. -->
						{#if stagedCount > 0}
							{stagedCount} in this batch
						{/if}
						{#if queuedFiles.length > 0}
							{#if stagedCount > 0}·{/if}
							{queuedFiles.length.toLocaleString('en-US')} waiting
						{/if}
						{#if inBandFiles.length > 0}
							{#if stagedCount > 0 || queuedFiles.length > 0}·{/if}
							{inBandFiles.length} over {maxFileSizeMb}MB
						{/if}
						{#if overMaxFiles.length > 0}
							{#if stagedCount > 0 || queuedFiles.length > 0 || inBandFiles.length > 0}·{/if}
							{overMaxFiles.length} over {paidFileSizeMb}MB
						{/if}
						{#if stagedCount > 1 || hasOversized || queuedFiles.length > 0}
							· <button
								onclick={resetForm}
								class="cursor-pointer text-mochi-pink/70 transition-colors hover:text-mochi-pink"
								>clear all</button
							>
						{/if}
					{/if}
				</span>
			</div>
		</div>
	{/if}
</div>

{#if showUpgradeCta}
	<div
		use:portal
		class="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
		onclick={() => (showUpgradeCta = false)}
		onkeydown={(e) => e.key === 'Escape' && (showUpgradeCta = false)}
		role="dialog"
		aria-modal="true"
		tabindex="-1"
	>
		<div
			class="relative w-full max-w-sm rounded-3xl bg-white p-8 shadow-2xl"
			role="presentation"
			onclick={(e) => e.stopPropagation()}
		>
			<button
				onclick={() => (showUpgradeCta = false)}
				aria-label="Close"
				class="absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-cocoa-milk/50 transition-all hover:bg-mochi-blush hover:text-cocoa-milk"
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
			<div class="text-center">
				<div
					class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-mochi-rose"
				>
					<svg
						class="h-6 w-6 text-mochi-pink"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
						stroke-width="2"
					>
						<path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
					</svg>
				</div>
				{#if hasOversized}
					<h3 class="mb-2 text-lg font-bold text-cocoa-ink">File too large</h3>
					<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
						Your plan supports files up to {maxFileSizeMb}MB. Every paid plan handles up to {paidFileSizeMb}MB,
						from {cheapestPlanPrice}/mo, or a {sizePass.price}
						{sizePass.name} covers it for 24 hours.
					</p>
					<div class="flex flex-col gap-3">
						{#if dayPassOffered}
							<DayPassButton
								prewarm
								onPaid={handleDayPassPaid}
								trigger="upgrade_modal_file_size"
								tier={sizePass.tier}
								class="block w-full rounded-2xl bg-linear-to-br from-mochi-pink-light to-mochi-pink px-6 py-3 text-center text-sm font-black text-white shadow-[0_4px_16px_rgba(240,98,146,0.3)] transition-all hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(240,98,146,0.45)]"
							>
								{sizePass.name} ({sizePass.price}): files up to {paidFileSizeMb}MB
							</DayPassButton>
						{/if}
						<a
							href="/pricing"
							target={pricingTarget}
							class="block rounded-2xl {dayPassOffered
								? 'border border-cocoa-milk/15 text-cocoa-deep hover:border-mochi-pink/30 hover:bg-mochi-blush hover:text-mochi-pink'
								: 'bg-linear-to-br from-mochi-pink-light to-mochi-pink text-white shadow-[0_4px_16px_rgba(240,98,146,0.3)] hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(240,98,146,0.45)]'} px-6 py-3 text-center text-sm font-black transition-all"
						>
							Upgrade plan
						</a>
						<button
							onclick={() => (showUpgradeCta = false)}
							class="cursor-pointer rounded-2xl border border-cocoa-milk/15 px-6 py-3 text-center text-sm font-bold text-cocoa-deep transition-all hover:border-mochi-pink/30 hover:bg-mochi-blush hover:text-mochi-pink"
						>
							Dismiss
						</button>
					</div>
				{:else}
					<h3 class="mb-2 text-lg font-bold text-cocoa-ink">Monthly limit reached</h3>
					<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
						You've used your full image quota for this month. Upgrade for a higher limit, or wait
						for your monthly reset.
					</p>
					<div class="flex flex-col gap-3">
						<a
							href="/pricing"
							target={pricingTarget}
							class="block rounded-2xl bg-linear-to-br from-mochi-pink-light to-mochi-pink px-6 py-3 text-center text-sm font-black text-white shadow-[0_4px_16px_rgba(240,98,146,0.3)] transition-all hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(240,98,146,0.45)]"
						>
							Upgrade plan
						</a>
						<button
							onclick={() => (showUpgradeCta = false)}
							class="cursor-pointer rounded-2xl border border-cocoa-milk/15 px-6 py-3 text-center text-sm font-bold text-cocoa-deep transition-all hover:border-mochi-pink/30 hover:bg-mochi-blush hover:text-mochi-pink"
						>
							Dismiss
						</button>
					</div>
				{/if}
			</div>
		</div>
	</div>
{/if}

{#if showSignupCta}
	<div
		use:portal
		class="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
		onclick={() => (showSignupCta = false)}
		onkeydown={(e) => e.key === 'Escape' && (showSignupCta = false)}
		role="dialog"
		aria-modal="true"
		tabindex="-1"
	>
		<div
			class="relative w-full max-w-sm rounded-3xl bg-white p-8 shadow-2xl"
			role="presentation"
			onclick={(e) => e.stopPropagation()}
		>
			<button
				onclick={() => (showSignupCta = false)}
				aria-label="Close"
				class="absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-cocoa-milk/50 transition-all hover:bg-mochi-blush hover:text-cocoa-milk"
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
			<div class="text-center">
				<div
					class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-mochi-rose"
				>
					<svg
						class="h-6 w-6 text-mochi-pink"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
						stroke-width="2"
					>
						<path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
					</svg>
				</div>
				<h3 class="mb-2 text-lg font-bold text-cocoa-ink">Limit reached</h3>

				{#if dayPassOffered}
					{@const pass = passOffer(filesLeft)}
					<!-- Reached now only by a 429 or by a click that beat the token
                         check, both of which are count walls. The pitch is therefore
                         the count: this used to sell "75MB files and larger batches",
                         which are real Day Pass benefits but answer a limit this user
                         did not hit. Order matches the banner, free account first. -->
					<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
						You've used your {GUEST_QUOTA} guest uploads for this month. A free account gives you {FREE_PLAN_QUOTA}
						a month. Or a {pass.name} is {pass.ops.toLocaleString('en-US')} conversions in 24 hours for {pass.price},
						with no subscription and no signup needed.
					</p>
					<div class="flex flex-col gap-3">
						<a
							href={registerHref}
							target={registerInNewTab ? '_blank' : undefined}
							class="block rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-6 py-3 text-center text-sm font-black text-white shadow-[0_4px_16px_rgba(240,98,146,0.3)] transition-all hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(240,98,146,0.45)]"
						>
							Create free account for {FREE_PLAN_QUOTA}/mo
						</a>
						<GoogleSignupInline
							next={dayPassReturnTo}
							newTab={registerInNewTab}
							trigger="limit_reached_modal"
							source="limit_modal"
							block
						/>
						<DayPassButton
							prewarm
							onPaid={handleDayPassPaid}
							trigger="limit_reached_modal"
							tier={pass.tier}
							class="block w-full rounded-2xl border border-cocoa-milk/15 px-6 py-3 text-center text-sm font-bold text-cocoa-deep transition-all hover:border-mochi-pink/30 hover:bg-mochi-blush hover:text-mochi-pink"
						>
							{pass.name} ({pass.price}): {pass.ops.toLocaleString('en-US')} uploads today
						</DayPassButton>
					</div>
				{:else}
					<p class="mb-6 text-sm leading-relaxed text-cocoa-milk/70">
						Without an account you get 3 free images per month. Create a free account for 25
						images/month, or upgrade for even more.
					</p>
					<div class="flex flex-col gap-3">
						<a
							href={registerHref}
							target={registerInNewTab ? '_blank' : undefined}
							class="block rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-6 py-3 text-center text-sm font-black text-white shadow-[0_4px_16px_rgba(240,98,146,0.3)] transition-all hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(240,98,146,0.45)]"
						>
							Create free account
						</a>
						<GoogleSignupInline
							next={dayPassReturnTo}
							newTab={registerInNewTab}
							trigger="limit_reached_modal"
							source="limit_modal"
							block
						/>
						<a
							href="/pricing"
							target={pricingTarget}
							class="block rounded-2xl border border-cocoa-milk/15 px-6 py-3 text-center text-sm font-bold text-cocoa-deep transition-all hover:border-mochi-pink/30 hover:bg-mochi-blush hover:text-mochi-pink"
						>
							See plans
						</a>
					</div>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	/* Same entrance as the /flow tray's tiles (PromptFormApp's animate-fade-in). */
	@keyframes tile-fade-in {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}
	.tile-fade-in {
		animation: tile-fade-in 0.3s ease-out forwards;
	}
	@media (prefers-reduced-motion: reduce) {
		.tile-fade-in {
			animation: none;
		}
	}

	@keyframes shake {
		0%,
		100% {
			transform: translateX(0);
		}
		20% {
			transform: translateX(-6px);
		}
		40% {
			transform: translateX(6px);
		}
		60% {
			transform: translateX(-4px);
		}
		80% {
			transform: translateX(4px);
		}
	}
	.animate-shake {
		animation: shake 0.4s ease-in-out;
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

	/* While a run is converting: a slow pink breath on the card's edge. */
	.card-working {
		animation: card-working 2.4s ease-in-out infinite;
	}
	@keyframes card-working {
		0%,
		100% {
			box-shadow:
				0 1px 2px 0 rgba(0, 0, 0, 0.05),
				0 0 0 0 rgba(240, 98, 146, 0);
		}
		50% {
			box-shadow:
				0 1px 2px 0 rgba(0, 0, 0, 0.05),
				0 0 0 2px rgba(240, 98, 146, 0.12),
				0 0 36px 6px rgba(240, 98, 146, 0.16);
		}
	}

	/* On a fully successful run: PromptFormApp's victory-pulse, matcha green. */
	.victory-glow {
		animation: victory-pulse 1.8s ease-out forwards;
	}
	@keyframes victory-pulse {
		0% {
			box-shadow:
				0 1px 2px 0 rgba(0, 0, 0, 0.05),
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
				0 1px 2px 0 rgba(0, 0, 0, 0.05),
				0 0 0 0 rgba(165, 214, 167, 0);
		}
	}

	/* In dark the pale matcha at half opacity is a grey-green fog over the
	   near-black page, so the dark pulse is a crisp green hairline and a
	   thinner glow in the brighter matcha. */
	:global(html[data-theme='dark'] .theme-root) .victory-glow {
		animation-name: victory-pulse-dark;
	}
	@keyframes victory-pulse-dark {
		0%,
		100% {
			box-shadow:
				0 1px 2px 0 rgba(0, 0, 0, 0.05),
				0 0 0 0 rgba(129, 199, 132, 0),
				0 0 0 0 rgba(102, 187, 106, 0);
		}
		20% {
			box-shadow:
				0 1px 2px 0 rgba(0, 0, 0, 0.05),
				0 0 0 1px rgba(129, 199, 132, 0.55),
				0 0 44px 6px rgba(102, 187, 106, 0.24);
		}
		60% {
			box-shadow:
				0 1px 2px 0 rgba(0, 0, 0, 0.05),
				0 0 0 1px rgba(129, 199, 132, 0.3),
				0 0 32px 4px rgba(102, 187, 106, 0.14);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.card-working,
		.victory-glow {
			animation: none;
		}
	}
</style>
