// Reads and cleans PDFs off the main thread: parsing a large one takes long
// enough to freeze the page. One request at a time; see $lib/pdfMeta/pdf.ts.
import { PdfError, cleanPdf, readPdf, type PdfErrorCode, type PdfReport } from '$lib/pdfMeta/pdf';

export type PdfMetaRequest = { op: 'read' | 'clean'; buffer: ArrayBuffer };
export type PdfMetaResponse =
	{ ok: true; report: PdfReport; buffer?: ArrayBuffer } | { ok: false; code: PdfErrorCode };

// See zip.worker.ts for why `self` is cast.
const ctx = self as unknown as Worker;

ctx.onmessage = async (event: MessageEvent<PdfMetaRequest>) => {
	const { op, buffer } = event.data;
	try {
		const bytes = new Uint8Array(buffer);
		if (op === 'read') {
			ctx.postMessage({ ok: true, report: await readPdf(bytes) } satisfies PdfMetaResponse);
		} else {
			const { bytes: out, after } = await cleanPdf(bytes);
			const clean = out.buffer as ArrayBuffer;
			ctx.postMessage({ ok: true, report: after, buffer: clean } satisfies PdfMetaResponse, [
				clean
			]);
		}
	} catch (e) {
		const code = e instanceof PdfError ? e.code : 'damaged';
		ctx.postMessage({ ok: false, code } satisfies PdfMetaResponse);
	}
};
