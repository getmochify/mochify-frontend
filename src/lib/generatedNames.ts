// File names for AI-generated images. Core's ZIP names its entries by what they
// are (`original.png`, `2336w.webp`), which says nothing once they are sitting
// in a downloads folder, so they are renamed after the picture.

// Words that open a description without saying what is in it, and the ones the
// subject stops at ("a red mug ON a table").
const LEADING = new Set(['a', 'an', 'the', 'one', 'single', 'some', 'photo', 'image', 'of']);
const STOP = new Set(
	'in on at with by under over beside against near from for to into during centred centered and'.split(
		' '
	)
);
const MAX_WORDS = 5;

/** The subject of an (English) generation prompt: "a-red-mug-on…" → "red-mug". */
export function subjectSlug(prompt: string): string {
	const words = (
		prompt
			.normalize('NFKD')
			.replace(/[\u0300-\u036f'’]/g, '')
			.split(/[.,;:!?]/)
			.find((part) => /[a-z0-9]/i.test(part)) ?? ''
	)
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter(Boolean);
	while (words.length > 1 && LEADING.has(words[0])) words.shift();
	// From the second word on, so a prompt that opens with one still gets a name.
	const stop = words.findIndex((w, i) => i > 0 && STOP.has(w));
	const subject = words.slice(0, stop === -1 ? MAX_WORDS : Math.min(stop, MAX_WORDS));
	return subject.join('-').slice(0, 60) || 'mochify-image';
}

/**
 * Core's entry names mapped to the names to save under. The width is kept only
 * when it tells two files apart, and "original" only when there are exports
 * beside it.
 */
export function generatedNames(entries: string[], prompt: string): Record<string, string> {
	const slug = subjectSlug(prompt);
	const widths = new Set(entries.map((n) => n.match(/^(\d+)w\./)?.[1]).filter(Boolean));
	return Object.fromEntries(
		entries.map((n) => {
			const ext = n.split('.').pop()?.toLowerCase() ?? 'png';
			const width = n.match(/^(\d+)w\./)?.[1];
			const suffix = width
				? widths.size > 1
					? `-${width}w`
					: ''
				: entries.length > 1
					? '-original'
					: '';
			return [n, `${slug}${suffix}.${ext}`];
		})
	);
}
