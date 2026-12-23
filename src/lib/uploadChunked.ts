// Chunked upload for large files on unreliable connections. Splits a file
// into sequential ~5MB chunks against mochify-core's /v1/upload/init,
// /v1/upload/chunk, /v1/upload/complete endpoints (reassembled purely in
// core's RAM — zero-retention, same guarantee as the direct /v1/squish path).
//
// Each chunk is retried independently via the existing withRetry helper, so
// a dropped connection only costs re-sending the current ~5MB chunk instead
// of the whole file. Files at or below CHUNK_THRESHOLD_BYTES keep using the
// existing single-POST /v1/squish path unchanged — this is only for the
// minority of large uploads where a flaky connection actually hurts.
import { withRetry, isRetryable } from '$lib/uploadRetry';
import { trackTransfer, transferProps, type TransferState } from '$lib/xhrTransfer';
import { readTargetOutcome, readTargetScale, type TargetOutcome } from '$lib/targetOutcome';
import { posthog } from '$lib/analytics';
import { wsAvailable, wsTransfer, rememberWsBlocked, WsBlockedError } from '$lib/uploadWs';
import {
	uploadErrorMessage,
	readXhrErrorText,
	readRejectLabel,
	readDetectedHeader,
	readDecoderHeader,
	trackReject,
	type UploadErrorKey
} from '$lib/uploadError';

// Above this size, use chunked (resumable) upload. Set to exactly one chunk:
// anything larger is >=2 chunks, so a dropped connection costs at most one
// ~5MB chunk of re-send (true partial resume), and — with the offline
// pause/resume in withReconnect — survives going offline mid-upload. Files at
// or below one chunk stay on the single-POST /v1/squish path, where chunking
// would only add init/complete round-trips without buying partial resume.
// Lowered from 8MB once offline-resume landed: the 5-8MB band (very common for
// high-quality photos) is exactly what hurts on a slow mobile uplink, where an
// 8MB single POST is a ~40s non-resumable transfer.
export const CHUNK_THRESHOLD_BYTES = 5 * 1024 * 1024;
const CHUNK_SIZE_BYTES = 5 * 1024 * 1024;
// Chunk size when a `transport: 'ws'` upload falls back to HTTP because the
// WebSocket is blocked. Smaller than CHUNK_SIZE_BYTES because the callers that
// opt into WebSocket are the ones on patchy links, where a dropped 5 MB chunk
// is the costliest thing that can happen (the /beta/upload test page, since removed: it never finished on a
// link dropping every 2 MB). 1 MB rather than 256 KB: per-request round trips
// made 256 KB ~4x slower on a good link.
const WS_FALLBACK_CHUNK_BYTES = 1024 * 1024;

// Longest we'll hold a stalled upload open waiting for the browser to come back
// online before giving up. The server keeps the half-uploaded session in RAM
// (zero-retention), so resuming within this window costs only the un-sent
// chunks; past it we fail cleanly with a clear message rather than hang forever.
const OFFLINE_MAX_WAIT_MS = 5 * 60 * 1000;

export type UploadPhase = 'uploading' | 'processing' | 'downloading';

// Raw params, matching the same names Mochify::Pipeline::SquishInput reads
// on the backend (utils/UploadSessionStore.h's UploadSession mirrors these
// exactly). All optional/blank by default, same as the direct /v1/squish
// query params.
export interface ChunkedUploadParams {
	type?: string;
	// Multi-variant CSV params (e.g. types="avif,webp", sizes="500x0,1200x0").
	// Sent in the init JSON body and stored on the backend's UploadSession;
	// /v1/upload/complete then returns an application/zip of all variants.
	types?: string;
	sizes?: string;
	stripExif?: string;
	smartCompress?: string;
	removeBackground?: string;
	generate?: string;
	optimizeForWeb?: string;
	hdr?: string;
	background?: string;
	smartCrop?: string;
	crop?: string;
	width?: string;
	height?: string;
	rotate?: string;
	dpi?: string;
	brightness?: string;
	clarity?: string;
	// "faces" (and/or ';'-separated x,y,w,h boxes) and "fill" | "blur". Magic
	// Flow only ever sends redact=faces; see PromptFormApp.
	redact?: string;
	redactStyle?: string;
	quality?: string;
	// "1" asks for a pixel-exact encode. Only jxl/webp/png can honour it —
	// the backend 400s the whole request for jpg/avif — so senders must gate
	// it on the resolved output format, not just on a user preference.
	lossless?: string;
	// "1" asks for a LOSSY png: a dithered palette of up to 256 colours (fewer
	// with an explicit quality). Applies to png outputs only — the backend 400s
	// a request with no png output, and one combined with lossless — so senders
	// must gate it on the resolved formats, exactly like lossless.
	quantize?: string;
	// Ceiling on the OUTPUT size in bytes, as a decimal string. Core cannot
	// predict an encoded size, so it measures: 1-3 encodes, searching down from
	// whatever quality was asked for. It is an upper bound, never a size to pad
	// to. `targetLever` restricts which knob it may turn ("quality" = never
	// resize, "dimensions" = never change quality); omitted means either.
	// Combining targetBytes with lossless is a 400 — senders must drop one.
	targetBytes?: string;
	targetLever?: string;
	// "Bring your own bucket": dest="bucket" diverts the result into the user's
	// own storage, and name is the object to write. Both are read at init and
	// stored on the UploadSession, because /v1/upload/complete carries only the
	// session id — so unlike the direct path there is no later chance to send
	// them. A successful completion then answers with a JSON receipt rather
	// than image bytes.
	dest?: string;
	name?: string;
	// Passthrough for extra params (e.g. solution-page presets carried via a
	// component's `queryParams` prop) — unrecognized keys are ignored by the
	// backend's JSON parsing the same way an unrecognized query param is
	// ignored by req->getParameter(...) on the direct /v1/squish path.
	[key: string]: string | undefined;
}

export interface ChunkedUploadCallbacks {
	jwt?: string | null;
	// Reports (loaded, total) for THIS file's upload phase. `loaded` is
	// clamped to strict monotonic growth across the whole file: it is the
	// highest byte offset ever reached, never the current attempt's raw
	// event.loaded. When a dropped connection restarts the current chunk from
	// zero, the raw offset dips, but the clamp absorbs it so callers only ever
	// see the reported total move forward — no rubber-banding. A max() can't
	// drift out of sync the way an add/rollback accumulator can, so this stays
	// as cheap and robust as the old pure-function formula while removing the
	// backward dip it used to expose.
	onUploadProgress?: (loaded: number, total: number) => void;
	onPhaseChange?: (phase: UploadPhase) => void;
	onDownloadProgress?: (loaded: number, total: number) => void;
	// Fires `true` when a chunk (or the finalize step) hits a retryable
	// network drop and enters withRetry's backoff loop, and `false` once it
	// recovers or gives up. Lets the UI surface a transient "unstable
	// connection" hint without tearing down the in-progress upload.
	onRetryStateChange?: (isRetrying: boolean) => void;
	// Fires once, after the finalize response, when the request carried a
	// `targetBytes` ceiling: 'hit' if the output is under it, 'floor' if core
	// ran out of levers first and returned the smallest file it could. A 'floor'
	// is a SUCCESS carrying real bytes, so nothing else in this module would
	// ever mention it — see targetOutcome.ts. `scale` is set when core also
	// shrank the output to fit (X-Mochify-Target-Scale).
	onTargetOutcome?: (outcome: TargetOutcome, scale?: number) => void;
	// 'ws' moves the bytes over a WebSocket ($lib/uploadWs) instead of HTTP
	// chunks; init and complete are unchanged. Falls back to HTTP chunks on the
	// same session if the socket is blocked. Only /flow opts in.
	transport?: 'http' | 'ws';
	// Ask core to hold the result until acknowledged, so a download lost to a
	// drop is fetched again instead of lost after the charge (completeUpload).
	holdResult?: boolean;
	// Where the request came from, for core's images_processed event: the
	// query string from $lib/apiClient, added to the complete URL only.
	client?: string;
	// The file may already be on its way ($lib/uploadAhead): resolves to a
	// deferred session holding every byte, or null to upload it from here.
	ahead?: (onProgress: (loaded: number) => void) => Promise<string | null>;
}

interface RetryableXhrError extends Error {
	status?: number;
	retryable?: boolean;
	// Server's true received offset, echoed on a 409 gap so the client can
	// re-sync without a separate status round-trip.
	serverOffset?: number;
	// Set only for a session-loss (404) during the UPLOAD phase, where no
	// processing/charge has happened yet so a full restart is safe. Deliberately
	// NOT set for a 404 from the complete phase — that can be an already-charged
	// completion whose response was lost, which must not be re-run.
	sessionExpired?: boolean;
	// What the XHR had done when it failed with a network error (xhrTransfer.ts).
	transfer?: TransferState;
	// Server's rejection taxonomy label (X-Mochify-Reject), set on a
	// pipeline-classified finalize failure (e.g. corrupt-image) so the caller
	// can drive telemetry/messaging off a stable slug.
	rejectLabel?: string;
	// Which allowance a 429 ran into (X-Mochify-Limit): 'ai-images' or 'credits'.
	limit?: string;
	// The server's own error body, kept so a 429 can say which limit refused it.
	serverText?: string;
	// Which section of the upload-error guide answers this failure. Set
	// everywhere a user-facing message is produced, so the surface that renders
	// the message can render the matching help link without re-deriving it.
	errorKey?: UploadErrorKey;
	// The decoder's own sentence (X-Mochify-Decoder), as the /v1/squish path
	// attaches it; ImageUpload sends it with the help-link event.
	decoder?: string;
}

function xhrError(
	message: string,
	opts: {
		status?: number;
		retryable?: boolean;
		sessionExpired?: boolean;
		errorKey?: UploadErrorKey;
	}
): RetryableXhrError {
	const err: RetryableXhrError = new Error(message);
	if (opts.status !== undefined) err.status = opts.status;
	if (opts.retryable !== undefined) err.retryable = opts.retryable;
	if (opts.sessionExpired !== undefined) err.sessionExpired = opts.sessionExpired;
	if (opts.errorKey !== undefined) err.errorKey = opts.errorKey;
	return err;
}

async function initSession(
	apiUrl: string,
	file: Blob,
	params: ChunkedUploadParams,
	jwt?: string | null
): Promise<{ sessionId: string }> {
	let resp: Response;
	try {
		resp = await fetch(`${apiUrl}/v1/upload/init`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				...(jwt ? { Authorization: `Bearer ${jwt}` } : {})
			},
			body: JSON.stringify({ totalBytes: file.size, ...params })
		});
	} catch {
		// Connection dropped before any response — retryable, mirroring the
		// chunk path's XHR 'error' handler so withReconnect can resume init.
		throw xhrError('Network error', { retryable: true, errorKey: 'network_error' });
	}
	if (!resp.ok) {
		let message = `Upload init failed: ${resp.status}`;
		try {
			const body = (await resp.json()) as { error?: string };
			if (body?.error) message = body.error;
		} catch {
			/* body wasn't JSON — keep the generic message */
		}
		throw xhrError(message, {
			status: resp.status,
			errorKey: uploadErrorMessage(resp.status, message).key
		});
	}
	const body = (await resp.json()) as { sessionId?: string };
	if (!body?.sessionId) throw new Error('Upload init did not return a sessionId.');
	return { sessionId: body.sessionId };
}

// Sends one chunk starting at byte `offset` and resolves with the server's new
// contiguous high-water mark. Re-sending the same chunk at the same offset is
// safe: the server treats already-received bytes as an idempotent no-op, so a
// withRetry re-send after a lost ACK advances correctly instead of 409-ing the
// way the old sequential-index model did.
function uploadOneChunkAtOffset(
	apiUrl: string,
	sessionId: string,
	offset: number,
	slice: Blob,
	jwt: string | null | undefined,
	onProgress: (loaded: number) => void
): Promise<number> {
	return new Promise<number>((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.upload.addEventListener('progress', (e) => onProgress(e.loaded));
		xhr.addEventListener('load', () => {
			if (xhr.status >= 200 && xhr.status < 300) {
				onProgress(slice.size);
				// Server echoes the new high-water mark. Fall back to
				// offset+size (correct for the normal append) if unparseable.
				let newOffset = offset + slice.size;
				try {
					const body = JSON.parse(xhr.responseText) as { offset?: number };
					if (typeof body?.offset === 'number') newOffset = body.offset;
				} catch {
					/* keep the fallback */
				}
				resolve(newOffset);
				return;
			}
			let message = `Chunk at ${offset} failed: ${xhr.status}`;
			let serverOffset: number | undefined;
			try {
				const body = JSON.parse(xhr.responseText) as { error?: string; offset?: number };
				if (body?.error) message = body.error;
				if (typeof body?.offset === 'number') serverOffset = body.offset;
			} catch {
				/* response wasn't JSON — keep the generic message */
			}
			const err = xhrError(message, {
				status: xhr.status,
				errorKey: uploadErrorMessage(xhr.status, message).key
			});
			if (serverOffset !== undefined) err.serverOffset = serverOffset;
			reject(err);
		});
		const transfer = trackTransfer(xhr, slice.size);
		xhr.addEventListener('error', () => {
			const err = xhrError('Network error', { retryable: true, errorKey: 'network_error' });
			err.transfer = transfer();
			reject(err);
		});
		xhr.addEventListener('abort', () => reject(new Error('Upload cancelled')));
		xhr.open(
			'POST',
			`${apiUrl}/v1/upload/chunk?session=${encodeURIComponent(sessionId)}&offset=${offset}`
		);
		xhr.setRequestHeader('Content-Type', 'application/octet-stream');
		if (jwt) xhr.setRequestHeader('Authorization', `Bearer ${jwt}`);
		xhr.send(slice);
	});
}

// The "where was I" query — re-syncs the client's offset after a defensive
// 409 gap (or if a 409 body lacked the offset). Returns the server's
// contiguous received offset.
async function getUploadStatus(
	apiUrl: string,
	sessionId: string,
	jwt: string | null | undefined
): Promise<number> {
	const resp = await fetch(`${apiUrl}/v1/upload/status?session=${encodeURIComponent(sessionId)}`, {
		headers: { ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) }
	});
	if (!resp.ok) throw xhrError(`Upload status failed: ${resp.status}`, { status: resp.status });
	const body = (await resp.json()) as { offset?: number };
	return typeof body?.offset === 'number' ? body.offset : 0;
}

// One request that answers with the result (complete, or a held result's
// re-fetch). Resolves with the loaded XHR whatever its status, and rejects
// only on a network failure, retryable, with what the transfer had done.
function requestResult(
	method: 'POST' | 'GET',
	url: string,
	jwt: string | null | undefined,
	params: ChunkedUploadParams | undefined,
	onDownloadProgress?: (loaded: number, total: number) => void
): Promise<XMLHttpRequest> {
	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.responseType = 'blob';
		xhr.addEventListener('progress', (e) => {
			if (e.lengthComputable) onDownloadProgress?.(e.loaded, e.total);
		});
		xhr.addEventListener('load', () => resolve(xhr));
		// No body worth measuring, and upload listeners would add a preflight.
		const transfer = trackTransfer(xhr, 0, false);
		xhr.addEventListener('error', () => {
			const err = xhrError('Network error', { retryable: true, errorKey: 'network_error' });
			err.transfer = transfer();
			reject(err);
		});
		xhr.open(method, url);
		if (jwt) xhr.setRequestHeader('Authorization', `Bearer ${jwt}`);
		if (params) {
			xhr.setRequestHeader('Content-Type', 'application/json');
			xhr.send(JSON.stringify(params));
		} else {
			xhr.send();
		}
	});
}

// Turns a loaded complete response into the Blob, or the classified error.
function readResult(
	xhr: XMLHttpRequest,
	source: 'chunked_complete' | 'staged_complete',
	onTargetOutcome?: (outcome: TargetOutcome, scale?: number) => void,
	file?: File
): Promise<Blob> {
	if (xhr.status >= 200 && xhr.status < 300) {
		const target = readTargetOutcome(xhr);
		if (target) onTargetOutcome?.(target, readTargetScale(xhr));
		return Promise.resolve(xhr.response as Blob);
	}
	// Surface the server's classified reason (e.g. a corrupt-image 422 from
	// a truncated HEIC) instead of a bare "finalize failed: 422". responseType
	// is 'blob', so the body arrives as a Blob — read it async, same as the
	// direct /v1/squish path in ImageUpload.svelte.
	return (async () => {
		const rejectLabel = readRejectLabel(xhr);
		const serverText = await readXhrErrorText(xhr);
		// The chunked path read the label but never reported it, so every
		// rejection of a chunk-uploaded file was invisible in PostHog — and
		// this is the path large camera files take, which is exactly where
		// corrupt-image / unsupported-format land. Track it at the one place
		// the response is already being inspected.
		trackReject({
			label: rejectLabel,
			status: xhr.status,
			source,
			detected: readDetectedHeader(xhr),
			decoder: readDecoderHeader(xhr),
			file
		});
		const { message, key } = uploadErrorMessage(xhr.status, serverText, rejectLabel);
		const error: RetryableXhrError = new Error(message);
		error.status = xhr.status;
		error.rejectLabel = rejectLabel;
		error.limit = xhr.getResponseHeader('X-Mochify-Limit') ?? undefined;
		error.serverText = serverText?.slice(0, 200);
		error.errorKey = key;
		error.decoder = readDecoderHeader(xhr);
		throw error;
	})();
}

// How long a held complete keeps trying to get its answer back. Core holds a
// ready result for ~60 s, so the limit that matters is that one; this only
// bounds waiting out a long processing step or an offline spell.
const HELD_RESULT_MAX_MS = 5 * 60 * 1000;

// The answer to a held complete whose response was lost to a network drop.
// Core keeps it (utils/ResultStore.h): poll /v1/upload/result, waiting through
// 202 "processing" and offline spells. A 404 there means nothing was held, i.e.
// the complete never took the session (the request died before reaching core)
// or the hold lapsed; /v1/upload/status tells the two apart, and if the session
// is still open the complete is simply sent again, which is safe because core
// never took it and so never charged for it.
async function recoverHeldResult(
	apiUrl: string,
	sessionId: string,
	jwt: string | null | undefined,
	params: ChunkedUploadParams | undefined,
	lost: unknown,
	onDownloadProgress?: (loaded: number, total: number) => void,
	client?: string
): Promise<XMLHttpRequest> {
	const q = `session=${encodeURIComponent(sessionId)}`;
	const tag = client ? `&${client}` : '';
	const deadline = Date.now() + HELD_RESULT_MAX_MS;
	let failures = 0;
	while (Date.now() < deadline) {
		if (isOffline()) await waitForOnline(Math.max(0, deadline - Date.now())).catch(() => {});
		try {
			const got = await requestResult(
				'GET',
				`${apiUrl}/v1/upload/result?${q}`,
				jwt,
				undefined,
				onDownloadProgress
			);
			if (got.status === 202) {
				await new Promise((r) => setTimeout(r, 1000));
				continue;
			}
			if (got.status !== 404) {
				posthog.capture('upload_result_recovered', { via: 'held' });
				return got;
			}
			let open = true;
			try {
				await getUploadStatus(apiUrl, sessionId, jwt);
			} catch (e) {
				// Only a 404 says the session is gone; anything else (a network
				// failure, a 503) says nothing yet, so try again.
				if ((e as RetryableXhrError)?.status !== 404) {
					throw xhrError('Status check failed', { retryable: true, errorKey: 'network_error' });
				}
				open = false;
			}
			if (!open) break;
			const again = await requestResult(
				'POST',
				`${apiUrl}/v1/upload/complete?${q}&hold=1${tag}`,
				jwt,
				params,
				onDownloadProgress
			);
			// 404: a racing first attempt took the session after all; its answer
			// is being held, so go back to polling for it.
			if (again.status === 404) continue;
			posthog.capture('upload_result_recovered', { via: 'resent' });
			return again;
		} catch (err) {
			if (!isRetryable(err)) throw err;
			await new Promise((r) => setTimeout(r, Math.min(500 * 2 ** failures++, 8000)));
		}
	}
	posthog.capture('upload_result_lost', {});
	throw lost;
}

// Exported because the speculative staging path in $lib/uploadStage.ts finishes
// its uploads through exactly this endpoint — the only difference being that it
// sends the output params in the body (its session was staged without them).
// Sharing the function keeps one place that classifies a complete-phase failure,
// rather than a second copy that would quietly drift on error handling.
export async function completeUpload(
	apiUrl: string,
	sessionId: string,
	jwt: string | null | undefined,
	onDownloadProgress?: (loaded: number, total: number) => void,
	// Deferred sessions only: the params the server could not be told at stage
	// time. Omitted for chunked uploads, whose session already carries them.
	params?: ChunkedUploadParams,
	// Distinguishes the two callers in reject telemetry.
	source: 'chunked_complete' | 'staged_complete' = 'chunked_complete',
	// Only meaningful when `params` (or the session) carried a targetBytes
	// ceiling. Reported here rather than returned alongside the Blob because
	// both callers already destructure a bare Blob, and a 'floor' outcome is a
	// success — it must not change this function's shape for everyone else.
	onTargetOutcome?: (outcome: TargetOutcome, scale?: number) => void,
	// The file being completed, for reject telemetry only (see trackReject).
	file?: File,
	// Ask core to hold the response until acknowledged (~60 s at most), so a
	// download lost to a drop is fetched again rather than lost after the
	// charge. Only /flow passes it.
	hold = false,
	// Where the request came from, for core's images_processed event (see
	// $lib/apiClient). Only the complete URL carries it: that is the charge.
	client?: string,
	// Core's own time on the request (queue wait included, network excluded).
	onCoreMs?: (ms: number) => void
): Promise<Blob> {
	const q = `session=${encodeURIComponent(sessionId)}`;
	const tag = client ? `&${client}` : '';
	const reportCoreMs = (from: XMLHttpRequest) => {
		const ms = parseInt(from.getResponseHeader('X-Latency-Ms') ?? '', 10);
		if (Number.isFinite(ms)) onCoreMs?.(ms);
	};
	if (!hold) {
		const xhr = await requestResult(
			'POST',
			`${apiUrl}/v1/upload/complete?${q}${tag}`,
			jwt,
			params,
			onDownloadProgress
		);
		reportCoreMs(xhr);
		return readResult(xhr, source, onTargetOutcome, file);
	}

	let xhr: XMLHttpRequest;
	try {
		xhr = await requestResult(
			'POST',
			`${apiUrl}/v1/upload/complete?${q}&hold=1${tag}`,
			jwt,
			params,
			onDownloadProgress
		);
	} catch (err) {
		if (!isRetryable(err)) throw err;
		posthog.capture('upload_result_recovering', { source });
		xhr = await recoverHeldResult(apiUrl, sessionId, jwt, params, err, onDownloadProgress, client);
	}
	// We have the answer, success or failure: let core drop its copy now rather
	// than at its TTL. Fire-and-forget; the TTL is the guarantee.
	void fetch(`${apiUrl}/v1/upload/ack?${q}`, {
		method: 'POST',
		keepalive: true,
		headers: jwt ? { Authorization: `Bearer ${jwt}` } : {}
	}).catch(() => {});
	reportCoreMs(xhr);
	return readResult(xhr, source, onTargetOutcome, file);
}

// The browser is reporting a hard offline state. `navigator.onLine === false`
// is the reliable direction (true doesn't guarantee reachability, but false
// does mean "no network"), which is exactly what we gate the pause on. DevTools'
// "Offline" throttling drives this the same way a real disconnect does.
function isOffline(): boolean {
	return typeof navigator !== 'undefined' && navigator.onLine === false;
}

// Resolves as soon as the browser fires `online` (or immediately if it never
// went offline / exposes no signal). Rejects once we've stayed offline past
// OFFLINE_MAX_WAIT_MS so a permanently-dropped connection fails with a clear
// message instead of hanging on a session the server will eventually reap.
function waitForOnline(maxWaitMs = OFFLINE_MAX_WAIT_MS): Promise<void> {
	if (!isOffline()) return Promise.resolve();
	return new Promise<void>((resolve, reject) => {
		const cleanup = () => {
			window.removeEventListener('online', onOnline);
			clearTimeout(timer);
		};
		const onOnline = () => {
			cleanup();
			resolve();
		};
		const timer = setTimeout(() => {
			cleanup();
			reject(
				new Error(
					`Upload paused: still offline after ${Math.round(maxWaitMs / 60000)} minutes. Please try again.`
				)
			);
		}, maxWaitMs);
		window.addEventListener('online', onOnline);
	});
}

// Wraps a retryable upload op with offline-aware resume. While the browser is
// offline we *pause* (not a retry) and wait for reconnection, then let the
// op run — it re-reads the server's high-water mark each attempt, so a resumed
// chunk picks up exactly where the drop left off. withRetry still handles the
// short online blips (2 quick retries). A give-up that coincides with the
// browser having gone offline again loops back into the wait instead of
// failing, which is what turns "throttle to offline" from a hard error into a
// resume once you're back on. `onRetry` drives the amber "reconnecting" banner.
async function withReconnect<T>(
	op: () => Promise<T>,
	label: string,
	onRetry?: (isRetrying: boolean) => void
): Promise<T> {
	for (;;) {
		if (isOffline()) {
			onRetry?.(true);
			posthog.capture('upload_offline_wait', { label });
			await waitForOnline();
			posthog.capture('upload_offline_resumed', { label });
		}
		try {
			const result = await withRetry(op, label, 2, 1000, onRetry);
			onRetry?.(false);
			return result;
		} catch (err) {
			// Stay in the retrying state and loop back into the wait: we only
			// gave up because the connection dropped, not because the upload is
			// actually broken.
			if (isRetryable(err) && isOffline()) continue;
			onRetry?.(false);
			throw err;
		}
	}
}

// A 404 during the UPLOAD phase means the server no longer has our session: it
// was evicted (its ~12-min sliding TTL lapsed during a long offline stall) or
// never existed. The half-uploaded bytes live only in the server's RAM, so
// there is nothing to resume — the only recovery is a fresh init and a full
// re-send. uploadChunked retries the whole upload once on this (see below).
// Gated on the explicit `sessionExpired` tag rather than a bare 404 so we never
// restart on a complete-phase 404 (a possibly-already-charged completion whose
// response was lost) — re-running that would double-charge and re-process.
function isSessionExpired(err: unknown): boolean {
	return (err as RetryableXhrError | null)?.sessionExpired === true;
}

// One full-upload restart budget for a server-side session loss. A second
// consecutive eviction means either the connection is stalling longer than the
// session TTL every time, or something is persistently wrong — surface the
// error rather than loop re-uploading the whole file forever.
const MAX_SESSION_RESTARTS = 1;

export async function uploadChunked(
	// Accepts a Blob (superclass of File) so callers can pass a reconstructed
	// body for files that misreported size===0 — see $lib/uploadSize.
	file: Blob,
	apiUrl: string,
	params: ChunkedUploadParams,
	callbacks: ChunkedUploadCallbacks = {}
): Promise<Blob> {
	if (callbacks.ahead) {
		const blob = await finishAhead(file, apiUrl, params, callbacks, callbacks.ahead);
		if (blob) return blob;
	}
	for (let restart = 0; ; restart++) {
		try {
			return await runChunkedUpload(file, apiUrl, params, callbacks);
		} catch (err) {
			// Fresh session, full re-send. Progress naturally re-reports from 0
			// (maxLoadedSeen is scoped to runChunkedUpload) — honest, since the
			// server discarded what we'd sent.
			if (isSessionExpired(err) && restart < MAX_SESSION_RESTARTS) {
				posthog.capture('chunked_upload_session_restart', { fileSize: file.size });
				continue;
			}
			throw err;
		}
	}
}

// Finish a file that went ahead. Null means it has to be uploaded after all: it
// never started, it failed quietly, or core no longer had it.
async function finishAhead(
	file: Blob,
	apiUrl: string,
	params: ChunkedUploadParams,
	callbacks: ChunkedUploadCallbacks,
	ahead: NonNullable<ChunkedUploadCallbacks['ahead']>
): Promise<Blob | null> {
	const startedAt = performance.now();
	callbacks.onPhaseChange?.('uploading');
	const sessionId = await ahead((loaded) => callbacks.onUploadProgress?.(loaded, file.size));
	if (!sessionId) return null;
	// Kept so counts of these two events stay comparable with ordinary uploads.
	posthog.capture('chunked_upload_started', { fileSize: file.size, transport: 'ahead' });
	posthog.capture('chunked_upload_all_chunks_sent', {
		fileSize: file.size,
		chunks: 0,
		transport: 'ahead'
	});
	let attempts = 0;
	try {
		return await finishUpload(
			file,
			apiUrl,
			sessionId,
			callbacks,
			{ transport: 'ahead', startedAt, sessionReadyAt: startedAt },
			params,
			() => attempts++
		);
	} catch (err) {
		// Only the FIRST complete can say the session was already gone. After a
		// dropped response a 404 may mean core took it and charged for it, and
		// uploading again would charge twice.
		if ((err as RetryableXhrError)?.status === 404 && attempts === 1) {
			posthog.capture('speculative_miss', { status: 404, surface: 'manual' });
			callbacks.onUploadProgress?.(0, file.size);
			return null;
		}
		throw err;
	}
}

// Ask core for the result and time it: the last step of every upload.
async function finishUpload(
	file: Blob,
	apiUrl: string,
	sessionId: string,
	callbacks: ChunkedUploadCallbacks,
	timing: { transport: string; startedAt: number; sessionReadyAt: number },
	// Deferred sessions only: the others have carried their params since init.
	params?: ChunkedUploadParams,
	onAttempt?: () => void
): Promise<Blob> {
	const { jwt, onPhaseChange, onDownloadProgress, onRetryStateChange, onTargetOutcome } = callbacks;
	const { transport, startedAt, sessionReadyAt } = timing;
	onPhaseChange?.('processing');
	const sentAt = performance.now();
	let downloadStartedAt: number | undefined;
	let coreMs: number | undefined;

	try {
		const blob = await withReconnect(
			() => {
				onAttempt?.();
				return completeUpload(
					apiUrl,
					sessionId,
					jwt,
					(loaded, total) => {
						downloadStartedAt ??= performance.now();
						onPhaseChange?.('downloading');
						onDownloadProgress?.(loaded, total);
					},
					params,
					params ? 'staged_complete' : 'chunked_complete',
					onTargetOutcome,
					file instanceof File ? file : undefined,
					callbacks.holdResult === true,
					callbacks.client,
					(ms) => (coreMs = ms)
				);
			},
			'chunk_complete',
			onRetryStateChange
		);
		const doneAt = performance.now();
		const resultAt = downloadStartedAt ?? doneAt;
		posthog.capture('chunked_upload_completed', {
			fileSize: file.size,
			result_size: blob.size,
			transport,
			init_ms: Math.round(sessionReadyAt - startedAt),
			upload_ms: Math.round(sentAt - sessionReadyAt),
			// Core's work plus one round trip, up to the first bytes of the result.
			process_ms: Math.round(resultAt - sentAt),
			// Core's work alone, as core timed it.
			core_ms: coreMs,
			download_ms: Math.round(doneAt - resultAt),
			total_ms: Math.round(doneAt - startedAt)
		});
		return blob;
	} catch (err) {
		const status = (err as RetryableXhrError)?.status ?? 0;
		const rejectLabel = (err as RetryableXhrError)?.rejectLabel;
		posthog.capture('chunked_upload_failed', {
			fileSize: file.size,
			status,
			// Present only on a pipeline-classified finalize failure — lets the
			// corrupt-image (truncated HEIC) rate be measured on the chunked path too.
			...(rejectLabel ? { reject_label: rejectLabel } : {}),
			...transferProps(err)
		});
		throw err;
	}
}

async function runChunkedUpload(
	file: Blob,
	apiUrl: string,
	params: ChunkedUploadParams,
	callbacks: ChunkedUploadCallbacks
): Promise<Blob> {
	const { jwt, onUploadProgress, onPhaseChange, onRetryStateChange } = callbacks;

	// Stage timings for chunked_upload_completed, in ms. They include any
	// retries and time spent offline: it is the wait the user had.
	const startedAt = performance.now();
	onPhaseChange?.('uploading');
	// init is retried like every other step: a transient 503 (the backend now
	// returns this when auth resolution is momentarily unavailable, rather than
	// silently downgrading identity) or a network drop resumes instead of
	// failing the whole upload before it starts.
	const { sessionId } = await withReconnect(
		() => initSession(apiUrl, file, params, jwt),
		'chunk_init',
		onRetryStateChange
	);
	const sessionReadyAt = performance.now();

	// Highest byte offset reported so far, across every chunk and across any
	// chunk's retries. Progress is clamped up to this, so a retry that
	// re-sends the current chunk from zero can never push the reported total
	// backward (see onUploadProgress's contract above).
	let maxLoadedSeen = 0;
	const reportLoaded = (loaded: number) => {
		if (loaded > maxLoadedSeen) {
			maxLoadedSeen = loaded;
			onUploadProgress?.(maxLoadedSeen, file.size);
		}
	};

	let viaWs = false;
	let wsFellBack = false;
	if (callbacks.transport === 'ws' && wsAvailable()) {
		posthog.capture('chunked_upload_started', { fileSize: file.size, transport: 'ws' });
		try {
			// Progress here is the server's acknowledged offset, not bytes handed
			// to the socket, so the bar never runs ahead of what core holds.
			await wsTransfer({
				apiUrl,
				sessionId,
				file,
				jwt,
				onProgress: reportLoaded,
				onRetryStateChange,
				rejectSource: 'chunked_ws'
			});
			viaWs = true;
		} catch (err) {
			if (!(err instanceof WsBlockedError)) throw err;
			// Nothing reached the session (the socket never said "ready"), so the
			// HTTP loop below starts from 0 on the same session.
			wsFellBack = true;
			posthog.capture('upload_ws_fallback', { fileSize: file.size });
		}
	}

	const chunkSize = wsFellBack ? WS_FALLBACK_CHUNK_BYTES : CHUNK_SIZE_BYTES;
	const totalChunks = Math.ceil(file.size / chunkSize);
	if (!viaWs) {
		posthog.capture('chunked_upload_started', {
			fileSize: file.size,
			chunks: totalChunks,
			...(wsFellBack ? { transport: 'http_fallback' } : {})
		});
	}

	// `offset` is the server-confirmed contiguous high-water mark. Each chunk is
	// sent starting exactly here and, on success, advances to the server's
	// reported offset. A dropped connection mid-chunk is retried in place by
	// withRetry — re-sending the same chunk at the same offset is safe (the
	// server no-ops already-received bytes), which fixes the lost-ACK case the
	// old sequential-index model turned into an unrecoverable 409.
	let offset = viaWs ? file.size : 0;
	while (offset < file.size) {
		const newOffset = await withReconnect(
			async () => {
				const start = offset; // read fresh each attempt (a 409 re-sync below can move it)
				const end = Math.min(start + chunkSize, file.size);
				const slice = file.slice(start, end);
				try {
					return await uploadOneChunkAtOffset(
						apiUrl,
						sessionId,
						start,
						slice,
						jwt,
						(loadedInChunk) => reportLoaded(Math.min(start + loadedInChunk, file.size))
					);
				} catch (err) {
					// Defensive: a 409 gap means client and server disagree on
					// the offset. Re-sync from the server's truth and retry from
					// there. Never fires for a well-behaved client (the server's
					// idempotent-duplicate rule absorbs lost-ACK re-sends), but
					// self-heals rather than hard-failing.
					if ((err as RetryableXhrError)?.status === 409) {
						const e = err as RetryableXhrError;
						offset = e.serverOffset ?? (await getUploadStatus(apiUrl, sessionId, jwt));
						throw xhrError('Resyncing upload offset', { retryable: true });
					}
					// Session evicted server-side mid-upload (its TTL lapsed during
					// a long offline stall). Nothing to resume, so tag it: uploadChunked
					// restarts with a fresh init + full re-send. Safe to restart here —
					// no processing or charge happens until the complete phase.
					if ((err as RetryableXhrError)?.status === 404) {
						throw xhrError('Upload session expired', {
							status: 404,
							sessionExpired: true,
							errorKey: 'session_expired'
						});
					}
					throw err;
				}
			},
			'chunk_upload',
			onRetryStateChange
		);
		offset = newOffset;
	}

	// The socket failed and HTTP then worked: that is the evidence the network
	// blocks WebSocket, rather than the link being bad for everything.
	if (wsFellBack) rememberWsBlocked();
	posthog.capture('chunked_upload_all_chunks_sent', {
		fileSize: file.size,
		chunks: viaWs ? 0 : totalChunks,
		transport: viaWs ? 'ws' : wsFellBack ? 'http_fallback' : 'http'
	});
	return finishUpload(file, apiUrl, sessionId, callbacks, {
		transport: viaWs ? 'ws' : wsFellBack ? 'http_fallback' : 'http',
		startedAt,
		sessionReadyAt
	});
}
