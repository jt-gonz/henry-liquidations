<!-- One chat message's words, with bold and links to our own pages. -->
<script>
	import { chatParts } from '$lib/utils/chatText.js';

	/** @type {{ body: string, onfollow?: () => void }} */
	let { body, onfollow } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -->
<p class="break-words whitespace-pre-line">
	{#each chatParts(body) as part, i (i)}{#if part.kind === 'link'}<a
				href={part.href}
				onclick={onfollow}
				class="font-semibold underline underline-offset-2">{part.text}</a
			>{:else if part.kind === 'bold'}<strong>{part.text}</strong>{:else}{part.text}{/if}{/each}
</p>
