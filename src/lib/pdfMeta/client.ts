// The page's side of workers/pdfMeta.worker.ts: one file at a time.
import type { PdfMetaRequest, PdfMetaResponse } from '$lib/workers/pdfMeta.worker';
import type { PdfReport } from './pdf';

export type PdfFailure = 'not-pdf' | 'locked' | 'damaged' | 'memory';
export type PdfResult =
	{ ok: true; report: PdfReport; blob?: Blob } | { ok: false; code: PdfFailure };

export class PdfMetaClient {
	private worker: Worker | null = null;

	async run(op: PdfMetaRequest['op'], file: File): Promise<PdfResult> {
		let buffer: ArrayBuffer;
		try {
			buffer = await file.arrayBuffer();
		} catch {
			return { ok: false, code: 'damaged' };
		}
		const worker = (this.worker ??= new Worker(
			new URL('../workers/pdfMeta.worker.ts', import.meta.url),
			{ type: 'module' }
		));
		return new Promise((resolve) => {
			worker.onmessage = (e: MessageEvent<PdfMetaResponse>) => {
				const r = e.data;
				resolve(
					r.ok
						? {
								ok: true,
								report: r.report,
								blob: r.buffer && new Blob([r.buffer], { type: 'application/pdf' })
							}
						: r
				);
			};
			// The worker itself died, most likely out of memory. The next file
			// gets a new one.
			worker.onerror = () => {
				this.close();
				resolve({ ok: false, code: 'memory' });
			};
			worker.postMessage({ op, buffer } satisfies PdfMetaRequest, [buffer]);
		});
	}

	close() {
		this.worker?.terminate();
		this.worker = null;
	}
}
