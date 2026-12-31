// Reads and removes the metadata in a PDF, in the browser (content-ops scope
// 2026-12-31, B1). Runs in workers/pdfMeta.worker.ts; nothing here touches
// the DOM, so it also runs under Node for testing.
//
// The cleaned file is always written from scratch, never appended to, and
// only holds objects the current document still uses. Both matter: a PDF
// that was edited and saved keeps its earlier versions, old author names
// included, and pdf-lib by itself would copy those leftovers across.
//
// pdf-lib's PDFDocument is not used. It adds a Producer and dates of its own
// and creates objects on load; the parser and writer under it do neither.
import {
	PDFArray,
	PDFDict,
	PDFHexString,
	PDFInvalidObject,
	PDFName,
	PDFParser,
	PDFRawStream,
	PDFRef,
	PDFStreamWriter,
	PDFString,
	PDFWriter,
	decodePDFRawStream,
	type PDFContext,
	type PDFObject
} from 'pdf-lib';
import { parseXmp } from '$lib/exif/decoders';

export type PdfField = { label: string; value: string };

/** What the tool removes. */
export type FoundId = 'properties' | 'xmp' | 'objects' | 'private' | 'thumbnails' | 'versions';
export type Found = { id: FoundId; count: number; fields: PdfField[] };

/** What it reports and leaves alone. */
export type LeftId = 'comments' | 'attachments' | 'forms' | 'scripts' | 'photos' | 'signatures';
export type Left = { id: LeftId; count: number; names: string[] };

export type PdfReport = {
	pages: number;
	signed: boolean;
	found: Found[];
	left: Left[];
	/** The PDF/A label, kept because archives and courts check for it. */
	pdfa?: string;
};

export type PdfErrorCode = 'not-pdf' | 'locked' | 'damaged';
export class PdfError extends Error {
	constructor(public code: PdfErrorCode) {
		super(code);
	}
}

const N = (s: string) => PDFName.of(s);
const PDFA_NS = 'http://www.aiim.org/pdfa/ns/id/';

const latin1 = (b: Uint8Array) => {
	let s = '';
	for (let i = 0; i < b.length; i += 32768)
		s += String.fromCharCode(...b.subarray(i, Math.min(b.length, i + 32768)));
	return s;
};

function isPdf(b: Uint8Array): boolean {
	return latin1(b.subarray(0, 1024)).includes('%PDF-');
}

function countStartxref(b: Uint8Array): number {
	let n = 0;
	const sig = [115, 116, 97, 114, 116, 120, 114, 101, 102];
	outer: for (let i = b.indexOf(115); i >= 0; i = b.indexOf(115, i + 1)) {
		for (let k = 1; k < 9; k++) if (b[i + k] !== sig[k]) continue outer;
		n++;
	}
	return n;
}

/** How many times the file was saved on top of itself. */
function earlierVersions(b: Uint8Array, ctx: PDFContext): number {
	// "startxref", once per save. A web-optimized (linearized) file has one
	// extra from the start, and a PDF attached to this one brings its own.
	let n = countStartxref(b) - 1;
	if (latin1(b.subarray(0, 2048)).includes('/Linearized')) n--;
	if (n > 0)
		for (const [, o] of ctx.enumerateIndirectObjects())
			if (o instanceof PDFRawStream) n -= countStartxref(o.contents);
	return Math.max(0, n);
}

/**
 * pdf-lib forgets the trailer's entries when a later cross-reference stream
 * leaves them out, which every web-optimized file does. That would hide the
 * properties, and that a file is locked. Keep the last value seen instead.
 */
function keepTrailer(ctx: PDFContext): void {
	let kept = ctx.trailerInfo;
	Object.defineProperty(ctx, 'trailerInfo', {
		configurable: true,
		enumerable: true,
		get: () => kept,
		set: (next: typeof kept) => {
			const given = Object.entries(next).filter(([, v]) => v);
			kept = { ...kept, ...Object.fromEntries(given) };
		}
	});
}

async function parse(bytes: Uint8Array): Promise<PDFContext> {
	if (!isPdf(bytes)) throw new PdfError('not-pdf');
	let ctx: PDFContext;
	const warn = console.warn;
	console.warn = () => {}; // pdf-lib logs file offsets for every oddity
	try {
		const parser = PDFParser.forBytesWithOptions(bytes, Infinity, false);
		keepTrailer((parser as unknown as { context: PDFContext }).context);
		ctx = await parser.parseDocument();
	} catch {
		// An encrypted file can stop the parser before it reaches the trailer
		// that says so. The trailer itself is never encrypted.
		throw new PdfError(
			/\/Encrypt\s*(?:\d+\s+\d+\s+R|<<)/.test(latin1(bytes)) ? 'locked' : 'damaged'
		);
	} finally {
		console.warn = warn;
	}
	if (ctx.trailerInfo.Encrypt) throw new PdfError('locked');
	const root = ctx.trailerInfo.Root && ctx.lookup(ctx.trailerInfo.Root);
	if (!(root instanceof PDFDict)) throw new PdfError('damaged');
	return ctx;
}

type Visit = (dict: PDFDict, stream?: PDFRawStream) => void;

/**
 * Every object the document uses, found by following references from the
 * catalog. `visit` sees each dictionary before its entries are followed, so
 * what it deletes is not reached.
 */
function walk(ctx: PDFContext, visit: Visit): Set<PDFRef> {
	const seen = new Set<PDFRef>();
	const stack: PDFObject[] = [ctx.trailerInfo.Root!];
	let missing = false;
	while (stack.length) {
		const o = stack.pop()!;
		if (o instanceof PDFRef) {
			if (seen.has(o)) continue;
			const target = ctx.lookup(o);
			if (!target) {
				missing = true; // allowed: a dangling reference means null
				continue;
			}
			seen.add(o);
			stack.push(target);
		} else if (o instanceof PDFDict) {
			visit(o);
			for (const [, v] of o.entries()) stack.push(v);
		} else if (o instanceof PDFArray) {
			for (let i = 0; i < o.size(); i++) stack.push(o.get(i));
		} else if (o instanceof PDFRawStream) {
			visit(o.dict, o);
			for (const [, v] of o.dict.entries()) stack.push(v);
		} else if (o instanceof PDFInvalidObject) {
			// Its references cannot be followed, so a rewrite could lose a page.
			throw new PdfError('damaged');
		}
	}
	// References to nowhere next to something unreadable: likely the same thing.
	if (missing && ctx.enumerateIndirectObjects().some(([, o]) => o instanceof PDFInvalidObject))
		throw new PdfError('damaged');
	return seen;
}

/** An entry, with any reference followed. Never throws on an odd type. */
const at = (ctx: PDFContext, d: PDFDict, key: string): PDFObject | undefined => {
	const v = d.get(N(key));
	return v instanceof PDFRef ? ctx.lookup(v) : v;
};
const nameAt = (ctx: PDFContext, d: PDFDict, key: string): string => {
	const v = at(ctx, d, key);
	return v instanceof PDFName ? v.decodeText() : '';
};
const textOf = (o: PDFObject | undefined): string => {
	if (o instanceof PDFString || o instanceof PDFHexString) {
		try {
			return o.decodeText().replaceAll('\0', '').trim();
		} catch {
			return o.asString();
		}
	}
	if (o instanceof PDFName) return o.decodeText();
	return '';
};

const isXmp = (ctx: PDFContext, o: PDFObject | undefined): o is PDFRawStream =>
	o instanceof PDFRawStream &&
	(nameAt(ctx, o.dict, 'Type') === 'Metadata' || nameAt(ctx, o.dict, 'Subtype') === 'XML');

function streamText(s: PDFRawStream): string {
	let b: Uint8Array;
	try {
		b = decodePDFRawStream(s).decode();
	} catch {
		return '';
	}
	const enc = b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : b[0] === 0xff ? 'utf-16le' : 'utf-8';
	return new TextDecoder(enc).decode(b);
}

const DATE = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?/;
const showDate = (s: string) => {
	const m = DATE.exec(s);
	if (!m) return s;
	const day = [m[1], m[2], m[3]].filter(Boolean).join('-');
	return m[4] ? `${day} ${m[4]}:${m[5] ?? '00'}` : day;
};
const LABEL: Record<string, string> = {
	Creator: 'Made with',
	Producer: 'PDF software',
	CreationDate: 'Created',
	ModDate: 'Changed',
	creator: 'Author',
	CreatorTool: 'Made with',
	CreateDate: 'Created',
	ModifyDate: 'Changed',
	MetadataDate: 'Metadata changed',
	title: 'Title',
	description: 'Description',
	subject: 'Keywords',
	DocumentID: 'Document ID',
	InstanceID: 'Instance ID',
	OriginalDocumentID: 'Original document ID',
	History: 'Edit history',
	DerivedFrom: 'Made from'
};
const label = (key: string) =>
	LABEL[key] ?? key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
const clip = (s: string) => (s.length > 300 ? `${s.slice(0, 300)}…` : s);

function pdfaOf(text: string): { part: string; level: string; rev: string } | null {
	const p = parseXmp(text).filter((x) => x.ns === PDFA_NS);
	const get = (n: string) => p.find((x) => x.name === n)?.value.trim() ?? '';
	const part = get('part');
	return /^\d$/.test(part)
		? {
				part,
				level: get('conformance').replace(/[^A-Za-z]/g, ''),
				rev: get('rev').replace(/\D/g, '')
			}
		: null;
}

/** Whether a JPEG or JPEG 2000 picture holds its own camera metadata. */
function hasPhotoMetadata(s: PDFRawStream, ctx: PDFContext): boolean {
	const f = at(ctx, s.dict, 'Filter');
	const names =
		f instanceof PDFArray
			? f.asArray().map((x) => textOf(x instanceof PDFRef ? ctx.lookup(x) : x))
			: [textOf(f)];
	const b = s.contents;
	if (names.length !== 1) return false;
	if (names[0] === 'JPXDecode') return latin1(b).includes('<x:xmpmeta');
	if (names[0] !== 'DCTDecode' && names[0] !== 'DCT') return false;
	for (let i = 2; i + 4 < b.length && b[i] === 0xff;) {
		const m = b[i + 1];
		if (m === 0xda || m === 0xd9) break;
		if (m === 0xff) {
			i++;
			continue;
		}
		const len = (b[i + 2] << 8) | b[i + 3];
		const head = latin1(b.subarray(i + 4, i + 34));
		if (
			(m === 0xe1 && (head.startsWith('Exif') || head.startsWith('http://ns.adobe.com/'))) ||
			(m === 0xed && head.startsWith('Photoshop')) ||
			(m === 0xeb && head.includes('jumb'))
		)
			return true;
		i += 2 + len;
	}
	return false;
}

const MARKUP = new Set(
	'Text FreeText Line Square Circle Polygon PolyLine Highlight Underline Squiggly StrikeOut Caret Stamp Ink FileAttachment Sound Redact'.split(
		' '
	)
);

function pageCount(ctx: PDFContext): number {
	const root = ctx.lookup(ctx.trailerInfo.Root!) as PDFDict;
	const seen = new Set<PDFObject>();
	const stack = [at(ctx, root, 'Pages')];
	let n = 0;
	while (stack.length) {
		const node = stack.pop();
		if (!(node instanceof PDFDict) || seen.has(node)) continue;
		seen.add(node);
		const kids = at(ctx, node, 'Kids');
		if (kids instanceof PDFArray)
			for (const k of kids.asArray()) stack.push(k instanceof PDFRef ? ctx.lookup(k) : k);
		else n++;
	}
	return n;
}

function report(ctx: PDFContext, versions: number): PdfReport {
	const found: Found[] = [];
	const add = (id: FoundId, count: number, fields: PdfField[] = []) => {
		if (count) found.push({ id, count, fields });
	};

	const infoObj = ctx.trailerInfo.Info;
	const info = infoObj instanceof PDFRef ? ctx.lookup(infoObj) : infoObj;
	const props: PdfField[] = [];
	if (info instanceof PDFDict)
		for (const [k, v] of info.entries()) {
			const value = textOf(v instanceof PDFRef ? ctx.lookup(v) : v);
			if (value) props.push({ label: label(k.decodeText()), value: clip(showDate(value)) });
		}

	const root = ctx.lookup(ctx.trailerInfo.Root!) as PDFDict;
	const docXmp = at(ctx, root, 'Metadata');
	const xmpFields: PdfField[] = [];
	let xmp = 0;
	let pdfa: string | undefined;
	if (isXmp(ctx, docXmp)) {
		const text = streamText(docXmp);
		const id = pdfaOf(text);
		if (id) pdfa = `PDF/A-${id.part}${id.level.toLowerCase()}`;
		for (const p of parseXmp(text))
			if (p.ns !== PDFA_NS && p.value)
				xmpFields.push({ label: label(p.name), value: clip(p.value) });
		// A packet that cannot be read still counts as one thing to remove.
		xmp = xmpFields.length || (id ? 0 : 1);
	}

	let objects = 0;
	let thumbs = 0;
	const priv = new Map<string, number>();
	let privCount = 0;
	const authors = new Set<string>();
	const signers = new Set<string>();
	const files = new Set<string>();
	const n = { comments: 0, attachments: 0, forms: 0, scripts: 0, photos: 0, signatures: 0 };

	walk(ctx, (d, stream) => {
		if (d !== root && isXmp(ctx, at(ctx, d, 'Metadata'))) objects++;
		const pi = at(ctx, d, 'PieceInfo');
		if (pi instanceof PDFDict) {
			privCount++;
			for (const k of pi.keys()) priv.set(k.decodeText(), (priv.get(k.decodeText()) ?? 0) + 1);
		}
		if (isPage(ctx, d) && at(ctx, d, 'Thumb') instanceof PDFRawStream) thumbs++;

		const sub = nameAt(ctx, d, 'Subtype');
		if (MARKUP.has(sub) && d.has(N('Rect'))) {
			n.comments++;
			const who = textOf(at(ctx, d, 'T'));
			if (who) authors.add(clip(who));
		}
		if (at(ctx, d, 'EF') instanceof PDFDict) {
			n.attachments++;
			const name = textOf(at(ctx, d, 'UF')) || textOf(at(ctx, d, 'F'));
			if (name) files.add(clip(name));
		}
		if (nameAt(ctx, d, 'S') === 'JavaScript') n.scripts++;
		if (isSignature(d)) {
			n.signatures++;
			const who = textOf(at(ctx, d, 'Name'));
			if (who) signers.add(clip(who));
		}
		if (stream && sub === 'Image' && hasPhotoMetadata(stream, ctx)) n.photos++;
	});
	n.forms = filledFields(ctx, root);

	add('properties', props.length, props);
	add('xmp', xmp, xmpFields);
	add('objects', objects);
	add(
		'private',
		privCount,
		[...priv].map(([k, c]) => ({ label: k, value: String(c) }))
	);
	add('thumbnails', thumbs);
	add('versions', versions);

	const names: Partial<Record<LeftId, Set<string>>> = {
		comments: authors,
		attachments: files,
		signatures: signers
	};
	const left = (Object.keys(n) as LeftId[])
		.filter((id) => n[id])
		.map((id) => ({ id, count: n[id], names: [...(names[id] ?? [])].slice(0, 10) }));
	return { pages: pageCount(ctx), signed: n.signatures > 0, found, left, pdfa };
}

const isPage = (ctx: PDFContext, d: PDFDict) =>
	nameAt(ctx, d, 'Type') === 'Page' || (d.has(N('Parent')) && d.has(N('MediaBox')));

const isSignature = (d: PDFDict) => d.has(N('ByteRange')) && d.has(N('Contents'));

/** Form fields holding something. Children inherit their parent's type. */
function filledFields(ctx: PDFContext, root: PDFDict): number {
	const form = at(ctx, root, 'AcroForm');
	if (!(form instanceof PDFDict)) return 0;
	const seen = new Set<PDFObject>();
	const stack: { o?: PDFObject; ft: string }[] = [{ o: at(ctx, form, 'Fields'), ft: '' }];
	let n = 0;
	while (stack.length) {
		const { o, ft } = stack.pop()!;
		if (!o || seen.has(o)) continue;
		seen.add(o);
		if (o instanceof PDFArray) {
			for (const k of o.asArray()) stack.push({ o: k instanceof PDFRef ? ctx.lookup(k) : k, ft });
			continue;
		}
		if (!(o instanceof PDFDict)) continue;
		const type = nameAt(ctx, o, 'FT') || ft;
		const v = at(ctx, o, 'V');
		if (type !== 'Sig' && v) {
			const text = textOf(v);
			const filled = v instanceof PDFArray ? v.size() > 0 : v instanceof PDFRawStream || !!text;
			if (filled && !(type === 'Btn' && text === 'Off')) n++;
		}
		stack.push({ o: at(ctx, o, 'Kids'), ft: type });
	}
	return n;
}

export async function readPdf(bytes: Uint8Array): Promise<PdfReport> {
	const ctx = await parse(bytes);
	return report(ctx, earlierVersions(bytes, ctx));
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
};

/**
 * The cleaned file and what a fresh read of it finds. Throws 'damaged' if the
 * new file does not hold the same pages and the same content.
 */
export async function cleanPdf(
	bytes: Uint8Array
): Promise<{ bytes: Uint8Array; after: PdfReport }> {
	const ctx = await parse(bytes);
	const root = ctx.lookup(ctx.trailerInfo.Root!) as PDFDict;
	const pages = pageCount(ctx);

	const docXmp = at(ctx, root, 'Metadata');
	const pdfa = isXmp(ctx, docXmp) ? pdfaOf(streamText(docXmp)) : null;

	const keep = walk(ctx, (d) => {
		if (isXmp(ctx, at(ctx, d, 'Metadata'))) d.delete(N('Metadata'));
		if (at(ctx, d, 'PieceInfo') instanceof PDFDict) {
			d.delete(N('PieceInfo'));
			d.delete(N('LastModified')); // only there to date the private data
		}
		if (isPage(ctx, d)) {
			d.delete(N('Thumb'));
			d.delete(N('LastModified'));
		}
	});

	for (const [ref] of ctx.enumerateIndirectObjects()) if (!keep.has(ref)) ctx.delete(ref);
	ctx.largestObjectNumber = [...keep].reduce((n, ref) => Math.max(n, ref.objectNumber), 0);
	// Object streams are unpacked while parsing. Pack them again only if the
	// original had them, so an old-style PDF stays readable by old software.
	const hadObjectStreams = latin1(bytes).includes('/ObjStm');

	if (pdfa) {
		const xml =
			'<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">' +
			'<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
			`<rdf:Description rdf:about="" xmlns:pdfaid="${PDFA_NS}"><pdfaid:part>${pdfa.part}</pdfaid:part>` +
			(pdfa.level ? `<pdfaid:conformance>${pdfa.level}</pdfaid:conformance>` : '') +
			(pdfa.rev ? `<pdfaid:rev>${pdfa.rev}</pdfaid:rev>` : '') +
			'</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
		const dict = ctx.obj({ Type: 'Metadata', Subtype: 'XML' }) as PDFDict;
		root.set(N('Metadata'), ctx.register(PDFRawStream.of(dict, new TextEncoder().encode(xml))));
	}

	const id = PDFHexString.of(
		[...crypto.getRandomValues(new Uint8Array(16))]
			.map((b) => b.toString(16).padStart(2, '0'))
			.join('')
	);
	ctx.trailerInfo.Info = undefined;
	ctx.trailerInfo.ID = ctx.obj([id, id]);

	const version = /%PDF-(\d\.\d)/.exec(latin1(bytes.subarray(0, 1024)))?.[1];
	const out = await (
		hadObjectStreams
			? PDFStreamWriter.forContext(ctx, Infinity)
			: PDFWriter.forContext(ctx, Infinity)
	).serializeToBuffer();
	// The writer always says 1.7. Same length, so no offset moves.
	if (version) for (let i = 0; i < 3; i++) out[5 + i] = version.charCodeAt(i);

	// Read the new file back, from its bytes.
	const next = await parse(out);
	const after = report(next, earlierVersions(out, next));
	if (after.pages !== pages) throw new PdfError('damaged');
	for (const ref of keep) {
		const a = ctx.lookup(ref);
		const b = next.lookup(ref);
		if (!b) throw new PdfError('damaged');
		if (
			a instanceof PDFRawStream &&
			!(b instanceof PDFRawStream && sameBytes(a.contents, b.contents))
		)
			throw new PdfError('damaged');
	}
	return { bytes: out, after };
}
