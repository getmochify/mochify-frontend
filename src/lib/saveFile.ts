// Hand a finished file to the visitor, for the tools that run in the browser.
//
// An iPhone opens a downloaded PDF or photo in the same tab, in place of the
// tool, and saving it from there takes two more taps the visitor has to know
// about (handoff 2027-01-01-pdf-metadata-remover-copy-and-links, B2). So on
// iOS the system share menu opens with the file itself: it offers Save to
// Files, Mail and Messages, and the page stays where it is. Everywhere else an
// ordinary download works, and on Android the share menu often has no way to
// save at all, so nothing else uses it.
import { saveBlob } from './saveBlob';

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

const canShareFile = (file: File) => !!navigator.canShare?.({ files: [file] });

/** True where the file will open on screen instead of being saved. */
export const opensOnScreen = (type: string) =>
	isIos() && !canShareFile(new File(['x'], 'x', { type }));

/** Call straight from the tap: iOS only opens its menu for a recent one. */
export async function saveFile(blob: Blob, filename: string): Promise<SaveResult> {
	if (isIos()) {
		const file = new File([blob], filename, { type: blob.type });
		if (canShareFile(file)) {
			try {
				// The file alone: with a title or text, iOS saves those as well.
				await navigator.share({ files: [file] });
				return 'shared';
			} catch (e) {
				const name = e instanceof Error ? e.name : '';
				// Closed the menu, or tapped twice while it was opening.
				if (name === 'AbortError' || name === 'InvalidStateError') return 'cancelled';
				if (name === 'NotAllowedError') return 'tap-again';
			}
		}
	}
	saveBlob(blob, filename);
	return 'saved';
}
