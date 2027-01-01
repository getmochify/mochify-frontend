// The files waiting for a tap on iOS; see saveFile.ts. Shown by SaveTray.svelte
// in the root layout, so they outlive a move to another page.
export type ReadyFile = { blob: Blob; name: string };

class Tray {
	files: ReadyFile[] = $state.raw([]);
	/** Saved once. Kept on offer until closed or replaced by the next result. */
	saved = $state(false);

	add(file: ReadyFile) {
		this.files = this.saved ? [file] : [...this.files, file];
		this.saved = false;
	}
	clear() {
		this.files = [];
		this.saved = false;
	}
}

export const saveTray = new Tray();
