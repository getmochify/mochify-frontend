# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start dev server
npm run build        # Production build (Cloudflare adapter)
npm run preview      # Preview production build locally
npm run check        # Svelte type-check (svelte-check + tsconfig)
npm run lint         # Prettier check + ESLint
npm run format       # Auto-format with Prettier
```

`npm test` runs the few unit tests in `test/` (Node's own runner, pure functions only, no `$lib` imports). Type-check with `npm run check` before considering changes complete.

## Environment

Copy `.env.example` to `.env`. The only variable is:
```
PUBLIC_API_URL=http://localhost   # Defaults to https://api.mochify.app in production
```

## Architecture

**SvelteKit 5** frontend deployed on **Cloudflare Pages** via `@sveltejs/adapter-cloudflare`. All image processing is handled by an external C++ backend — this repo is purely the UI.

### Two core UI modes

The homepage (`/`) lets users toggle between:

1. **Magic Flow** — `PromptFormApp.svelte`: NLP-driven. User describes what they want in plain text, files are attached, and a two-step API call is made: first `POST /v1/prompt` (on the worker) to interpret the prompt, then the upload per file with the parsed parameters. Files are **speculatively staged** while the prompt is still parsing (≤5MB via `POST /v1/upload/stage`, or, over the WebSocket, ≤25MB via a deferred `POST /v1/upload/init` on two dedicated workers), then finished with `POST /v1/upload/complete` carrying the params — see `src/lib/uploadStage.ts` and `docs/speculative-upload.md`. Larger files use the resumable chunked path (`src/lib/uploadChunked.ts`); files that cannot be staged fall back to `POST /v1/squish`.

2. **Manual Settings** — `ImageUpload.svelte`: Classic form with format selector. Uploads over the WebSocket path (see API endpoints), falling back to `POST /v1/squish` where WebSocket is blocked. Supports batch processing up to 25 files (2 concurrent), token-limit checking via `GET /v1/checkTokens`, EXIF stripping, and smart-compress toggles. Multiple outputs are zipped client-side with `fflate`.

`/flow` is the standalone PWA surface (the web app manifest's `start_url`, `display: standalone`) and the main product. It uses the shared `Navigation` and `Footer` and is `noindex`.

**PDF mode is a separate branch inside `PromptFormApp`.** `uploadMode` is `'image' | 'pdf' | 'video'`, and each takes its own path through `handleSubmit`. The PDF branch calls `POST /v1/prompt` with `mode: 'pdf'` (a different, much smaller NLP schema returning one `pdf` object rather than a `files` array), then hits `/v1/pdf` per file. It **returns before the image path's shared setup runs** — which is how the save-to-destination toggle silently did nothing for PDFs for a while: `remoteDest` was latched further down, in code the PDF branch never reached. If you add anything batch-wide, check whether all three branches get it.

A format named in the prompt deterministically overrides the model's `type` for `op=extract` (`namedOutputFormat` in the worker's `fastPath.ts`). The model reliably writes a correct `agent_message` promising WebP and then leaves `type` on its `"original"` default, so the prompt is treated as ground truth rather than a tie-break.

`PromptFormApp.svelte` serves **both** `/flow` and the homepage. It was previously forked as `PromptForm.svelte` for the homepage; the two drifted (the fork missed "save to bucket" and GIF support) and every change had to be made twice, so they were merged back into one component. The only per-surface difference is the `maxWidth` prop — `/flow` uses the default `max-w-4xl`, the homepage passes `max-w-3xl` to fit its two-column grid. **Do not re-fork it**; add a prop instead.

### API endpoints used

- `POST /v1/squish?type=<format>&strip_exif=<bool>&smartCompress=1` — Upload a single image (raw body), returns compressed blob. `X-Latency-Ms` header on response.
- `POST /v1/generate`: text to image, JSON body, returns a ZIP. `generate=background&genPrompt=...` on squish/upload puts the subject on a generated scene. Both cost 5 credits + 1 per output (`AI_CREDITS` in `PromptFormApp`, `kAiCredits` in core) and need an account; Free and Day Pass get 4 AI images a month (`AI_IMAGE_LIMITS` in the worker's `quota.ts`); a pass adds none, the count follows the user in and out of it (`carryAi`). A 429 names what ran out in `X-Mochify-Limit`. For those two, only the prompt goes to the image model. `generate=blend` and `generate=edit` **send the photo to Google**: they need `profile.ai_thirdparty_optin` (dashboard switch, or `POST /api/ai-optin` from the `/flow` prompt; both use `saveAiOptin`), which the worker checks inside `/decrement`. `/v1/prompt` picks blend or cut-out for clients sending `features: ['ai-photo']`, and returns `aiPhotoAsk` when consent is missing; `aiPhoto: 'exact'` keeps the cut-out. Privacy page, DPA and llms.txt describe this; keep them in step.
- `upscale=1` on squish/upload enlarges up to 2x on core (SPAN), normal cost, every plan, input up to ~2 MP. **Never sent unless the user asked:** "resize to 800" on a 500px image stays 500px, and the worker returns `upscaleOffer` instead (only to clients sending `features: ['upscale']`). One image stops uncharged with "Upscale to 800px" / "Keep original size"; a batch runs and shows a hint. `upscale=clean` removes JPEG artifacts at the original size (`ArtifactRemover.svelte` on /solutions/remove-jpeg-artifacts; not in Flow or MCP). Accepting re-submits the prompt with `upscale: true`. The model's credit in `apiReference.js` is required by its CC BY license.
- `generate=extend` makes a photo wider or taller instead of cropping it (core `helpers/Extend.h`, FLUX.2 klein on Workers AI paints only the new edges, original pixels kept). Same pattern as upscale: a shape whose crop keeps <60% of a photo gets `extendOffer` (clients sending `features: ['ai-extend']`; one image stops uncharged with "Extend with AI" / "Just crop", a batch crops and gets a hint), and accepting re-submits with `extend: true`. It sends the photo, so it needs the same `ai_thirdparty_optin` (`aiPhotoAsk: 'extend'`). Rule since 2026-12-21: **any** model that sees the user's image is opt-in, Cloudflare-hosted or not.
- `GET /v1/checkTokens` — Returns `{ remaining, available }`. Works anonymously (IP-based) or with an API key.
- `POST /v1/prompt` (worker, `PUBLIC_WORKER_URL`) — Body: `{ prompt, fileData: [{name, width, height}], mode? }`. Returns per-file processing config. Enforces a monthly NLP quota and proxies Mistral via CF AI Gateway (which caches). The response may carry `unsupported: string[]` (parts of the prompt the service can't do; the rest still runs, and the list is shown as "Skipped") and, image mode only, `noop: true` (the plan is a plain re-encode the prompt didn't ask for). On `noop` the frontend stops before `complete` so nothing is charged, the worker releases the NLP quota, and "Compress anyway" re-submits accepting the plan (see `unsupported.ts` in the worker).
- `POST /v1/upload/stage` — Whole file as the raw body, **no params**. Returns `{ sessionId, expiresInSeconds }`. Used by speculative upload; the session holds the bytes in RAM under a short unclaimed TTL until completed.
- `POST /v1/upload/init|chunk|complete|status` — Resumable chunked upload for files >5MB. `complete` also accepts a JSON params body, which is how a staged (deferred) session is told what to produce.
- `WS /v1/upload/ws?session=` — **/flow and ImageUpload.** Moves a session's bytes over a WebSocket in 64 KB frames with per-frame acks (`src/lib/uploadWs.ts`), so a drop costs what was in flight rather than a whole chunk or file. `/flow` passes `transport: 'ws'` to `uploadChunked` (every file, small ones too, while `wsAvailable()`) and to `startStaging`, which then stages via `POST /v1/upload/init` with `deferred: true` instead of `/v1/upload/stage`. Never use a session whose init did not echo `deferred: true` (an older core would process it with default params). A socket that never connects while online falls back to HTTP on the same session (1 MB chunks, or the single-POST stage) and, if that works, `rememberWsBlocked()` skips WebSocket on that browser for a day. `ImageUpload` opts into the same `uploadChunked` path (`transport: 'ws'`, `holdResult: true`, every file while `wsAvailable()`; small files keep `/v1/squish` where WebSocket is blocked), and `src/lib/uploadAhead.ts` starts sending files when they are **added**, before Convert: a sliding window (2 at once, 4 files / 60 MB waiting, never the whole tray or queue), same deferred sessions, params and charge at `complete`. Only with allowance left, WebSocket available and no data saver; any miss falls back to the ordinary upload.
- `POST /v1/pdf?op=<op>` — The PDF toolkit. Five ops: `optimize` (recompress the images inside a PDF in place, returns a smaller PDF), `extract` (pull the embedded images out, returns a ZIP), `rasterize` (render pages to images, ZIP), `split` (one single-page PDF per page, ZIP), `create` (images → PDF, multipart). `extract`, `optimize` and `create` are open to every plan and to guests (`PDF_OPEN_OPS`); the other PDF-in ops require a paid plan. Page caps are per op (`maxPagesFor` in core's `PdfAdmission.h`, mirrored by `pdfPageCap` in `pdfPreview.ts`): `extract` and `optimize` are 200 pages on paid and 10 pages / 20 MB on Free, the others 10, or 200 on Growth. The solution pages for both share `PdfTool.svelte`; keep it one component. A 300 dpi `optimize` must also send `maxDimension=4000`, or core's 2000 px cap holds a full page near 170 dpi. Full parameter reference lives in `/docs` and `static/llms.txt` — keep all three in sync when this changes.
  - **Output encoding inside a PDF is always JPEG.** The format has no WebP/AVIF/JXL, so `optimize` uses jpegli and nothing else is on offer. Those formats *are* available from `extract`, which writes files out rather than back in.
  - `dest=bucket|drive` is accepted **only** by the single-file ops (`optimize`, and `create` with `combine=1`); the ZIP-producing ops reject it with a 400 rather than filing an archive under a made-up name.
- Tokens are charged at `complete`, never at `stage`/`init` — so an abandoned or rejected prompt costs the user nothing.

### Route structure

- `/` — Homepage with tab-switcher between `PromptFormApp` (narrowed via `maxWidth`) and ImageUpload
- `/flow` — Standalone PWA surface (manifest `start_url`) and the main product; renders `PromptFormApp.svelte`, with shared Navigation + Footer, `noindex`
- `/solutions/*` — Use-case landing pages (eBay converter, HIF-to-AVIF, etc.) — each embeds `ImageUpload` with preset `output` and `queryParams` props
- `/guides/*` — Long-form content articles; shares `src/routes/guides/+layout.svelte` for typography, link styling, and nav chrome
- `/comparison`, `/about`, `/privacy`, `/terms`, `/service-terms` — Static pages

### Design system

Defined in `src/routes/layout.css` (imported via `+layout.svelte`). Tailwind v4 with a warm mochi palette:

| Token | Value | Usage |
|-------|-------|-------|
| `mochi-bg` | `#FDFBF7` | Page background |
| `mochi-blush` | `#FFF5F7` | Soft pink surfaces, inline code background |
| `mochi-strawberry` | `#FFF0F3` | Link hover pill, pale pink fills |
| `mochi-pink-soft` / `-light` | `#FFB3C6` / `#FF9EBB` | Gradient ends, decorative pink |
| `mochi-pink` | `#F06292` | Primary accent / CTA / links |
| `mochi-pink-deep` | `#D81B60` | Link and accent hover |
| `mochi-pink-ink` | `#BE185D` | Inline code text |
| `cocoa-milk` | `#875F42` | Secondary text |
| `cocoa-deep` | `#6C3F31` | Body text |
| `cocoa-ink` | `#4A2C2C` | Headings, guide body text |
| `cocoa-night` | `#2D1B1B` | Darkest text |
| `matcha-green` / `-dark` | `#A5D6A7` / `#81C784` | Submit/action buttons |
| `mochi-petal` / `mochi-rose` | `#FFF9FB` / `#FFF0F5` | Faint pink surfaces, hovers, gradient starts |
| `mochi-pink-hot` | `#E91E8C` | Pink link hover |
| `mochi-cherry` | `#EF5350` | Error icons and accents |
| `cocoa-latte` | `#8D6E63` | Muted brown text |
| `matcha-cream` / `-leaf` / `-ink` | `#F0FDF4` / `#66BB6A` / `#33691E` | Success fill, success accent, success text |

**Write colors as tokens** (`text-cocoa-ink`, `text-cocoa-milk/80`), never as hex classes (`text-` plus `[#4A2C2C]`) for a color in this table. `npm run lint` starts with `scripts/check-palette.mjs`, which fails on such a class. A one-off color not in the table may stay a hex class. Adding a palette color means a `--color-*` line in the `@theme` block of `layout.css` **and** an entry in `scripts/palette.mjs`; the check fails if the two disagree. Colors are named by palette, not by role, so a future dark mode would still need role tokens on top.

Body font: **Nunito**. Heading font: **Outfit**. Both are the variable builds (`@fontsource-variable/*`, one file per face for every weight) with metric-matched Arial/Roboto fallbacks in `layout.css`, and neither is preloaded (preloads raced the render-blocking stylesheet). The static `@fontsource/*` packages remain for `scripts/generate-og.js`.

Custom utility classes: `.reveal` (scroll-triggered fade-in), `.shimmer-text`, `.animate-float`, `.btn-mochi`, `.card-mochi`.

The `PromptFormApp` uses a `.liquid-glass` CSS style (frosted glass card with `backdrop-filter: blur`).

### Key component props

**`ImageUpload.svelte`**
- `output` — preset output format (locks the format selector when provided via `hasOutputOverride`)
- `queryParams` — appended to `/v1/squish` query string (for solution pages, e.g. `maxWidth=1600`)
- `compact`, `theme` (`'pink'` | `'blue'`), `showTypes`, `showExifOption`, `showSmartMode` (with `smartModeDefault` / `smartModeLabel`)

### State management

Uses **Svelte 5 runes** throughout (`$state`, `$derived`, `$effect`, `$props`). No external state library.

### Guide pages (`/guides/*`)

Each guide is a standalone `.svelte` file. The shared layout (`src/routes/guides/+layout.svelte`) provides typography, link styling, and nav chrome — guide pages do not need to re-declare these.

**Typography system** (applied via `article` selectors in the layout):
- `article a:not([class])` — pink `#F06292`, bold, faint underline. Hover: darkens to `#ec407a` + strawberry `#FFF0F3` background pill. This is the same style used on the terms page and globally in `.prose`.
- `article p` — `#4A2C2C` (deep cocoa). Overrides any inherited Tailwind color.
- `article h2/h3/h4` — styled in layout; h2 has pink border-bottom.
- `article code` — pink background, `#BE185D` text, 1px vertical padding. Do not add `py-0.5` on inline code — use `py-px`.
- `article blockquote` — pink left border, blush gradient background.

**Key components for guide pages:**
- `SectionHeading` — renders an `<h2>` with a self-stretching pink bar that scales with multi-line headings. Use for all section headings instead of bare `<h2>`.
- `InfoBox` — callout box with types `tip | technical | note | warning`. Uses a coloured dot (not emoji) as the indicator. Keep content concise.
- `RelatedGuides` — takes an array of `{ title, href, desc }` objects.
- `GuideCTA` — closing call-to-action card; mirrors the pricing page's final CTA. Props: `heading`, `href`, `label`, optional `secondaryHref`/`secondaryLabel`, `note` snippet, and `class` for spacing. Body copy goes in the default slot, so inline links and `<em>` still work. Use it instead of hand-rolling a CTA panel.
- `ReadProgress` — reading progress bar; import at the top of each guide.
- `GuideSchema` — the guide's JSON-LD: `BreadcrumbList` (Home → Guides → H1) and `WebPage` always, plus the spec-v1 `Article` when passed `article={{ about, keywords }}`. `dateModified` falls back to `datePublished`, and both are stamped `T12:00:00+00:00` (noon UTC keeps the calendar day identical in every time zone and clears Google's missing-time-zone warning; it is a format, not a date bump, and hand-written legacy Article blocks use the same stamp). Every guide uses it; do not hand-write these blocks, and never put `breadcrumb` on an `Article`. Legacy guides with a `TechArticle`/`HowTo` keep their own Article block and omit `article`. Acceptance test: content-ops `scripts/guides-schema-check.py`.
- `.hero-wash` — the soft pink header background. Defined once in the guides layout; a guide just adds `<div class="hero-wash" aria-hidden="true"></div>` as the first child of its `relative` `<article>`. Do not copy the CSS into the guide; tune it in the layout.
- `Breadcrumb` — rendered by the layout automatically; no action needed.

The guide's card metadata lives in `src/lib/data/guides.ts` — add an entry there when publishing. It drives the `/guides` index, and the breadcrumb label on the guide itself (without it the breadcrumb falls back to a slug-derived label).

**Social card (OG image) — required for every new guide.** Guides get a build-time Open Graph card (system lives in `src/lib/og/cards.js`; generator is `scripts/generate-og.js`). When adding a guide:

1. Add an entry to the `cards` array in `src/lib/og/cards.js`: `{ path: '/guides/<slug>', eyebrow: 'GUIDE', title: '<card title>' }`. Card copy follows house style (**no em dashes**); the page's `og:title` is usually fine, just trim any `| Mochify` suffix and keep it readable on a card.
2. Regenerate and commit the PNG: `bun run og`, then commit `static/og/guides-<slug>.png`.

Do **not** add an `<meta og:image>` to the guide — the root layout injects it automatically from the manifest. Nor an `og:title` or `twitter:title`, on any page: `src/hooks.server.ts` writes both from the rendered `<title>`, character for character, so Google never sees two candidate titles (handoff 2026-10-27-og-title-parity). Set only `<title>`. Skipping the steps above isn't fatal (the guide falls back to the generic `static/og/default.png`) but the guide won't get a bespoke share card.

### Mochify content publishing — non-negotiable preservation rules

Source of record for any article is the handoff HTML in the content-ops repo (`article-originals/<slug>.html`). Do **not** tidy, reformat, or rewrite content that was handed over.

1. **No em dashes — ever.** Published copy must contain zero em dashes (`—`). Do not insert them and do not let the build introduce them. En dashes (`–`) are correct **only** in numeric ranges (`8–15 min`, `25–30%`) and must be left exactly as authored. If you see an em dash in a draft or rendered preview, it is a defect — replace it with a hyphen or restructured clause, never leave it.
2. **Never drop outbound links.** Every external citation link in the source (`web.dev`, MDN, `caniuse.com`, etc.) must appear in the published page. Do not strip, clean up, or summarise away citations. Internal `mochify.app` links must survive too.
3. **External-link format is fixed.** Every external link renders as:
   ```html
   <a href="https://example.com/page" target="_blank" rel="noopener noreferrer">anchor text</a>
   ```
   Internal links (`https://mochify.app/...` or relative) do **not** get `target`/`rel`.
4. **Don't invent or repoint URLs.** Use the exact hrefs from the source. If a link looks wrong, flag it to the content team — do not guess a replacement.
5. **Preserve the shell verbatim.** Nav/footer targets are the live source of truth (Sign up free → `/auth/register`, Contact → `mailto:hello@mochify.app`, Terms of Service → `/service-terms`, Terms & Conditions → `/terms`). Do not rewrite these.

### Mandatory pre-publish verification (run every time, report the result)

Run against the built `.svelte` file, not just the source. Fail the publish if any check fails.

1. **Em-dash scan** — expect zero matches:
   ```bash
   grep -n '—' src/routes/guides/<slug>/+page.svelte
   ```

2. **Outbound-link parity** — rendered page must have at least as many external links as the source:
   ```bash
   grep -oE 'href="https?://[^"]+"' ../content-ops/article-originals/<slug>.html | grep -v 'mochify\.app' | sort -u > /tmp/src-links.txt
   grep -oE 'href="https?://[^"]+"' src/routes/guides/<slug>/+page.svelte | grep -v 'mochify\.app' | sort -u > /tmp/out-links.txt
   diff /tmp/src-links.txt /tmp/out-links.txt   # expect no missing lines
   ```

3. **External-link attributes** — every external anchor carries `target="_blank"` and `rel="noopener noreferrer"`.

4. **OG card exists** — confirm the guide's card was generated and committed:
   ```bash
   ls static/og/guides-<slug>.png   # missing? add to src/lib/og/cards.js then `bun run og`
   ```

5. **Report** — state the em-dash count (must be 0), source-vs-rendered external-link counts (must match), and whether the OG card exists before marking publish done.

**Known pipeline regressions (content-ops fix pending — `dev-publishing-guardrails.md` Part A):**
- Smart-dash typography (`remark-smartypants` / `markdown-it typographer: true`) converts hyphens to em dashes at build time.
- `rehype-external-links` missing from pipeline causes `target`/`rel` to be stripped.

### Security

- Security headers (`X-Frame-Options`, `X-Content-Type-Options`, etc.) set in `src/hooks.server.ts`.
- **CSP is not defined anywhere in this repo.** `Content-Security-Policy` / `connect-src` appear only in prose (README.md, this file, `docs/byo-bucket-phase1.md`) — there is no `csp` block in `svelte.config.js` and no `_headers` file. It may well be enforced at the Cloudflare layer, which is outside the repo; verify with `curl -I https://mochify.app` before assuming either way. This entry previously asserted a `svelte.config.js` CSP allowing `analytics.mochify.xyz`, which is doubly stale (see below).
- **Analytics is PostHog, not Umami.** Umami is gone: no reference to it survives in `src/` or `static/`. PostHog Cloud **EU** is initialised in `src/hooks.client.ts` through the `t.mochify.app` reverse proxy, lazily via `$lib/analytics.ts` (a queueing wrapper that keeps the ~63kB bundle off the critical path). Notable config: `person_profiles: 'identified_only'`, `disable_session_recording: true`, `capture_exceptions: false` (errors are sent manually from `handleError`). Server-side capture uses `posthog-node` via `$lib/server/posthog.ts`.
  - `posthog-setup-report.md` in the repo root is the original wizard output and is **stale** — it states session replay is enabled, which `disable_session_recording: true` contradicts.
