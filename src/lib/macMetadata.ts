// macOS "AppleDouble" sidecars: when a Mac copies files to a drive or into a
// zip that cannot hold extended attributes, it writes `._NAME` beside each
// `NAME` to carry them. They keep the real file's extension (`._IMG_1234.HEIC`),
// so the browser types them as images and every extension check accepts them,
// but they hold no pixels — core refuses the first 4 KB as `unsupported-format`.
// Whole folders of them arrive from USB sticks and SD cards, almost always next
// to the real files, so they are dropped at intake instead of uploaded to fail.
export function isMacMetadataFile(f: File): boolean {
	return f.name.startsWith('._');
}

// Apple binary property lists ("bplist00") under an image name or type. Seen
// 2026-12-22 on the /flow WebSocket path as three 135-byte "images" in one
// drop, which core refused as unsupported-format. Probably iCloud placeholder
// stubs, but the name cannot be relied on: a `.icloud` name never gets past the
// extension checks, so these arrived looking like images. Only the bytes tell.
const BPLIST_MAGIC = [0x62, 0x70, 0x6c, 0x69, 0x73, 0x74, 0x30, 0x30]; // "bplist00"

// Real stubs are a few hundred bytes. Above this, skip the read: no photo
// starts with a plist, and a large cloud file should not be touched here.
const BPLIST_SNIFF_MAX_BYTES = 64 * 1024;

export async function isApplePlistFile(f: File): Promise<boolean> {
	if (f.size < BPLIST_MAGIC.length || f.size > BPLIST_SNIFF_MAX_BYTES) return false;
	try {
		const head = new Uint8Array(await f.slice(0, BPLIST_MAGIC.length).arrayBuffer());
		return BPLIST_MAGIC.every((b, i) => head[i] === b);
	} catch {
		// Unreadable: not ours to judge. The existing paths report it.
		return false;
	}
}

/** `files` without the AppleDouble sidecars and plist stubs, and how many were dropped. */
export async function withoutMacMetadata(
	files: File[]
): Promise<{ kept: File[]; skipped: number }> {
	const isPlist = await Promise.all(files.map(isApplePlistFile));
	const kept = files.filter((f, i) => !isMacMetadataFile(f) && !isPlist[i]);
	return { kept, skipped: files.length - kept.length };
}

// Shown only when a drop held nothing else: a batch that silently shrank by its
// sidecars needs no explanation, a drop that silently did nothing does.
export const MAC_METADATA_ONLY_MESSAGE =
	'Those are macOS metadata or iCloud placeholder files, not images. For "._" files, upload the file with the same name without the "._" prefix; for placeholders, open or download the original first, then add it.';
