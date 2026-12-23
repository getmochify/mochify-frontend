<script lang="ts">
	import LazyMochi from '$lib/components/mochi/LazyMochi.svelte';
	import { startPlanCheckout } from '$lib/embedCheckout';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { authClient } from '$lib/auth-client';
	import Navigation from '$lib/components/Navigation.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import { posthog } from '$lib/analytics';
	import { formatPrice, USD_PRICES } from '$lib/currency';
	import { USE_CASES } from '$lib/useCases';
	// The compose bar and converters read these connections through a 5-minute
	// module cache in $lib/user. Connecting or removing storage here has to drop
	// it, or /flow keeps offering the old destination until the cache expires.
	import { invalidateBucketCache, invalidateDriveCache } from '$lib/user';
	import { readRecentPaths } from '$lib/recentTools';
	import { imageTools, videoTools, type SolutionTool } from '$lib/data/solutions';

	let { data } = $props();

	let justUpgraded = $state(false);

	// "What will you mainly use Mochify for?", for everyone who never saw the
	// register form's select: Google and magic-link signups, and every account
	// that predates the question.
	//
	// Shown only while the answer is genuinely unknown, so answering or dismissing
	// makes it go away for good. `null` from the load means unanswered.
	//
	// The dismissal is localStorage, not a column. It is a soft prompt, so it does
	// not deserve a migration, and per-browser is the right grain: someone who
	// waves it away on their laptop and later signs in on a phone gets one more
	// chance to answer, which is the outcome we want from a question nobody is
	// obliged to answer. Wrapped in try/catch because private mode throws, and a
	// prompt that renders is a better failure than a dashboard that does not.
	const USE_CASE_DISMISSED = 'mochify-use-case-dismissed';
	// Seeded from the load and then owned locally, the same way hasKey is: the
	// action result flips it, and a later `data` change must not resurrect a
	// prompt the visitor has just answered.
	// svelte-ignore state_referenced_locally
	let useCaseAnswered = $state(Boolean(data.profile?.use_case));
	let useCaseDismissed = $state(true);
	let useCaseSaving = $state(false);
	let useCaseChoice = $state('');

	// Converters this browser used (see $lib/recentTools), so someone who signed
	// up from hif-to-jpg can get back to it in one tap instead of being steered
	// into Flow. Read on mount: localStorage does not exist during SSR.
	let recentTools: SolutionTool[] = $state([]);
	// Recent tools live in localStorage, so SSR always sees none. "Start here"
	// waits for mount, or every returning user would see it flash before their
	// own tools replaced it.
	let recentToolsRead = $state(false);

	// The saved answer, kept live so answering the prompt above swaps the
	// "Start here" tiles at once rather than on the next visit.
	// svelte-ignore state_referenced_locally
	let useCase = $state<string | null>(data.profile?.use_case ?? null);

	// "Start here" for an account with no recent tools: usually a cold signup
	// from the homepage or pricing, who reaches the dashboard with nothing to do
	// on it. Three tiles chosen by use case, and gone once they have used a tool.
	type StartTile = { key: string; name: string; href: string; iconPaths: string[] };
	const allTools = new Map([...imageTools, ...videoTools].map((t) => [t.slug, t]));
	const toolTile = (slug: string): StartTile[] => {
		const t = allTools.get(slug);
		return t
			? [
					{
						key: t.slug,
						name: t.name.replace(/ Converter$/, ''),
						href: `/${t.slug}`,
						iconPaths: t.iconPaths
					}
				]
			: [];
	};
	const FLOW_TILE: StartTile = {
		key: 'flow',
		name: 'Describe what you need',
		href: '/flow',
		iconPaths: [
			'M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z'
		]
	};
	const DEV_TILES: StartTile[] = [
		{
			key: 'api-key',
			name: 'Get an API key',
			href: '#developer',
			iconPaths: [
				'M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z'
			]
		},
		{
			key: 'docs',
			name: 'API docs',
			href: '/docs',
			iconPaths: ['M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5']
		},
		{
			key: 'mcp',
			name: 'Use it from an AI agent',
			href: '/mcp',
			iconPaths: [
				'M8.25 3v1.5M4.5 8.25H3m18 0h-1.5M4.5 12H3m18 0h-1.5m-15 3.75H3m18 0h-1.5M8.25 19.5V21M12 3v1.5m0 15V21m3.75-18v1.5m0 15V21m-9-1.5h10.5a2.25 2.25 0 002.25-2.25V6.75a2.25 2.25 0 00-2.25-2.25H6.75A2.25 2.25 0 004.5 6.75v10.5a2.25 2.25 0 002.25 2.25z'
			]
		}
	];
	const SELLER_TILES = [
		...toolTile('solutions/ebay-image-converter'),
		...toolTile('solutions/bulk-ai-square-cropper'),
		...toolTile('solutions/remove-background-webp')
	];
	let startTiles = $derived.by((): StartTile[] => {
		switch (useCase) {
			case 'developer':
				return DEV_TILES;
			case 'marketplace':
			case 'store':
				return SELLER_TILES;
			case 'personal':
				return [
					...toolTile('heic-to-jpeg'),
					...toolTile('solutions/jpegli-compressor'),
					...toolTile('solutions/mov-to-mp4')
				];
			case 'marketing':
				return [
					FLOW_TILE,
					...toolTile('solutions/remove-background-webp'),
					...toolTile('solutions/jpegli-compressor')
				];
			default:
				return [
					FLOW_TILE,
					...toolTile('heic-to-jpeg'),
					...toolTile('solutions/bulk-ai-square-cropper')
				];
		}
	});

	onMount(() => {
		recentTools = readRecentPaths()
			.map((p) => allTools.get(p.slice(1)))
			.filter((t): t is SolutionTool => !!t)
			.slice(0, 3);
		recentToolsRead = true;
		if (location.hash === '#developer') developerOpen = true;
		try {
			useCaseDismissed = localStorage.getItem(USE_CASE_DISMISSED) === '1';
		} catch {
			useCaseDismissed = false;
		}
	});

	function dismissUseCase() {
		useCaseDismissed = true;
		posthog.capture('use_case_prompt_dismissed');
		try {
			localStorage.setItem(USE_CASE_DISMISSED, '1');
		} catch {
			/* nothing to remember is better than a thrown error */
		}
	}

	// API key state — seeded from the server load so the card renders immediately.
	// Mutations (generate/regenerate) run as server form actions and update these
	// from the action result; no client-side status round-trip.
	// svelte-ignore state_referenced_locally
	let hasKey = $state(data.hasKey ?? false);
	// svelte-ignore state_referenced_locally
	let keyCreatedAt = $state<string | null>(data.keyCreatedAt ?? null);
	// The CLI and the Chrome extension each sign in with a key of their own.
	// svelte-ignore state_referenced_locally
	let signedInApps = $state<{ client: string; created_at: string }[]>(data.signedInApps ?? []);
	let signingOut = $state<string | null>(null);
	const APP_NAMES: Record<string, string> = { cli: 'Mochify CLI', extension: 'Chrome extension' };
	let newKeyPlaintext = $state<string | null>(null);
	let copied = $state(false);
	let keyLoading = $state(false);
	// Seeded once, like hasKey: generating a key mid-visit must not snap the
	// section shut or open under the visitor. onMount also opens it for a
	// #developer link (the docs' "Get your API key" lands there).
	// svelte-ignore state_referenced_locally
	let developerOpen = $state(
		hasKey || signedInApps.length > 0 || data.profile?.use_case === 'developer'
	);

	// Usage state — seeded from the server load so the card renders with real
	// numbers on first paint (no loading flash). loadUsage() is kept only as a
	// manual-refresh path, invoked after a fresh API key is generated.
	// svelte-ignore state_referenced_locally
	let usageLoaded = $state(data.usage != null);
	// svelte-ignore state_referenced_locally
	let usedOps = $state(data.usage?.used ?? 0);
	// svelte-ignore state_referenced_locally
	let quotaOps = $state(data.usage?.quota ?? data.profile?.ops_limit ?? 25);

	// Third-party AI consent (default off; managed here and in the /flow prompt, enforced by the worker).
	// Seeded from server data in onMount, then managed locally by the toggle.
	let aiOptin = $state(false);
	let aiSaving = $state(false);

	// Marketing email. Tracked as "emails on" rather than as the stored opt-out
	// flag so the switch reads the same way round as every other toggle here:
	// on means you get them. Inverted back to opt_out at submit time.
	let marketingOn = $state(true);
	let marketingSaving = $state(false);

	// Plan prices in the visitor's own currency where Polar holds one, falling
	// back to the shared USD table — the same contract the pricing page renders
	// under, so the upgrade CTA below can't quote $7.99 to a buyer who will be
	// charged £6.99 at checkout.
	const currency = $derived(data.pricing?.currency ?? 'usd');
	const amounts = $derived({ ...USD_PRICES, ...(data.pricing?.prices ?? {}) });

	let isPro = $derived(data.profile?.plan === 'pro');
	let isSeller = $derived(data.profile?.plan === 'seller');
	let isDay = $derived(data.profile?.plan === 'day');
	// 'growth' was missing here, so growth subscribers were shown the upgrade CTA.
	let isGrowth = $derived(data.profile?.plan === 'growth');
	let isPaid = $derived(isPro || isSeller || isDay || isGrowth);
	// Narrower than isPaid, and deliberately so: a Day Pass is paid but is not
	// entitled to a storage destination that would outlive the pass. isPaid
	// still governs the upgrade CTA, because a day-pass user does not need to be
	// nagged to buy something they just bought. Mirrors STORAGE_PLANS in
	// +page.server.ts and BUCKET_PLANS in the tokens worker.
	let canUseStorage = $derived(isPro || isSeller || isGrowth);

	// Bucket connection. Seeded from the server load so the card renders without
	// a client round-trip, then updated in place from each action's result —
	// the same pattern the API-key card uses. The secret access key is never
	// part of this state; the server only ever returns a masked key id.
	type BucketConnection = {
		connected: boolean;
		label?: string;
		provider?: 's3' | 'r2' | 'compatible';
		endpoint?: string | null;
		bucket?: string;
		region?: string;
		prefix?: string;
		forcePathStyle?: boolean;
		accessKeyIdMasked?: string;
		status?: 'unverified' | 'ok' | 'error';
		statusDetail?: string | null;
		lastVerifiedAt?: string | null;
	};
	// svelte-ignore state_referenced_locally
	let bucket = $state<BucketConnection>(data.bucket ?? { connected: false });
	let showBucketForm = $state(false);
	let bucketSaving = $state(false);
	let bucketVerifying = $state(false);
	let bucketDisconnecting = $state(false);
	let showBucketDisconnect = $state(false);
	let bucketError = $state<string | null>(null);
	let bucketProvider = $state<'s3' | 'r2' | 'compatible'>('s3');

	let bucketBusy = $derived(bucketSaving || bucketVerifying || bucketDisconnecting);

	// Google Drive. Same shape as the bucket card, minus the form: there are no
	// credentials to type, so "connect" is a redirect to Google rather than an
	// inline disclosure. No folder id and no tokens — see DriveConnection in
	// +page.server.ts for why the browser is told as little as it is.
	type DriveConnection = {
		connected: boolean;
		email?: string | null;
		folderName?: string;
		status?: 'unverified' | 'ok' | 'error';
		statusDetail?: string | null;
		lastVerifiedAt?: string | null;
	};
	// svelte-ignore state_referenced_locally
	let drive = $state<DriveConnection>(data.drive ?? { connected: false });
	let driveVerifying = $state(false);
	let driveDisconnecting = $state(false);
	let showDriveDisconnect = $state(false);
	let driveError = $state<string | null>(null);

	let driveBusy = $derived(driveVerifying || driveDisconnecting);

	// Coming back from Google's consent screen.
	//
	// The callback cannot render anything itself — it is a server endpoint whose
	// only job is to redirect — so it reports through the query string and this
	// reads it once and cleans the URL up. Same pattern as the Day Pass toast in
	// ImageUpload: strip the params with replaceState so a refresh or a shared
	// link does not replay a stale outcome.
	$effect(() => {
		const params = page.url.searchParams;
		if (!params.has('drive') && !params.has('drive_error')) return;

		const outcome = params.get('drive');
		const failure = params.get('drive_error');

		if (outcome === 'connected') {
			posthog.capture('drive_connect_saved');
		} else if (outcome === 'cancelled') {
			driveError = 'Google Drive was not connected.';
		} else if (failure) {
			// The worker writes these for people ("Your Google Drive is full"),
			// so show them as they are. The internal labels are the exception:
			// nobody can act on "no_code".
			const internal: Record<string, string> = {
				no_code: 'That connection did not complete. Try connecting again.',
				no_state: 'That connection did not complete. Try connecting again.',
				state: 'That connection link had expired. Try connecting again.',
				incomplete: 'That connection did not complete. Try connecting again.',
				unavailable: 'Google Drive connections are not available right now.',
				failed: 'Could not connect Google Drive. Try again.'
			};
			driveError = internal[failure] ?? failure;
			posthog.capture('drive_connect_failed', { reason: failure });
		}

		const clean = new URL(page.url.href);
		clean.searchParams.delete('drive');
		clean.searchParams.delete('drive_error');
		history.replaceState({}, '', clean.toString());
	});

	function openBucketForm() {
		// Editing an existing connection pre-fills everything except the secret,
		// which the server keeps and reuses when the field is left blank.
		bucketProvider = bucket.provider ?? 's3';
		bucketError = null;
		showBucketForm = true;
		posthog.capture('bucket_connect_started', { editing: bucket.connected });
	}

	function relativeTime(iso: string | null | undefined): string {
		if (!iso) return 'never';
		const diff = Date.now() - new Date(iso).getTime();
		const mins = Math.round(diff / 60000);
		if (mins < 1) return 'just now';
		if (mins < 60) return `${mins}m ago`;
		const hours = Math.round(mins / 60);
		if (hours < 24) return `${hours}h ago`;
		return `${Math.round(hours / 24)}d ago`;
	}

	async function loadUsage() {
		try {
			const res = await fetch('/api/usage');
			if (res.ok) {
				const body = (await res.json()) as Record<string, unknown>;
				usedOps = (body.used as number) ?? 0;
				quotaOps = (body.quota as number) ?? data.profile?.ops_limit ?? 25;
				usageLoaded = true;
			}
		} catch {
			// silently ignore
		}
	}

	async function copyKey() {
		if (!newKeyPlaintext) return;
		await navigator.clipboard.writeText(newKeyPlaintext);
		copied = true;
		setTimeout(() => {
			copied = false;
		}, 2000);
	}

	async function handleSignOut() {
		await authClient.signOut();
		posthog.reset();
		window.location.href = '/';
	}

	let showDeleteConfirm = $state(false);
	let deleteConfirmText = $state('');
	let deleteLoading = $state(false);
	let deleteError = $state('');

	let canConfirmDelete = $derived(deleteConfirmText.trim().toLowerCase() === 'delete my account');

	onMount(() => {
		aiOptin = data.profile?.ai_thirdparty_optin === 1;
		marketingOn = data.profile?.marketing_opt_out !== 1;
		justUpgraded = new URLSearchParams(window.location.search).get('upgraded') === 'true';
	});

	let usagePercent = $derived(
		quotaOps > 0 ? Math.min(Math.round((usedOps / quotaOps) * 100), 100) : 0
	);
</script>

<svelte:head>
	<title>Dashboard | Mochify</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- Top-only wash instead of the sitewide fixed BlobBackground (see the guide
     redesign): this is a long scrolling settings page, and a fixed blur that
     follows every scroll position reads as noise once you're past the stat
     cards. The wash fades out before the API Key card; everything below that
     sits on plain --mochi-bg, same as the guide pages. -->
<div class="theme-root relative flex min-h-screen flex-col">
	<div class="dash-wash" aria-hidden="true"></div>
	<Navigation themeToggle />

	<main class="relative z-10 mx-auto w-full max-w-4xl grow px-4 py-12 sm:px-6">
		{#if !useCaseAnswered && !useCaseDismissed}
			<!-- One question, answerable in one click, dismissible, and gone for good
			     either way. Deliberately above the fold and deliberately small: it is
			     research, so it must never look like something blocking the account. -->
			<div
				class="mb-8 flex flex-col gap-3 rounded-2xl border border-pink-100 bg-mochi-blush px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
			>
				<div class="min-w-0">
					<p class="text-sm font-bold text-cocoa-ink">What will you mainly use Mochify for?</p>
					<p class="mt-0.5 text-xs text-cocoa-milk/70">
						One question, and it helps us decide what to build next.
					</p>
				</div>
				<form
					method="POST"
					action="?/setUseCase"
					class="flex shrink-0 items-center gap-2"
					use:enhance={() => {
						const chosen = useCaseChoice;
						useCaseSaving = true;
						return async ({ result }) => {
							useCaseSaving = false;
							if (result.type === 'success') {
								useCaseAnswered = true;
								useCase = chosen;
								posthog.capture('use_case_answered', { use_case: chosen });
							}
						};
					}}
				>
					<select
						name="useCase"
						bind:value={useCaseChoice}
						required
						aria-label="What will you mainly use Mochify for?"
						class="cursor-pointer rounded-xl border border-cocoa-milk/15 bg-white px-3 py-2 text-sm font-medium text-cocoa-ink focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/30 focus:outline-none"
					>
						<option value="" disabled>Choose one…</option>
						{#each USE_CASES as option (option.slug)}
							<option value={option.slug}>{option.label}</option>
						{/each}
					</select>
					<button
						type="submit"
						disabled={useCaseSaving || !useCaseChoice}
						class="rounded-xl bg-mochi-pink px-3.5 py-2 text-sm font-bold text-white transition-all hover:bg-[#E0527F] disabled:opacity-40"
					>
						Save
					</button>
					<button
						type="button"
						onclick={dismissUseCase}
						aria-label="Dismiss"
						class="rounded-xl px-2 py-2 text-sm text-cocoa-milk/50 transition-colors hover:text-mochi-pink"
					>
						✕
					</button>
				</form>
			</div>
		{/if}

		<div class="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
			<div class="min-w-0">
				<h1 class="text-3xl font-black tracking-tight text-cocoa-ink">Dashboard</h1>
				<p class="mt-1 truncate text-sm text-cocoa-milk/60">{data.user?.email}</p>
			</div>
			<div class="flex items-center gap-2">
				<a
					href="/flow"
					class="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-4 py-2 text-sm font-bold text-white shadow-[0_2px_8px_rgba(240,98,146,0.4)] transition-all hover:-translate-y-0.5 hover:shadow-[0_4px_16px_rgba(240,98,146,0.6)] sm:flex-none"
				>
					<svg
						class="h-4 w-4"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
						stroke-width="2.5"
						><path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M13 7l5 5m0 0l-5 5m5-5H6"
						/></svg
					>
					Launch app
				</a>
				<button
					onclick={handleSignOut}
					class="flex-1 cursor-pointer rounded-xl border border-cocoa-milk/15 px-4 py-2 text-sm font-bold text-cocoa-milk/70 transition-all hover:border-mochi-pink/30 hover:bg-mochi-blush hover:text-mochi-pink sm:flex-none"
				>
					Sign out
				</button>
			</div>
		</div>

		{#if recentTools.length > 0}
			<div class="mb-6">
				<p class="mb-2 text-xs font-bold tracking-widest text-cocoa-milk/50 uppercase">
					Recently used
				</p>
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
					{#each recentTools as tool (tool.slug)}
						<a
							href="/{tool.slug}"
							onclick={() => posthog.capture('dashboard_recent_tool_clicked', { tool: tool.slug })}
							class="dash-glass flex items-center gap-3 rounded-2xl px-4 py-3 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
						>
							<span
								class="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-mochi-pink/10 text-mochi-pink"
							>
								<svg
									class="h-5 w-5"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
									stroke-width="2"
									aria-hidden="true"
								>
									{#each tool.iconPaths as d (d)}
										<path stroke-linecap="round" stroke-linejoin="round" {d} />
									{/each}
								</svg>
							</span>
							<span class="min-w-0 truncate text-sm font-bold text-cocoa-ink"
								>{tool.name.replace(/ Converter$/, '')}</span
							>
						</a>
					{/each}
				</div>
			</div>
		{:else if recentToolsRead}
			<div class="mb-6">
				<p class="mb-2 text-xs font-bold tracking-widest text-cocoa-milk/50 uppercase">
					Start here
				</p>
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
					{#each startTiles as tile (tile.key)}
						<a
							href={tile.href}
							onclick={() => {
								if (tile.key === 'api-key') developerOpen = true;
								posthog.capture('dashboard_start_tile_clicked', {
									tile: tile.key,
									use_case: useCase ?? 'unanswered'
								});
							}}
							class="dash-glass flex items-center gap-3 rounded-2xl px-4 py-3 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
						>
							<span
								class="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-mochi-pink/10 text-mochi-pink"
							>
								<svg
									class="h-5 w-5"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
									stroke-width="2"
									aria-hidden="true"
								>
									{#each tile.iconPaths as d (d)}
										<path stroke-linecap="round" stroke-linejoin="round" {d} />
									{/each}
								</svg>
							</span>
							<span class="min-w-0 truncate text-sm font-bold text-cocoa-ink">{tile.name}</span>
						</a>
					{/each}
				</div>
			</div>
		{/if}

		<!-- Post-checkout success banner -->
		{#if justUpgraded}
			<div
				class="mb-6 flex items-center gap-3 rounded-2xl border border-matcha-leaf/30 bg-matcha-green/20 p-4"
			>
				<LazyMochi pose="celebrate" size={40} />
				<span class="text-sm font-black text-[#2E5C31]"
					>You're on {isSeller ? 'Seller' : 'Pro'}!</span
				>
				<span class="text-sm text-[#2E5C31]/70"
					>Your new limits are being applied. Your usage numbers may take a minute or two to reflect
					the change.</span
				>
			</div>
		{/if}

		<!-- Stats row -->
		<div class="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
			<div class="dash-glass rounded-3xl p-6 shadow-sm">
				<p class="mb-1 text-xs font-bold tracking-widest text-cocoa-milk/50 uppercase">Plan</p>
				{#if isPro}
					<p class="text-2xl font-black text-cocoa-ink">Pro</p>
					{#if data.profile?.quota_period_end}
						<p class="mt-1 text-xs text-cocoa-milk/50">
							Renews {new Date(data.profile.quota_period_end).toLocaleDateString(undefined, {
								month: 'short',
								day: 'numeric',
								year: 'numeric'
							})}
						</p>
					{/if}
				{:else if isSeller}
					<p class="text-2xl font-black text-cocoa-ink">Seller</p>
					{#if data.profile?.quota_period_end}
						<p class="mt-1 text-xs text-cocoa-milk/50">
							Renews {new Date(data.profile.quota_period_end).toLocaleDateString(undefined, {
								month: 'short',
								day: 'numeric',
								year: 'numeric'
							})}
						</p>
					{/if}
					<a
						href="/api/checkout?plan=pro&billing=monthly"
						data-sveltekit-reload
						onclick={startPlanCheckout}
						class="mt-2 inline-block text-xs font-bold text-mochi-pink hover:underline"
						>Upgrade to Pro →</a
					>
				{:else}
					<p class="text-2xl font-black text-cocoa-ink">Free</p>
					<a
						href="/api/checkout?plan=seller&billing=monthly"
						data-sveltekit-reload
						onclick={startPlanCheckout}
						class="mt-2 inline-block text-xs font-bold text-mochi-pink hover:underline">Upgrade →</a
					>
				{/if}
			</div>
			<div class="dash-glass rounded-3xl p-6 shadow-sm">
				<p class="mb-2 text-xs font-bold tracking-widest text-cocoa-milk/50 uppercase">
					Images this month
				</p>
				{#if usageLoaded}
					<p class="mb-3 text-2xl font-black text-cocoa-ink">
						{usedOps} <span class="text-base font-semibold text-cocoa-milk/50">/ {quotaOps}</span>
					</p>
					<div class="h-2 overflow-hidden rounded-full bg-cocoa-milk/10">
						<div
							class="h-full rounded-full transition-all duration-700 {usagePercent >= 90
								? 'bg-gradient-to-r from-orange-400 to-red-400'
								: 'bg-gradient-to-r from-matcha-green to-matcha-leaf'}"
							style="width: {usagePercent}%"
						></div>
					</div>
					<p class="mt-2 text-xs text-cocoa-milk/50">
						{#if data.profile?.quota_period_end}
							Resets {new Date(data.profile.quota_period_end).toLocaleDateString(undefined, {
								month: 'short',
								day: 'numeric',
								year: 'numeric'
							})}
						{:else}
							Resets every 30 days
						{/if}
					</p>
				{:else}
					<p class="text-2xl font-black text-cocoa-ink">—</p>
					<p class="mt-1 text-xs text-cocoa-milk/50">Usage is unavailable right now</p>
				{/if}
			</div>
		</div>

		<!-- Upgrade CTA for free/lite users -->
		{#if !isPaid}
			<div
				class="mb-6 rounded-3xl border border-mochi-pink/15 bg-gradient-to-br from-mochi-rose to-[#FFF8F0] p-6 shadow-sm"
			>
				<p class="mb-1 text-base font-black text-cocoa-ink">Upgrade your plan</p>
				<p class="mb-4 text-sm text-cocoa-milk/60">
					More images, bigger batches, larger files, and a priority queue.
				</p>
				<div class="flex flex-wrap gap-3">
					<a
						href="/api/checkout?plan=seller&billing=monthly"
						data-sveltekit-reload
						onclick={startPlanCheckout}
						class="rounded-2xl border border-cocoa-milk/20 px-5 py-2.5 text-sm font-black text-cocoa-ink transition-all hover:border-mochi-pink/40 hover:bg-white/60 hover:text-mochi-pink"
					>
						Seller: {formatPrice(amounts.sellerMonthly, currency)}/mo
						<span class="font-normal text-cocoa-milk/50">· 300 images</span>
					</a>
					<a
						href="/api/checkout?plan=pro&billing=monthly"
						data-sveltekit-reload
						onclick={startPlanCheckout}
						class="rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-5 py-2.5 text-sm font-black text-white shadow-[0_4px_16px_rgba(240,98,146,0.3)] transition-all hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(240,98,146,0.45)]"
					>
						Pro: {formatPrice(amounts.proMonthly, currency)}/mo
						<span class="font-normal opacity-80">· 1,200 images</span>
					</a>
				</div>
			</div>
		{:else if isSeller}
			<div
				class="mb-6 flex flex-col gap-4 rounded-3xl border border-mochi-pink/15 bg-gradient-to-br from-mochi-rose to-[#FFF8F0] p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between"
			>
				<div>
					<p class="text-base font-black text-cocoa-ink">Upgrade to Pro, 1,200 images a month</p>
					<p class="mt-0.5 text-sm text-cocoa-milk/60">4× the images, top priority queue.</p>
				</div>
				<a
					href="/api/checkout?plan=pro&billing=monthly"
					data-sveltekit-reload
					onclick={startPlanCheckout}
					class="flex-shrink-0 self-start rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-5 py-2.5 text-center text-sm font-black text-white shadow-[0_4px_16px_rgba(240,98,146,0.3)] transition-all hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(240,98,146,0.45)] sm:self-auto"
				>
					Upgrade to Pro
				</a>
			</div>
		{/if}

		<!-- Third-party AI consent -->
		<div class="dash-card mb-6 rounded-3xl border border-[rgba(0,0,0,0.06)] p-6 shadow-sm">
			<div class="flex items-start justify-between gap-4">
				<div class="min-w-0">
					<div class="flex items-center gap-2">
						<h2 class="font-extrabold text-cocoa-ink">Third-party AI features</h2>
						<span
							class="rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase {aiOptin
								? 'bg-matcha-green/30 text-[#2E5C31]'
								: 'bg-mochi-rose text-mochi-pink'}"
						>
							{aiOptin ? 'Enabled' : 'Off'}
						</span>
					</div>
					<p class="mt-1 text-sm text-cocoa-milk/60">
						Lets Mochify send a photo to an AI model when you ask for it: Google's image model for a
						blended background or an AI edit (such as removing an object), and FLUX.2 on Cloudflare to
						extend a photo wider or taller.
						<strong class="font-bold text-cocoa-milk/80">Off by default.</strong> Your images are never
						sent to a third-party AI provider without this, and you can turn it off anytime.
					</p>
				</div>
				<form
					method="POST"
					action="?/setAiOptin"
					class="shrink-0 pt-1"
					use:enhance={() => {
						const desired = !aiOptin;
						aiSaving = true;
						return async ({ result }) => {
							aiSaving = false;
							if (result.type === 'success') {
								aiOptin = desired;
								posthog.capture('ai_thirdparty_optin_changed', { optin: desired });
							}
						};
					}}
				>
					<input type="hidden" name="optin" value={aiOptin ? '0' : '1'} />
					<button
						type="submit"
						role="switch"
						aria-checked={aiOptin}
						aria-label="Toggle third-party AI features"
						disabled={aiSaving}
						class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 {aiOptin
							? 'bg-matcha-leaf'
							: 'bg-cocoa-milk/20'}"
					>
						<span
							class="inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform {aiOptin
								? 'translate-x-[22px]'
								: 'translate-x-0.5'}"
						></span>
					</button>
				</form>
			</div>
			<p class="mt-3 text-xs text-cocoa-milk/40">
				{aiOptin
					? 'Only photos you ask to blend, edit or extend are sent. Everything else stays on Mochify.'
					: "Your images stay on Mochify's own in-memory pipeline. AI backgrounds still work, using a cut-out of your product."}
			</p>
		</div>

		<!-- Marketing email preference -->
		<div class="dash-card mb-6 rounded-3xl border border-[rgba(0,0,0,0.06)] p-6 shadow-sm">
			<div class="flex items-start justify-between gap-4">
				<div class="min-w-0">
					<div class="flex items-center gap-2">
						<h2 class="font-extrabold text-cocoa-ink">Offers and reminders</h2>
						<span
							class="rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase {marketingOn
								? 'bg-matcha-green/30 text-[#2E5C31]'
								: 'bg-mochi-rose text-mochi-pink'}"
						>
							{marketingOn ? 'On' : 'Off'}
						</span>
					</div>
					<p class="mt-1 text-sm text-cocoa-milk/60">
						Occasional email about upgrades and discounts, such as a reminder if you start setting
						up a plan and do not finish.
						<strong class="font-bold text-cocoa-milk/80">Never more than a couple a month.</strong>
						Turning this off never affects account email like sign-in links and receipts.
					</p>
				</div>
				<form
					method="POST"
					action="?/setMarketingOptOut"
					class="shrink-0 pt-1"
					use:enhance={() => {
						const desired = !marketingOn;
						marketingSaving = true;
						return async ({ result }) => {
							marketingSaving = false;
							if (result.type === 'success') {
								marketingOn = desired;
								posthog.capture('marketing_optout_changed', { opt_out: !desired });
							}
						};
					}}
				>
					<input type="hidden" name="opt_out" value={marketingOn ? '1' : '0'} />
					<button
						type="submit"
						role="switch"
						aria-checked={marketingOn}
						aria-label="Toggle offers and reminders email"
						disabled={marketingSaving}
						class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 {marketingOn
							? 'bg-matcha-leaf'
							: 'bg-cocoa-milk/20'}"
					>
						<span
							class="inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform {marketingOn
								? 'translate-x-[22px]'
								: 'translate-x-0.5'}"
						></span>
					</button>
				</form>
			</div>
			<p class="mt-3 text-xs text-cocoa-milk/40">
				{marketingOn
					? 'You can also unsubscribe from the link in any of these emails.'
					: 'You will not receive offers or reminders. Sign-in links and receipts still arrive.'}
			</p>
		</div>

		<!-- Connections -->
		<div class="dash-card mb-6 rounded-3xl border border-[rgba(0,0,0,0.06)] p-6 shadow-sm">
			<div class="mb-4 flex items-center justify-between">
				<div>
					<h2 class="font-extrabold text-cocoa-ink">Connections</h2>
					<p class="mt-0.5 text-xs text-cocoa-milk/60">
						Connect external services to your workflow
					</p>
				</div>
			</div>

			<!-- Stacks on mobile. As a single row the 32px logo and the action button
			     are both shrink-0, so everything they take comes out of the text column,
			     which collapsed to one word per line on a phone. -->
			<div
				class="flex flex-col gap-3 rounded-2xl border border-cocoa-milk/8 bg-white/40 p-4 sm:flex-row sm:items-center sm:gap-4"
			>
				<div class="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-4">
					<!-- Google Drive tri-color logo -->
					<div class="shrink-0">
						<svg
							width="32"
							height="28"
							viewBox="0 0 87.3 78"
							xmlns="http://www.w3.org/2000/svg"
							aria-hidden="true"
						>
							<path
								d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
								fill="#0066da"
							/>
							<path
								d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"
								fill="#00ac47"
							/>
							<path
								d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
								fill="#ea4335"
							/>
							<path
								d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
								fill="#00832d"
							/>
							<path
								d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
								fill="#2684fc"
							/>
							<path
								d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
								fill="#ffba00"
							/>
						</svg>
					</div>

					<div class="min-w-0 flex-1">
						<div class="flex items-center gap-2">
							<p class="text-sm font-black text-cocoa-ink">Google Drive</p>
							{#if drive.connected}
								<span
									class="inline-block h-1.5 w-1.5 rounded-full {drive.status === 'ok'
										? 'bg-matcha-leaf'
										: drive.status === 'error'
											? 'bg-red-500'
											: 'bg-amber-400'}"
									aria-hidden="true"
								></span>
								<span class="text-[10px] font-bold tracking-wide text-cocoa-milk/50 uppercase">
									{drive.status === 'ok'
										? `Verified ${relativeTime(drive.lastVerifiedAt)}`
										: drive.status === 'error'
											? 'Needs attention'
											: 'Not verified'}
								</span>
							{:else if !canUseStorage}
								<span
									class="rounded-full bg-mochi-rose px-2 py-0.5 text-[10px] font-bold tracking-wide text-mochi-pink uppercase"
								>
									Seller and Pro
								</span>
							{/if}
						</div>

						{#if drive.connected}
							<p class="mt-0.5 truncate text-xs text-cocoa-milk/60">
								<span class="font-bold text-cocoa-ink">{drive.email ?? 'Google account'}</span>
								· saves to
								<span class="font-bold text-cocoa-ink">{drive.folderName ?? 'Mochify'}</span>
							</p>
							{#if drive.status === 'error' && drive.statusDetail}
								<p class="mt-1 text-xs font-medium text-red-600/80">{drive.statusDetail}</p>
							{:else if drive.status === 'ok'}
								<p class="mt-1 text-[11px] text-cocoa-milk/40">
									Connected and writable. Results save straight to your Drive.
								</p>
							{/if}
						{:else}
							<p class="mt-0.5 text-xs text-cocoa-milk/60">
								Save results straight to a Mochify folder in your Drive. Mochify can only see files
								it puts there, never the rest of your Drive.
							</p>
						{/if}
					</div>
				</div>

				<!-- Same ordering rule as the bucket card: an existing connection keeps
				     its controls on a plan that could no longer create one, so a
				     downgraded user can always revoke our access to their Drive. -->
				{#if !canUseStorage && !drive.connected}
					<a
						href="/pricing"
						class="shrink-0 self-start rounded-xl border border-mochi-pink/30 px-4 py-2 text-xs font-bold text-mochi-pink transition-all hover:bg-mochi-rose sm:self-auto"
					>
						Upgrade
					</a>
				{:else if !drive.connected}
					<!-- A plain link, not a form action: this leaves the app entirely for
					     Google's consent screen. data-sveltekit-reload stops the router
					     trying to client-navigate to a server endpoint. -->
					<a
						href="/api/drive/connect"
						data-sveltekit-reload
						onclick={() => posthog.capture('drive_connect_started')}
						class="shrink-0 cursor-pointer self-start rounded-xl border border-cocoa-milk/15 px-4 py-2 text-xs font-bold text-cocoa-ink transition-all hover:border-mochi-pink/40 hover:text-mochi-pink sm:self-auto"
					>
						Connect
					</a>
				{:else if showDriveDisconnect}
					<div class="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-auto">
						<span class="text-xs font-bold text-cocoa-ink">Revoke access?</span>
						<form
							method="POST"
							action="?/disconnectDrive"
							use:enhance={() => {
								driveDisconnecting = true;
								driveError = null;
								return async ({ result }) => {
									driveDisconnecting = false;
									if (result.type === 'success') {
										drive = { connected: false };
										showDriveDisconnect = false;
										invalidateDriveCache();
										posthog.capture('drive_disconnected');
									} else if (result.type === 'failure') {
										driveError = (result.data?.error as string) ?? 'Could not disconnect.';
									}
								};
							}}
						>
							<button
								type="submit"
								disabled={driveDisconnecting}
								class="cursor-pointer rounded-xl border border-red-300/60 px-3 py-2 text-xs font-bold text-red-600/80 transition-all hover:bg-red-50/60 disabled:opacity-50"
							>
								{driveDisconnecting ? 'Removing…' : 'Yes, disconnect'}
							</button>
						</form>
						<button
							onclick={() => (showDriveDisconnect = false)}
							class="cursor-pointer text-xs font-bold text-cocoa-milk/50 transition-colors hover:text-cocoa-ink"
						>
							Keep
						</button>
					</div>
				{:else}
					<div class="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-auto">
						<form
							method="POST"
							action="?/verifyDrive"
							use:enhance={() => {
								driveVerifying = true;
								driveError = null;
								return async ({ result }) => {
									driveVerifying = false;
									if (result.type === 'success' && result.data?.drive) {
										drive = result.data.drive as DriveConnection;
										if (drive.status !== 'ok') {
											posthog.capture('drive_verify_failed', { reason: drive.statusDetail });
										}
									} else if (result.type === 'failure') {
										driveError = (result.data?.error as string) ?? 'Could not test the connection.';
									}
								};
							}}
						>
							<button
								type="submit"
								disabled={driveBusy}
								class="cursor-pointer rounded-xl border border-cocoa-milk/15 px-3 py-2 text-xs font-bold text-cocoa-ink transition-all hover:border-mochi-pink/40 hover:text-mochi-pink disabled:opacity-40"
							>
								{driveVerifying ? 'Testing…' : 'Test'}
							</button>
						</form>
						<!-- Reconnect rather than Edit: there are no fields to change, and a
						     revoked or expired grant is fixed by walking the consent flow
						     again. Same endpoint as first-time connect. -->
						<a
							href="/api/drive/connect"
							data-sveltekit-reload
							class="cursor-pointer rounded-xl border border-cocoa-milk/15 px-3 py-2 text-xs font-bold text-cocoa-ink transition-all hover:border-mochi-pink/40 hover:text-mochi-pink"
						>
							Reconnect
						</a>
						<button
							onclick={() => (showDriveDisconnect = true)}
							disabled={driveBusy}
							class="cursor-pointer rounded-xl px-2 py-2 text-xs font-bold text-red-600/50 transition-colors hover:text-red-700 disabled:opacity-40"
						>
							Disconnect
						</button>
					</div>
				{/if}
			</div>

			{#if driveError}
				<p class="mt-2 px-1 text-xs font-medium text-red-600/80">{driveError}</p>
			{/if}

			<div
				class="mt-3 flex flex-col gap-3 rounded-2xl border border-cocoa-milk/8 bg-white/40 p-4 sm:flex-row sm:items-center sm:gap-4"
			>
				<div class="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-4">
					<!-- Bring your own bucket -->
					<div class="shrink-0">
						<svg
							width="32"
							height="28"
							viewBox="0 0 32 32"
							fill="none"
							xmlns="http://www.w3.org/2000/svg"
							aria-hidden="true"
						>
							<path
								d="M5 8h22l-2.2 18.4a3 3 0 0 1-3 2.6H10.2a3 3 0 0 1-3-2.6L5 8Z"
								fill="#FFF0F5"
								stroke="#F06292"
								stroke-width="1.8"
								stroke-linejoin="round"
							/>
							<path
								d="M8.5 8a7.5 4 0 0 1 15 0"
								fill="none"
								stroke="#F06292"
								stroke-width="1.8"
								stroke-linecap="round"
							/>
							<path
								d="M11 14.5l3 3-3 3M18 14.5l3 3-3 3"
								stroke="#F06292"
								stroke-width="1.8"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						</svg>
					</div>

					<div class="min-w-0 flex-1">
						<div class="flex items-center gap-2">
							<p class="text-sm font-black text-cocoa-ink">Bring your own bucket</p>
							{#if bucket.connected}
								<span
									class="h-2 w-2 shrink-0 rounded-full {bucket.status === 'ok'
										? 'bg-matcha-leaf'
										: bucket.status === 'error'
											? 'bg-red-400'
											: 'bg-amber-400'}"
									aria-hidden="true"
								></span>
								<span class="text-[10px] font-bold tracking-wide text-cocoa-milk/50 uppercase">
									{bucket.status === 'ok'
										? `Verified ${relativeTime(bucket.lastVerifiedAt)}`
										: bucket.status === 'error'
											? 'Needs attention'
											: 'Not verified'}
								</span>
							{:else if !canUseStorage}
								<span
									class="rounded-full bg-mochi-rose px-2 py-0.5 text-[10px] font-bold tracking-wide text-mochi-pink uppercase"
								>
									Seller and Pro
								</span>
							{/if}
						</div>

						{#if bucket.connected}
							<p class="mt-0.5 truncate text-xs text-cocoa-milk/60">
								<span class="font-bold text-cocoa-ink">{bucket.bucket}</span>{bucket.prefix
									? `/${bucket.prefix}`
									: ''} · <span class="font-mono">{bucket.accessKeyIdMasked}</span>
							</p>
							{#if bucket.status === 'error' && bucket.statusDetail}
								<p class="mt-1 text-xs font-medium text-red-600/80">{bucket.statusDetail}</p>
							{:else if bucket.status === 'ok'}
								<p class="mt-1 text-[11px] text-cocoa-milk/40">
									Connected and writable. Processing straight to your bucket arrives next.
								</p>
							{/if}
						{:else}
							<p class="mt-0.5 text-xs text-cocoa-milk/60">
								Point Mochify at your own S3, R2, or S3-compatible bucket. Your keys are stored
								encrypted and only ever used on your behalf.
							</p>
						{/if}
					</div>
				</div>

				<!-- Order matters: an existing connection keeps its Test/Disconnect
				     controls even on a plan that could no longer create one, so a
				     downgraded user can always remove their own credentials.
				     disconnectBucket is ungated server-side for the same reason. -->
				{#if !canUseStorage && !bucket.connected}
					<a
						href="/pricing"
						class="shrink-0 self-start rounded-xl border border-mochi-pink/30 px-4 py-2 text-xs font-bold text-mochi-pink transition-all hover:bg-mochi-rose sm:self-auto"
					>
						Upgrade
					</a>
				{:else if !bucket.connected}
					<button
						onclick={openBucketForm}
						disabled={showBucketForm}
						class="shrink-0 cursor-pointer self-start rounded-xl border border-cocoa-milk/15 px-4 py-2 text-xs font-bold text-cocoa-ink transition-all hover:border-mochi-pink/40 hover:text-mochi-pink disabled:opacity-40 sm:self-auto"
					>
						Connect
					</button>
				{:else if showBucketDisconnect}
					<div class="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-auto">
						<span class="text-xs font-bold text-cocoa-ink">Remove credentials?</span>
						<form
							method="POST"
							action="?/disconnectBucket"
							use:enhance={() => {
								bucketDisconnecting = true;
								bucketError = null;
								return async ({ result }) => {
									bucketDisconnecting = false;
									if (result.type === 'success') {
										bucket = { connected: false };
										showBucketDisconnect = false;
										showBucketForm = false;
										invalidateBucketCache();
										posthog.capture('bucket_disconnected');
									} else if (result.type === 'failure') {
										bucketError = (result.data?.error as string) ?? 'Could not disconnect.';
									}
								};
							}}
						>
							<button
								type="submit"
								disabled={bucketDisconnecting}
								class="cursor-pointer rounded-xl border border-red-300/60 px-3 py-2 text-xs font-bold text-red-600/80 transition-all hover:bg-red-50/60 disabled:opacity-50"
							>
								{bucketDisconnecting ? 'Removing…' : 'Yes, disconnect'}
							</button>
						</form>
						<button
							onclick={() => (showBucketDisconnect = false)}
							class="cursor-pointer text-xs font-bold text-cocoa-milk/50 transition-colors hover:text-cocoa-ink"
						>
							Keep
						</button>
					</div>
				{:else}
					<div class="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-auto">
						<form
							method="POST"
							action="?/verifyBucket"
							use:enhance={() => {
								bucketVerifying = true;
								bucketError = null;
								return async ({ result }) => {
									bucketVerifying = false;
									if (result.type === 'success' && result.data?.bucket) {
										bucket = result.data.bucket as BucketConnection;
										invalidateBucketCache();
										if (bucket.status !== 'ok') {
											posthog.capture('bucket_verify_failed', {
												provider: bucket.provider,
												reason: bucket.statusDetail
											});
										}
									} else if (result.type === 'failure') {
										bucketError =
											(result.data?.error as string) ?? 'Could not test the connection.';
									}
								};
							}}
						>
							<button
								type="submit"
								disabled={bucketBusy}
								class="cursor-pointer rounded-xl border border-cocoa-milk/15 px-3 py-2 text-xs font-bold text-cocoa-ink transition-all hover:border-mochi-pink/40 hover:text-mochi-pink disabled:opacity-40"
							>
								{bucketVerifying ? 'Testing…' : 'Test'}
							</button>
						</form>
						<button
							onclick={openBucketForm}
							disabled={bucketBusy || showBucketForm}
							class="cursor-pointer rounded-xl border border-cocoa-milk/15 px-3 py-2 text-xs font-bold text-cocoa-ink transition-all hover:border-mochi-pink/40 hover:text-mochi-pink disabled:opacity-40"
						>
							Edit
						</button>
						<button
							onclick={() => (showBucketDisconnect = true)}
							disabled={bucketBusy}
							class="cursor-pointer rounded-xl px-2 py-2 text-xs font-bold text-red-600/50 transition-colors hover:text-red-700 disabled:opacity-40"
						>
							Disconnect
						</button>
					</div>
				{/if}
			</div>

			{#if bucketError}
				<p class="mt-2 px-1 text-xs font-medium text-red-600/80">{bucketError}</p>
			{/if}

			<!-- Connect / edit form. Inline disclosure rather than a modal, matching
			     the delete-account flow further down the page. -->
			{#if showBucketForm && canUseStorage}
				<form
					method="POST"
					action="?/saveBucket"
					class="mt-3 rounded-2xl border border-cocoa-milk/8 bg-white/40 p-4"
					use:enhance={() => {
						bucketSaving = true;
						bucketError = null;
						return async ({ result }) => {
							bucketSaving = false;
							if (result.type === 'success' && result.data?.bucket) {
								bucket = result.data.bucket as BucketConnection;
								showBucketForm = false;
								invalidateBucketCache();
								posthog.capture('bucket_connect_saved', {
									provider: bucket.provider,
									status: bucket.status
								});
								if (bucket.status !== 'ok') {
									posthog.capture('bucket_verify_failed', {
										provider: bucket.provider,
										reason: bucket.statusDetail
									});
								}
							} else if (result.type === 'failure') {
								bucketError = (result.data?.error as string) ?? 'Could not save the connection.';
							}
						};
					}}
				>
					<div class="grid gap-3 sm:grid-cols-2">
						<label class="block">
							<span
								class="mb-1 block text-[11px] font-bold tracking-wide text-cocoa-milk/50 uppercase"
							>
								Provider
							</span>
							<select
								name="provider"
								bind:value={bucketProvider}
								class="w-full rounded-xl border border-cocoa-milk/15 bg-white/70 px-3 py-2 text-sm text-cocoa-ink focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/15 focus:outline-none"
							>
								<option value="s3">Amazon S3</option>
								<option value="r2">Cloudflare R2</option>
								<option value="compatible">S3-compatible</option>
							</select>
						</label>

						<label class="block">
							<span
								class="mb-1 block text-[11px] font-bold tracking-wide text-cocoa-milk/50 uppercase"
							>
								Bucket
							</span>
							<input
								name="bucket"
								required
								value={bucket.bucket ?? ''}
								placeholder="my-store-images"
								class="w-full rounded-xl border border-cocoa-milk/15 bg-white/70 px-3 py-2 text-sm text-cocoa-ink placeholder:text-cocoa-milk/30 focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/15 focus:outline-none"
							/>
						</label>

						{#if bucketProvider === 's3'}
							<label class="block">
								<span
									class="mb-1 block text-[11px] font-bold tracking-wide text-cocoa-milk/50 uppercase"
								>
									Region
								</span>
								<input
									name="region"
									required
									value={bucket.region ?? ''}
									placeholder="eu-west-2"
									class="w-full rounded-xl border border-cocoa-milk/15 bg-white/70 px-3 py-2 text-sm text-cocoa-ink placeholder:text-cocoa-milk/30 focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/15 focus:outline-none"
								/>
							</label>
						{:else}
							<label class="block">
								<span
									class="mb-1 block text-[11px] font-bold tracking-wide text-cocoa-milk/50 uppercase"
								>
									Endpoint
								</span>
								<input
									name="endpoint"
									required
									value={bucket.endpoint ?? ''}
									placeholder={bucketProvider === 'r2'
										? 'https://abc123.r2.cloudflarestorage.com'
										: 'https://s3.example.com'}
									class="w-full rounded-xl border border-cocoa-milk/15 bg-white/70 px-3 py-2 text-sm text-cocoa-ink placeholder:text-cocoa-milk/30 focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/15 focus:outline-none"
								/>
							</label>
						{/if}

						<label class="block">
							<span
								class="mb-1 block text-[11px] font-bold tracking-wide text-cocoa-milk/50 uppercase"
							>
								Prefix <span class="font-medium text-cocoa-milk/30 normal-case">optional</span>
							</span>
							<input
								name="prefix"
								value={bucket.prefix ?? ''}
								placeholder="product-photos/"
								class="w-full rounded-xl border border-cocoa-milk/15 bg-white/70 px-3 py-2 text-sm text-cocoa-ink placeholder:text-cocoa-milk/30 focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/15 focus:outline-none"
							/>
						</label>

						<label class="block">
							<span
								class="mb-1 block text-[11px] font-bold tracking-wide text-cocoa-milk/50 uppercase"
							>
								Access key ID
							</span>
							<input
								name="accessKeyId"
								autocomplete="off"
								required={!bucket.connected}
								placeholder={bucket.connected
									? `Leave blank to keep ${bucket.accessKeyIdMasked}`
									: 'AKIA…'}
								class="w-full rounded-xl border border-cocoa-milk/15 bg-white/70 px-3 py-2 font-mono text-sm text-cocoa-ink placeholder:text-cocoa-milk/30 focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/15 focus:outline-none"
							/>
						</label>

						<label class="block">
							<span
								class="mb-1 block text-[11px] font-bold tracking-wide text-cocoa-milk/50 uppercase"
							>
								Secret access key
							</span>
							<input
								name="secretAccessKey"
								type="password"
								autocomplete="off"
								required={!bucket.connected}
								placeholder={bucket.connected ? 'Leave blank to keep current' : '••••••••••••'}
								class="w-full rounded-xl border border-cocoa-milk/15 bg-white/70 px-3 py-2 font-mono text-sm text-cocoa-ink placeholder:text-cocoa-milk/30 focus:border-mochi-pink/40 focus:ring-2 focus:ring-mochi-pink/15 focus:outline-none"
							/>
						</label>
					</div>

					{#if bucketProvider === 'compatible'}
						<label class="mt-3 flex cursor-pointer items-center gap-2">
							<input
								name="forcePathStyle"
								type="checkbox"
								checked={bucket.forcePathStyle ?? false}
								class="h-4 w-4 rounded border-cocoa-milk/20 accent-mochi-pink"
							/>
							<span class="text-xs text-cocoa-milk/60">
								Use path-style addressing (needed by MinIO and some self-hosted setups)
							</span>
						</label>
					{/if}

					<p class="mt-3 text-[11px] text-cocoa-milk/40">
						Saving runs a read and write check against the bucket. The key needs
						<span class="font-mono">s3:ListBucket</span>,
						<span class="font-mono">s3:GetObject</span>,
						<span class="font-mono">s3:PutObject</span>, and
						<span class="font-mono">s3:DeleteObject</span> on this prefix.
					</p>

					<div class="mt-4 flex flex-wrap items-center gap-3">
						<button
							type="submit"
							disabled={bucketSaving}
							class="cursor-pointer rounded-xl bg-matcha-green px-4 py-2 text-xs font-black text-[#2E5C31] transition-all hover:bg-[#94cc96] disabled:opacity-50"
						>
							{bucketSaving ? 'Testing connection…' : 'Save and test'}
						</button>
						<button
							type="button"
							onclick={() => {
								showBucketForm = false;
								bucketError = null;
							}}
							class="cursor-pointer text-xs font-bold text-cocoa-milk/50 transition-colors hover:text-cocoa-ink"
						>
							Cancel
						</button>
					</div>
				</form>
			{/if}
		</div>

		<!-- Developer: collapsed by default. Almost nobody who signs in wants an
		     API key (personal and marketplace users far outnumber developers), and a
		     key card with a curl line near the top read as "this isn't for you" to
		     everyone else. It opens itself for anyone with a key, a signed-in CLI or
		     extension, a "developer" use-case answer, or a #developer link, so the
		     people who need it lose nothing. -->
		<details
			id="developer"
			bind:open={developerOpen}
			class="dash-card group mb-6 scroll-mt-24 rounded-3xl border border-[rgba(0,0,0,0.06)] shadow-sm"
		>
			<summary
				onclick={() => {
					if (!developerOpen) posthog.capture('developer_section_opened');
				}}
				class="flex cursor-pointer list-none items-center justify-between gap-4 rounded-3xl p-6 [&::-webkit-details-marker]:hidden"
			>
				<div>
					<h2 class="font-extrabold text-cocoa-ink">Developer</h2>
					<p class="mt-0.5 text-xs text-cocoa-milk/60">API key, CLI, and integrations</p>
				</div>
				<svg
					class="h-4 w-4 flex-shrink-0 text-cocoa-milk/40 transition-transform group-open:rotate-90"
					viewBox="0 0 20 20"
					fill="currentColor"
					aria-hidden="true"
				>
					<path
						fill-rule="evenodd"
						d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.17 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z"
						clip-rule="evenodd"
					/>
				</svg>
			</summary>
			<div class="border-t border-cocoa-milk/8 px-6 pt-5 pb-6">
				<div class="mb-4 flex items-start justify-between">
					<div>
						<h3 class="font-extrabold text-cocoa-ink">API key</h3>
						<p class="mt-0.5 text-xs text-cocoa-milk/60">
							Use this key from the web app, CLI, or curl
						</p>
					</div>
					{#if hasKey}
						<form
							method="POST"
							action="?/regenerateKey"
							use:enhance={() => {
								keyLoading = true;
								newKeyPlaintext = null;
								return async ({ result }) => {
									keyLoading = false;
									const d =
										result.type === 'success'
											? (result.data as { apiKey?: string; createdAt?: string } | undefined)
											: undefined;
									if (d?.apiKey) {
										newKeyPlaintext = d.apiKey;
										keyCreatedAt = d.createdAt ?? new Date().toISOString();
										posthog.capture('api_key_created', { action: 'regenerate' });
									}
								};
							}}
						>
							<button
								type="submit"
								disabled={keyLoading}
								class="text-xs font-bold text-cocoa-milk/60 transition-colors hover:text-mochi-pink disabled:opacity-40"
							>
								{keyLoading ? 'Regenerating…' : 'Regenerate'}
							</button>
						</form>
					{/if}
				</div>

				{#if newKeyPlaintext}
					<div class="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
						<p class="mb-2 text-xs font-bold text-amber-700">
							Save this key now. You won't see it again.
						</p>
						<div class="flex items-center gap-2">
							<code
								class="min-w-0 flex-1 overflow-x-auto rounded-xl border border-amber-200/60 bg-white/70 px-3 py-2 font-mono text-xs break-all text-cocoa-ink"
								>{newKeyPlaintext}</code
							>
							<button
								onclick={copyKey}
								class="flex-shrink-0 rounded-xl px-3 py-2 text-xs font-bold transition-all {copied
									? 'bg-matcha-green/30 text-[#2E5C31]'
									: 'bg-white/70 text-cocoa-milk/70 hover:bg-mochi-blush hover:text-mochi-pink'} border border-white/60"
							>
								{copied ? 'Copied!' : 'Copy'}
							</button>
						</div>
					</div>
				{:else if hasKey}
					<div
						class="flex flex-col gap-1 rounded-2xl border border-white/60 bg-white/40 p-4 sm:flex-row sm:items-center sm:gap-3"
					>
						<code class="min-w-0 flex-1 truncate font-mono text-sm text-cocoa-milk/60"
							>••••••••••••••••••••••••••••••••</code
						>
						{#if keyCreatedAt}
							<span class="flex-shrink-0 text-xs text-cocoa-milk/40"
								>Created {new Date(keyCreatedAt).toLocaleDateString()}</span
							>
						{/if}
					</div>
				{:else}
					<div class="py-4 text-center">
						<p class="mb-4 text-sm text-cocoa-milk/60">
							No API key yet. Generate one to start using authenticated processing.
						</p>
						<form
							method="POST"
							action="?/generateKey"
							use:enhance={() => {
								keyLoading = true;
								newKeyPlaintext = null;
								return async ({ result }) => {
									keyLoading = false;
									const d =
										result.type === 'success'
											? (result.data as { apiKey?: string; createdAt?: string } | undefined)
											: undefined;
									if (d?.apiKey) {
										newKeyPlaintext = d.apiKey;
										hasKey = true;
										keyCreatedAt = d.createdAt ?? new Date().toISOString();
										posthog.capture('api_key_created', { action: 'generate' });
										loadUsage();
									}
								};
							}}
						>
							<button
								type="submit"
								disabled={keyLoading}
								class="cursor-pointer rounded-2xl bg-gradient-to-br from-mochi-pink-light to-mochi-pink px-6 py-2.5 text-sm font-black text-white shadow-[0_4px_16px_rgba(240,98,146,0.3)] transition-all hover:-translate-y-0.5 hover:shadow-[0_6px_24px_rgba(240,98,146,0.45)] disabled:transform-none disabled:opacity-60"
							>
								{keyLoading ? 'Generating…' : 'Generate API key'}
							</button>
						</form>
					</div>
				{/if}

				<div class="mt-4 border-t border-cocoa-milk/8 pt-4">
					<p class="font-mono text-xs break-all text-cocoa-milk/50">
						curl -H "Authorization: Bearer &lt;key&gt;" -X POST https://api.mochify.app/v1/squish
						...
					</p>
				</div>

				{#if signedInApps.length > 0}
					<div class="mt-4 border-t border-cocoa-milk/8 pt-4">
						<p class="mb-2 text-xs font-bold text-cocoa-milk/60">
							Signed in apps (separate from this key)
						</p>
						{#each signedInApps as app (app.client)}
							<div class="flex items-center justify-between gap-3 py-1.5">
								<span class="text-sm text-cocoa-ink">
									{APP_NAMES[app.client] ?? app.client}
									<span class="ml-1 text-xs text-cocoa-milk/40"
										>since {new Date(app.created_at + 'Z').toLocaleDateString()}</span
									>
								</span>
								<form
									method="POST"
									action="?/signOutApp"
									use:enhance={() => {
										signingOut = app.client;
										return async ({ result }) => {
											signingOut = null;
											if (result.type === 'success') {
												signedInApps = signedInApps.filter((a) => a.client !== app.client);
												posthog.capture('api_key_app_signed_out', { client: app.client });
											}
										};
									}}
								>
									<input type="hidden" name="client" value={app.client} />
									<button
										type="submit"
										disabled={signingOut === app.client}
										class="text-xs font-bold text-cocoa-milk/60 transition-colors hover:text-mochi-pink disabled:opacity-40"
									>
										{signingOut === app.client ? 'Signing out…' : 'Sign out'}
									</button>
								</form>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		</details>

		<!-- Delete account — deliberately not a peer card. A red "Danger zone"
		     card matching every other card's size and weight made it the
		     loudest thing on the page: red is the highest-contrast color
		     against an otherwise pink/cream/white palette, exactly backwards
		     from wanting people to walk past this. Danger styling now only
		     appears once someone has actually opted into the confirm step —
		     the ambient state is a quiet text link, matching the muted
		     account-utility tone rather than competing with the cards above. -->
		<div class="border-t border-[rgba(0,0,0,0.06)] pt-6">
			{#if !showDeleteConfirm}
				<p class="text-sm text-cocoa-milk/50">
					Want to leave?
					<button
						onclick={() => {
							showDeleteConfirm = true;
						}}
						class="cursor-pointer font-semibold text-cocoa-milk/70 underline decoration-cocoa-milk/30 underline-offset-2 transition-colors hover:text-cocoa-ink"
					>
						Delete your account
					</button>
					and all associated data.
				</p>
			{:else}
				<div class="dash-card space-y-3 rounded-3xl border border-red-200/60 p-6">
					<h2 class="font-extrabold text-red-700/80">Delete account</h2>
					<p class="text-sm text-cocoa-milk/60">
						Your account is deactivated immediately and permanently deleted after 14 days. Signing
						in again within that window cancels the deletion.
					</p>
					<p class="text-sm font-bold text-red-700/80">
						Type <span class="font-mono">delete my account</span> to confirm:
					</p>
					<input
						type="text"
						bind:value={deleteConfirmText}
						placeholder="delete my account"
						class="w-full max-w-sm rounded-xl border border-red-200 bg-white/70 px-4 py-2.5 text-sm text-cocoa-ink placeholder:text-cocoa-milk/30 focus:border-red-400 focus:ring-2 focus:ring-red-200/50 focus:outline-none"
					/>
					{#if deleteError}
						<p class="text-sm font-semibold text-red-700/80" role="alert">{deleteError}</p>
					{/if}
					<div class="flex gap-3">
						<form
							method="POST"
							action="?/deleteAccount"
							use:enhance={() => {
								deleteLoading = true;
								deleteError = '';
								return async ({ result }) => {
									// A full load, so nothing cached for the old session survives.
									if (result.type === 'redirect') {
										window.location.href = result.location;
										return;
									}
									deleteLoading = false;
									deleteError =
										result.type === 'failure' && typeof result.data?.error === 'string'
											? result.data.error
											: 'Something went wrong and your account was not deleted. Please try again.';
								};
							}}
						>
							<button
								type="submit"
								disabled={!canConfirmDelete || deleteLoading}
								class="cursor-pointer rounded-xl px-4 py-2 text-sm font-bold transition-all
                                    {canConfirmDelete && !deleteLoading
									? 'bg-red-600 text-white shadow-sm hover:bg-red-700'
									: 'cursor-not-allowed bg-red-100 text-red-300'}"
							>
								{deleteLoading ? 'Deleting…' : 'Permanently delete'}
							</button>
						</form>
						<button
							onclick={() => {
								showDeleteConfirm = false;
								deleteConfirmText = '';
							}}
							class="cursor-pointer rounded-xl border border-cocoa-milk/15 px-4 py-2 text-sm font-bold text-cocoa-milk/60 transition-all hover:border-cocoa-milk/30 hover:text-cocoa-ink"
						>
							Cancel
						</button>
					</div>
				</div>
			{/if}
		</div>
	</main>

	<Footer />
</div>

<style>
	/* Top-only wash, same recipe as the guide redesign: absolute (scrolls away
	   with the page, unlike the old fixed BlobBackground), full-bleed via the
	   100vw + translateX trick, faded out before the settings cards start. */
	.dash-wash {
		/* Unlike the guide pages' hero-wash, this sits directly in the
		   full-width page wrapper, not inside a max-w-* column — so it never
		   needs to break out via 100vw. left/right: 0 already spans exactly
		   the parent's width. 100vw would count the vertical scrollbar's own
		   width as part of the viewport, making this a few pixels wider than
		   the page and causing a permanent horizontal scrollbar on any
		   browser with a space-reserving (non-overlay) scrollbar. */
		position: absolute;
		top: -20rem;
		left: 0;
		right: 0;
		height: 1100px;
		z-index: -1;
		pointer-events: none;
		background:
			radial-gradient(ellipse 60% 45% at 12% 8%, rgba(255, 179, 198, 0.4) 0%, transparent 70%),
			radial-gradient(ellipse 50% 40% at 90% 18%, rgba(224, 172, 213, 0.32) 0%, transparent 70%),
			radial-gradient(ellipse 45% 35% at 55% 55%, rgba(255, 214, 224, 0.25) 0%, transparent 70%);
		mask-image: linear-gradient(to bottom, black 0%, black 45%, transparent 100%);
		-webkit-mask-image: linear-gradient(to bottom, black 0%, black 45%, transparent 100%);
	}

	@media (max-width: 768px) {
		.dash-wash {
			height: 900px;
			background:
				radial-gradient(ellipse 60% 45% at 12% 8%, rgba(255, 179, 198, 0.22) 0%, transparent 70%),
				radial-gradient(ellipse 50% 40% at 90% 18%, rgba(224, 172, 213, 0.16) 0%, transparent 70%),
				radial-gradient(ellipse 45% 35% at 55% 55%, rgba(255, 214, 224, 0.12) 0%, transparent 70%);
		}
	}

	/* Glass tier — the two at-a-glance stat cards (Plan, Images this month).
	   Fully self-contained like GlassPanel: no Tailwind border/bg utilities on
	   these elements, so there is nothing for this to fight in the cascade. */
	.dash-glass {
		background: #fff9fa;
		border: 1px solid rgba(255, 255, 255, 0.7);
		box-shadow:
			0 8px 32px 0 rgba(240, 98, 146, 0.12),
			inset 0 1px 0 0 rgba(255, 255, 255, 0.8),
			inset 0 -1px 0 0 rgba(255, 255, 255, 0.2);
	}

	@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
		.dash-glass {
			background: linear-gradient(
				135deg,
				rgba(255, 255, 255, 0.55) 0%,
				rgba(255, 255, 255, 0.25) 100%
			);
			backdrop-filter: blur(20px);
			-webkit-backdrop-filter: blur(20px);
		}
	}

	/* Flat tier — API key, toggles, connections, account deletion: anywhere
	   holding a sensitive action or data readers need to trust at a glance.
	   Frosted glass lowers contrast, which is the wrong trade here, so this
	   only sets an opaque fill. Border/shadow stay as ordinary Tailwind
	   utilities on each element (border-cocoa-milk/10, border-red-200/60 for
	   the danger zone) — .dash-card must never set border-color itself: this
	   is a plain unscoped class in a component <style> block, so it beats
	   Tailwind's layered utilities regardless of source order, and would
	   silently override the danger zone's red border if it tried. */
	.dash-card {
		background-color: #ffffff;
	}

	/* The dark-mode trial (see $lib/theme.ts): a fainter wash, and both card
	   tiers on the dark surfaces. Borders stay with the Tailwind utilities, as
	   above. */
	:global(html[data-theme='dark'] .theme-root) .dash-wash {
		background:
			radial-gradient(ellipse 60% 45% at 12% 8%, rgba(240, 98, 146, 0.12) 0%, transparent 70%),
			radial-gradient(ellipse 50% 40% at 90% 18%, rgba(190, 120, 180, 0.08) 0%, transparent 70%);
	}
	:global(html[data-theme='dark'] .theme-root) .dash-glass {
		background: linear-gradient(135deg, rgba(48, 37, 41, 0.86) 0%, rgba(35, 28, 30, 0.72) 100%);
		border-color: rgba(240, 98, 146, 0.18);
		box-shadow:
			0 8px 32px 0 rgba(0, 0, 0, 0.35),
			inset 0 1px 0 0 rgba(255, 255, 255, 0.06);
	}
	:global(html[data-theme='dark'] .theme-root) .dash-card {
		background-color: #2a2124;
	}
</style>
