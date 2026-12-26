// Files off the clipboard: a screenshot, "Copy image" in a browser, or files
// copied in Finder or Explorer.

const EXT_BY_TYPE: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/svg+xml': 'svg'
};

// What browsers call image data that never had a file name.
const UNNAMED = /^image\.\w+$/i;

const stem = (name: string) => name.replace(/\.[^.]+$/, '');

/**
 * Copied files often travel with their own names (or paths) as text. Any other
 * text is what the person meant to paste: Word and Excel put a picture of the
 * selection beside the words.
 */
function isOnlyFileNames(text: string, files: File[]): boolean {
	const names = new Set(
		files.flatMap((f) => [f.name.normalize('NFC'), stem(f.name).normalize('NFC')])
	);
	return text
		.split(/[\r\n]+/)
		.map((line) => line.trim().normalize('NFC'))
		.filter(Boolean)
		.every((line) => names.has(line) || names.has(line.split(/[\\/]/).pop() ?? ''));
}

/** The files a paste is about, or none when it should stay an ordinary text paste. */
export function filesFromPaste(data: DataTransfer | null): File[] {
	const files = Array.from(data?.files ?? []);
	if (!data || files.length === 0) return [];
	return isOnlyFileNames(data.getData('text/plain'), files) ? files : [];
}

let pastedCount = 0;

/**
 * Every pasted screenshot arrives as `image.png`, so give each its own name:
 * the plan is matched to files by name, and so are the results.
 */
export function nameIfUnnamed(file: File): File {
	if (file.name && !UNNAMED.test(file.name)) return file;
	const ext = EXT_BY_TYPE[file.type] ?? file.type.split('/')[1] ?? 'png';
	return new File([file], `pasted-${++pastedCount}.${ext}`, {
		type: file.type,
		lastModified: file.lastModified
	});
}
