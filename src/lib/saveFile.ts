// Hand a finished file to the visitor.
//
// An iPhone opens a downloaded PDF or photo in the same tab, in place of the
// tool, and saving it from there takes two more taps the visitor has to know
// about (handoff 2027-01-01-pdf-metadata-remover-copy-and-links, B2). So on
// iOS the system share menu opens with the file itself: it offers Save to
// Files, Mail and Messages, and the page stays where it is. Everywhere else an
// ordinary download works, and on Android the share menu often has no way to
// save at all, so nothing else uses it.
//
// Two ways in. `saveFile` is for a button the visitor just tapped. `deliverFile`
// is for a tool that saves by itself when it finishes: iOS only opens its menu
// for a tap, so there the file waits in SaveTray, which has the button.
import { saveBlob } from './saveBlob';
import { saveTray } from './saveTray.svelte';

export type SaveResult =
	| 'saved'
	| 'shared'
	| 'cancelled'
	/** iOS wants a fresh tap: the work before this call took too long. */
	| 'tap-again';

// An iPad says it is a Mac; no Mac has a touch screen.
const isIos = () =>
	/iPhone|iPad|iPod/.test(navigator.userAgent) ||
	(navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

const canShare = (files: File[]) => !!navigator.canShare?.({ files });
const probe = (type: string) => [new File(['x'], 'x', { type })];

/** True where the file will open on screen instead of being saved. */
export const opensOnScreen = (type: string) => isIos() && !canShare(probe(type));

/** True where `deliverFile` leaves the file waiting for a tap. */
export const waitsForTap = (type: string) => isIos() && canShare(probe(type));

const toFile = (blob: Blob, name: string) => new File([blob], name, { type: blob.type });

/** Call straight from the tap: iOS only opens its menu for a recent one. */
export async function saveFiles(files: { blob: Blob; name: string }[]): Promise<SaveResult> {
	if (isIos()) {
		const list = files.map((f) => toFile(f.blob, f.name));
		if (canShare(list)) {
			try {
				// The files alone: with a title or text, iOS saves those as well.
				await navigator.share({ files: list });
				return 'shared';
			} catch (e) {
				const name = e instanceof Error ? e.name : '';
				// Closed the menu, or tapped twice while it was opening.
				if (name === 'AbortError' || name === 'InvalidStateError') return 'cancelled';
				if (name === 'NotAllowedError') return 'tap-again';
			}
		}
	}
	for (const f of files) saveBlob(f.blob, f.name);
	return 'saved';
}

export const saveFile = (blob: Blob, name: string) => saveFiles([{ blob, name }]);

/** For a file that is ready without a fresh tap. */
export function deliverFile(blob: Blob, name: string): void {
	if (isIos() && canShare([toFile(blob, name)])) saveTray.add({ blob, name });
	else saveBlob(blob, name);
}
