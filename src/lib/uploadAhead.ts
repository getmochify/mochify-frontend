// Upload-ahead for ImageUpload: send a photo when it is ADDED, so that pressing
// Convert only has to hand core the output settings. Median tool-page visitor
// waits 3-4 s between the two, and from Asia (most of the traffic) the upload is
// about half of a conversion.
//
// Same mechanism as /flow's staging ($lib/uploadStage, docs/speculative-upload.md):
// a deferred /v1/upload/init, the bytes over $lib/uploadWs, and the params at
// /v1/upload/complete, which is where the charge happens. Nothing here charges.
// It differs in what drives it: /flow stages a fixed batch at submit, whereas
// here files come and go, and a queue of any length can sit behind the tray.
//
// So it is a small sliding WINDOW, never the whole tray: core keeps these bytes
// in RAM, and every guest on the site shares one 512 MB budget for them
// (kMaxAnonymousBufferedBytes). A slot frees when the run takes a file, so a
// long batch keeps uploading its next files while the current ones convert.
//
// Fails SOFT, always: any problem means claim() answers null and the file takes
// the ordinary upload. WebSocket only; where it is blocked nothing goes ahead.
import { posthog } from '$lib/analytics';
import { wsAvailable } from '$lib/uploadWs';
import { effectiveSize, uploadBodyOf } from '$lib/uploadSize';
import { abortStaged, shouldSpeculate, stageOneWs, STAGE_MAX_BYTES_WS } from '$lib/uploadStage';

/** Uploading at once. Matches ImageUpload's own CONCURRENT_UPLOADS. */
const MAX_ACTIVE = 2;
/** Sent or being sent, and not yet taken by a run. */
const MAX_WAITING_FILES = 4;
const MAX_WAITING_BYTES = 60 * 1024 * 1024;
// Core drops a finished, unclaimed upload after 120 s (kUnclaimedTtl). Past this
// it is treated as gone, which saves a request that could only answer 404.
const READY_FOR_MS = 110_000;

interface Entry {
	jwt: string | null;
	size: number;
	cancel: AbortController;
	loaded: number;
	onProgress?: (loaded: number) => void;
	onRetryStateChange?: (retrying: boolean) => void;
	done: Promise<string | null>;
	/** Set once every byte is in. */
	ready?: { sessionId: string; at: number };
}

export interface ClaimCallbacks {
	/** Bytes core holds for this file so far, starting with what went ahead. */
	onProgress?: (loaded: number) => void;
	onRetryStateChange?: (retrying: boolean) => void;
}

export class UploadAhead {
	#apiUrl: string;
	#files: File[] = [];
	#jwt: string | null = null;
	#allowed = false;
	/** Sent ahead and not yet taken. */
	#waiting = new Map<File, Entry>();
	#active = 0;
	/** Files that had their one chance: taken by a run, cancelled or failed. */
	#spent = new WeakSet<File>();
	/** A condition (busy server, blocked socket) that would hit the next file too. */
	#stopped = false;

	constructor(apiUrl: string) {
		this.#apiUrl = apiUrl;
	}

	/**
	 * Match what is in the tray. Files that left it are cancelled and dropped from
	 * core; new ones start once there is room, and only while `allowed`.
	 */
	sync(files: readonly File[], jwt: string | null, allowed: boolean): void {
		this.#files = [...files];
		this.#jwt = jwt;
		this.#allowed = allowed;
		const inTray = new Set(files);
		this.#drop([...this.#waiting.keys()].filter((f) => !inTray.has(f)));
		this.#pump();
	}

	/**
	 * Take over `file` for a run: its session id once every byte is in, or null
	 * for "upload it the ordinary way". Never rejects. From here on the session is
	 * the caller's, and a file that had not started never will.
	 */
	async claim(
		file: File,
		jwt: string | null,
		{ onProgress, onRetryStateChange }: ClaimCallbacks = {}
	): Promise<string | null> {
		const entry = this.#waiting.get(file);
		this.#spent.add(file);
		if (!entry) return null;
		const expired = entry.ready && performance.now() - entry.ready.at > READY_FOR_MS;
		// Core binds a signed-in upload to that account. One sent as a guest may be
		// finished by anyone holding its id, and is charged to whoever finishes it.
		const otherAccount = entry.jwt !== null && entry.jwt !== jwt;
		if (expired || otherAccount) {
			this.#drop([file]);
			this.#pump();
			return null;
		}
		this.#waiting.delete(file);
		entry.onProgress = onProgress;
		entry.onRetryStateChange = onRetryStateChange;
		onProgress?.(entry.loaded);
		this.#pump();
		return entry.done;
	}

	/** Drop everything no run has taken: the page or the component is going away. */
	cancelAll(): void {
		this.#allowed = false;
		this.#drop([...this.#waiting.keys()]);
	}

	#drop(files: File[]): void {
		if (files.length === 0) return;
		let bytes = 0;
		for (const file of files) {
			const entry = this.#waiting.get(file);
			if (!entry) continue;
			this.#waiting.delete(file);
			this.#spent.add(file);
			bytes += entry.loaded;
			if (entry.ready) abortStaged(this.#apiUrl, entry.ready.sessionId, entry.jwt);
			else entry.cancel.abort();
		}
		posthog.capture('upload_ahead_unused', { files: files.length, bytes });
	}

	#pump(): void {
		if (!this.#allowed || this.#stopped || !wsAvailable() || !shouldSpeculate()) return;
		let bytes = 0;
		for (const entry of this.#waiting.values()) bytes += entry.size;
		for (const file of this.#files) {
			if (this.#active >= MAX_ACTIVE || this.#waiting.size >= MAX_WAITING_FILES) return;
			if (this.#spent.has(file) || this.#waiting.has(file)) continue;
			const size = effectiveSize(file);
			if (size === 0 || size > STAGE_MAX_BYTES_WS) continue;
			// Stop rather than skip to a smaller one: a run takes files in order.
			if (bytes + size > MAX_WAITING_BYTES) return;
			bytes += size;
			this.#start(file, size);
		}
	}

	#start(file: File, size: number): void {
		const entry: Entry = {
			jwt: this.#jwt,
			size,
			cancel: new AbortController(),
			loaded: 0,
			done: Promise.resolve(null)
		};
		this.#active++;
		this.#waiting.set(file, entry);
		entry.done = this.#send(file, entry).finally(() => {
			this.#active--;
			this.#pump();
		});
	}

	async #send(file: File, entry: Entry): Promise<string | null> {
		const outcome = await stageOneWs(
			this.#apiUrl,
			uploadBodyOf(file),
			entry.jwt,
			(delta) => {
				entry.loaded += delta;
				entry.onProgress?.(entry.loaded);
			},
			(retrying) => entry.onRetryStateChange?.(retrying),
			entry.cancel.signal
		).catch(() => 'blocked' as const);

		const sessionId = typeof outcome === 'string' ? null : outcome.sessionId;
		if (sessionId) {
			entry.ready = { sessionId, at: performance.now() };
			return sessionId;
		}
		if (entry.cancel.signal.aborted) return null;
		// A refusal is about this one file: the ordinary upload is refused the same
		// way and reports it. Anything else would meet the next file as well.
		if (typeof outcome === 'string' || !outcome.rejection) this.#stopped = true;
		if (this.#waiting.get(file) === entry) this.#waiting.delete(file);
		this.#spent.add(file);
		return null;
	}
}
