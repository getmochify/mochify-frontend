<script lang="ts">
	import { page } from '$app/state';
	import { posthog } from '$lib/analytics';
	import { localeForPath } from '$lib/i18n/locales';
	import { saveFiles } from '$lib/saveFile';
	import { saveTray } from '$lib/saveTray.svelte';

	// "Your file is ready", with the tap iOS needs before it will save. Only
	// `deliverFile` puts files here, and only on an iPhone or iPad.
	type Words = {
		one: string;
		many: (n: number) => string;
		done: string;
		save: string;
		again: string;
		x: string;
	};
	const WORDS: Record<string, Words> = {
		en: {
			one: 'Your file is ready',
			many: (n) => `${n} files are ready`,
			done: 'Done',
			save: 'Save',
			again: 'Save again',
			x: 'Close'
		},
		fr: {
			one: 'Votre fichier est prêt',
			many: (n) => `${n} fichiers sont prêts`,
			done: 'C’est fait',
			save: 'Enregistrer',
			again: 'Réenregistrer',
			x: 'Fermer'
		},
		es: {
			one: 'Tu archivo está listo',
			many: (n) => `${n} archivos están listos`,
			done: 'Listo',
			save: 'Guardar',
			again: 'Guardar de nuevo',
			x: 'Cerrar'
		},
		ja: {
			one: 'ファイルの準備ができました',
			many: (n) => `${n}件のファイルの準備ができました`,
			done: '完了しました',
			save: '保存',
			again: 'もう一度保存',
			x: '閉じる'
		},
		'pt-BR': {
			one: 'Seu arquivo está pronto',
			many: (n) => `${n} arquivos estão prontos`,
			done: 'Pronto',
			save: 'Salvar',
			again: 'Salvar de novo',
			x: 'Fechar'
		}
	};
	const t = $derived(WORDS[localeForPath(page.url.pathname).code] ?? WORDS.en);
	const count = $derived(saveTray.files.length);

	async function save() {
		const files = saveTray.files;
		const how = await saveFiles(files);
		posthog.capture('save_tray_tapped', { count: files.length, result: how });
		// A result that arrived while the menu was open has not been saved.
		if ((how === 'shared' || how === 'saved') && files === saveTray.files) saveTray.saved = true;
	}
</script>

<div aria-live="polite">
	{#if count}
		<div class="theme-root">
			<div
				class="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[10000] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-pink-100 bg-white p-3 pl-4 shadow-[0_8px_30px_rgba(74,44,44,0.18)]"
			>
				<div class="ph-no-capture min-w-0 flex-1">
					<!-- "Done", not "Saved": iOS says the menu finished, not whether the
					     file went to Photos or to a message. -->
					{#if saveTray.saved}
						<p class="flex items-center gap-1.5 text-sm font-black text-cocoa-ink">
							<svg
								class="h-4 w-4 shrink-0 text-matcha-leaf"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
								stroke-width="3"
								aria-hidden="true"
							>
								<path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
							</svg>
							{t.done}
						</p>
					{:else}
						<p class="text-sm font-black text-cocoa-ink">{count === 1 ? t.one : t.many(count)}</p>
					{/if}
					{#if count === 1}
						<p class="truncate text-xs text-cocoa-milk">{saveTray.files[0].name}</p>
					{/if}
				</div>
				<button
					type="button"
					onclick={save}
					class="shrink-0 rounded-full px-5 py-2.5 text-sm font-black transition-colors {saveTray.saved
						? 'border border-pink-100 bg-white text-cocoa-ink'
						: 'bg-mochi-pink text-white shadow-sm hover:bg-mochi-pink-deep'}"
				>
					{saveTray.saved ? t.again : t.save}
				</button>
				<button
					type="button"
					onclick={() => saveTray.clear()}
					aria-label={t.x}
					class="-mr-1 shrink-0 p-2 text-cocoa-milk hover:text-mochi-pink"
				>
					<svg
						class="h-4 w-4"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
						stroke-width="2.5"
						aria-hidden="true"
					>
						<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
					</svg>
				</button>
			</div>
		</div>
	{/if}
</div>
