<!--
  A Magic Flow prompt box for guides: the request is already typed, the reader
  can change it, and submitting opens /flow with it in the compose bar, ready
  for their photos (/flow reads ?prompt=, capped at 300 characters).

  A plain GET form and links on purpose. Guides ship csr = false, so no handler
  would ever run here, and embedding PromptFormApp would mean hydrating the
  whole app on a read-only article.

  Measured by URL, since nothing here can send an event: $pageview on /flow
  with `from=<guide>` is a click, and what that visitor does next is the result.

  Prompts must be something the image parser handles, and on a guide about a
  marketplace's rules must not suggest an edit the guide warns against.
-->
<script lang="ts">
	type Option = { label: string; prompt: string };

	let {
		heading,
		prompt,
		note,
		others = [],
		from,
		class: className = ''
	}: {
		heading: string;
		/** The request already in the box. */
		prompt: string;
		/** One line under the box, e.g. when to use this photo. */
		note?: string;
		/** One-tap alternatives, each opening /flow with its own prompt. */
		others?: Option[];
		/** The guide's slug, for `from=`. */
		from: string;
		class?: string;
	} = $props();

	const flowHref = (text: string) =>
		`/flow?prompt=${encodeURIComponent(text)}&from=${encodeURIComponent(from)}`;
</script>

<aside class="flow-prompt {className}" aria-label={heading}>
	<p class="fp-heading">{heading}</p>
	<form action="/flow" method="get" class="fp-form">
		<label class="fp-label" for="flow-prompt-{from}">What should we do to your photos?</label>
		<textarea
			id="flow-prompt-{from}"
			name="prompt"
			rows="2"
			maxlength="300"
			required
			class="fp-input">{prompt}</textarea
		>
		<input type="hidden" name="from" value={from} />
		<button type="submit" class="fp-button">Next: add your photos</button>
	</form>
	{#if note}
		<p class="fp-note">{note}</p>
	{/if}
	{#if others.length > 0}
		<div class="fp-others">
			<span class="fp-others-label">Or try:</span>
			{#each others as option (option.label)}
				<a href={flowHref(option.prompt)} class="fp-chip">{option.label}</a>
			{/each}
		</div>
	{/if}
	<p class="fp-free">3 images a month free with no signup, 25 with a free account.</p>
</aside>

<style>
	.flow-prompt {
		border: 1px solid var(--color-pink-100, #fce7f3);
		border-radius: 1.5rem;
		padding: 1.5rem;
		background: linear-gradient(180deg, #fff9fa 0%, #fff0f3 100%);
		box-shadow: 0 8px 32px 0 rgba(240, 98, 146, 0.12);
	}

	.flow-prompt .fp-heading {
		margin: 0 0 0.75rem;
		font-family: var(--font-heading);
		font-size: 1.25rem;
		font-weight: 800;
		line-height: 1.3;
		color: var(--color-cocoa-ink);
	}

	.fp-form {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.fp-label {
		font-size: 0.875rem;
		font-weight: 700;
		color: var(--color-cocoa-deep);
	}

	.fp-input {
		width: 100%;
		box-sizing: border-box;
		resize: vertical;
		/* Grows to fit the prompt; min-height covers browsers without it. */
		field-sizing: content;
		min-height: 8rem;
		border: 1px solid rgba(240, 98, 146, 0.35);
		border-radius: 1rem;
		padding: 0.875rem 1rem;
		/* 16px or iOS zooms the page on focus. */
		font-size: 1rem;
		line-height: 1.5;
		color: var(--color-cocoa-ink);
		background: #fff;
	}

	.fp-input:focus-visible,
	.fp-button:focus-visible,
	.fp-chip:focus-visible {
		outline: 2px solid var(--color-mochi-pink);
		outline-offset: 2px;
	}

	.fp-button {
		border: 0;
		border-radius: 1rem;
		padding: 0.875rem 1.75rem;
		cursor: pointer;
		font-size: 1rem;
		font-weight: 900;
		color: #fff;
		background: var(--color-mochi-pink);
		transition: background 0.2s ease;
	}

	.fp-button:hover {
		background: var(--color-mochi-pink-deep);
	}

	.flow-prompt .fp-note {
		margin: 0.75rem 0 0;
		font-size: 0.9375rem;
		line-height: 1.5;
		color: var(--color-cocoa-deep);
	}

	.fp-others {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin-top: 1rem;
	}

	.fp-others-label {
		font-size: 0.875rem;
		font-weight: 700;
		color: var(--color-cocoa-deep);
	}

	.fp-chip {
		border: 1px solid rgba(240, 98, 146, 0.35);
		border-radius: 999px;
		padding: 0.5rem 0.875rem;
		font-size: 0.875rem;
		font-weight: 700;
		line-height: 1.2;
		color: var(--color-cocoa-ink);
		text-decoration: none;
		background: #fff;
	}

	.fp-chip:hover {
		border-color: var(--color-mochi-pink);
	}

	.flow-prompt .fp-free {
		margin: 1rem 0 0;
		font-size: 0.8125rem;
		line-height: 1.5;
		color: var(--color-cocoa-deep);
	}

	@media (min-width: 640px) {
		.flow-prompt {
			padding: 2rem;
		}

		.fp-input {
			min-height: 0;
		}

		.fp-button {
			align-self: flex-start;
		}
	}

	/* The dark-mode trial (see $lib/theme): tokens flip on their own; these are
	   the light surfaces. */
	:global(html[data-theme='dark'] .theme-root) .flow-prompt {
		background: linear-gradient(135deg, #2a1e22, #211a1c);
		border-color: rgba(244, 114, 155, 0.25);
		box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.25);
	}
	:global(html[data-theme='dark'] .theme-root) .fp-input,
	:global(html[data-theme='dark'] .theme-root) .fp-chip {
		background: #1c1618;
		border-color: rgba(244, 114, 155, 0.3);
	}
</style>
