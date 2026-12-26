<!-- Store chat: the button in the corner of every store page, and its window. -->
<script>
	import { onMount, tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/stores';
	import ChatText from './ChatText.svelte';
	import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '$lib/constants/delivery.js';

	/** @typedef {{ id: number, role: 'customer' | 'bot' | 'staff' | 'notice', body: string }} Message */

	/** Set once a chat exists, so other visitors never cost a request. */
	const STARTED = 'chat-started';
	const MAX_MESSAGE = 1000;
	const QUESTIONS = ['What are your hours?', 'How much is delivery?', 'What washers do you have?'];

	let open = $state(false);
	let started = $state(false);
	/** @type {Message[]} */
	let messages = $state([]);
	/** @type {'bot' | 'waiting' | 'human' | 'closed' | null} */
	let status = $state(null);
	let hasContact = $state(false);
	let unread = $state(false);
	let draft = $state('');
	/** The message on its way. */
	let pending = $state('');
	let busy = $state(false);
	let error = $state('');
	let contactName = $state('');
	let contact = $state('');
	let contactError = $state('');

	/** @type {HTMLElement | undefined} */
	let log = $state();
	/** @type {HTMLTextAreaElement | undefined} */
	let input = $state();
	/** @type {HTMLButtonElement | undefined} */
	let opener = $state();

	let lastId = $derived(messages.at(-1)?.id ?? 0);

	/** Storage can be blocked; the chat still works, it just isn't picked up again. */
	function remember() {
		started = true;
		try {
			localStorage.setItem(STARTED, '1');
		} catch {
			// Nothing to do.
		}
	}

	/** @param {any} state */
	function apply(state) {
		if (state.restarted) messages = [];
		const known = new Set(messages.map((m) => m.id));
		const added = state.messages.filter((/** @type {Message} */ m) => !known.has(m.id));
		if (added.length) {
			messages = [...messages, ...added].sort((a, b) => a.id - b.id);
			if (!open && added.some((/** @type {Message} */ m) => m.role !== 'customer')) unread = true;
			scrollDown();
		}
		status = state.status;
		hasContact = state.hasContact;
	}

	async function scrollDown() {
		await tick();
		log?.scrollTo({ top: log.scrollHeight });
	}

	async function refresh() {
		try {
			const response = await fetch(`/api/chat?after=${lastId}`);
			if (response.ok) apply(await response.json());
		} catch {
			// Offline for a moment: the next round catches up.
		}
	}

	/** @param {Record<string, any>} body @returns {Promise<string>} What went wrong, if anything. */
	async function post(body) {
		try {
			const response = await fetch(`/api/chat?after=${lastId}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ ...body, page: $page.url.pathname })
			});
			const state = await response.json();
			if (!response.ok) return state.error ?? 'That did not send. Try again.';
			remember();
			apply(state);
			return '';
		} catch {
			return 'That did not send. Check your connection and try again.';
		}
	}

	/** @param {string} text */
	async function send(text) {
		text = text.trim();
		if (!text || busy) return;
		busy = true;
		error = '';
		pending = text;
		draft = '';
		scrollDown();
		error = await post({ action: 'message', text });
		if (error) draft = text;
		pending = '';
		busy = false;
		await tick();
		input?.focus();
	}

	async function askForPerson() {
		if (busy) return;
		busy = true;
		error = await post({ action: 'person' });
		busy = false;
	}

	/** @param {SubmitEvent} event */
	async function sendContact(event) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		contactError = await post({ action: 'contact', name: contactName, contact });
		busy = false;
	}

	async function show() {
		open = true;
		unread = false;
		await tick();
		input?.focus();
		scrollDown();
		if (started) refresh();
	}

	async function hide() {
		open = false;
		await tick();
		opener?.focus();
	}

	/** On phones the window covers the page, so step aside for the link. */
	function follow() {
		if (window.matchMedia('(max-width: 639px)').matches) open = false;
	}

	onMount(() => {
		try {
			started = localStorage.getItem(STARTED) === '1';
		} catch {
			// Storage is blocked.
		}
		if (started) refresh();
	});

	// Staff can join at any time, so keep looking while a chat is going.
	$effect(() => {
		const live = status === 'waiting' || status === 'human';
		if (!started || (!open && !live)) return;
		const timer = setInterval(
			() => {
				if (document.visibilityState === 'visible' && !busy) refresh();
			},
			open ? (live ? 4000 : 10_000) : 20_000
		);
		return () => clearInterval(timer);
	});

	// Lets staff see which page the customer is on.
	afterNavigate(({ type }) => {
		if (!started || type === 'enter') return;
		fetch('/api/chat', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action: 'moved', page: $page.url.pathname })
		}).catch(() => {});
	});

	const bubble = 'max-w-[85%] rounded-[var(--radius-lg)] px-3.5 py-2.5';
	const field =
		'block w-full rounded-[var(--radius-md)] border border-brand-mid bg-white px-3 py-2 text-base text-brand-dark placeholder:text-brand-mid-text focus:border-brand-dark focus:ring-1 focus:ring-brand-dark';
	const small =
		'inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-brand-mid bg-white px-3.5 text-left text-sm font-semibold hover:border-brand-dark hover:bg-brand-bg disabled:opacity-50';
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape' && open) hide();
	}}
/>

{#if open}
	<!-- Above the site header, which is z-[100]. Masked in Clarity recordings: customers may type personal details. -->
	<div
		role="dialog"
		aria-label="Store chat"
		data-clarity-mask="true"
		class="fixed inset-0 z-[150] flex flex-col bg-white text-brand-dark sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(36rem,calc(100dvh-3rem))] sm:w-96 sm:overflow-hidden sm:rounded-[var(--radius-xl)] sm:border sm:border-brand-light sm:shadow-[var(--shadow-popover)]"
	>
		<div class="flex items-center justify-between gap-3 bg-brand-red py-2 pr-2 pl-4 text-white">
			<div>
				<h2 class="text-base font-bold">Chat with us</h2>
				<p class="text-sm">
					{status === 'human' ? 'Someone from the store is here' : 'Automated assistant'}
				</p>
			</div>
			<button
				type="button"
				onclick={hide}
				aria-label="Close chat"
				class="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] hover:bg-brand-red-dark focus-visible:!outline-white"
			>
				<svg
					class="h-5 w-5"
					viewBox="0 0 20 20"
					fill="none"
					stroke="currentColor"
					aria-hidden="true"
				>
					<path d="M5 5l10 10M15 5L5 15" stroke-width="2" stroke-linecap="round" />
				</svg>
			</button>
		</div>

		<div bind:this={log} class="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
			<div class="{bubble} bg-brand-bg">
				<p>
					Hi! Ask me about products, prices, delivery or store hours. I'm an automated assistant,
					and you can ask for a person at any time.
				</p>
			</div>

			{#if messages.length === 0 && !pending}
				<div class="flex flex-wrap gap-2">
					{#each QUESTIONS as question (question)}
						<button type="button" class={small} onclick={() => send(question)}>{question}</button>
					{/each}
				</div>
			{/if}

			<div class="space-y-3" role="log" aria-live="polite">
				{#each messages as message (message.id)}
					{#if message.role === 'notice'}
						<p class="px-2 text-center text-sm text-brand-mid-text">{message.body}</p>
					{:else if message.role === 'customer'}
						<div class="flex justify-end">
							<p class="{bubble} bg-brand-dark break-words whitespace-pre-line text-white">
								{message.body}
							</p>
						</div>
					{:else}
						<div>
							{#if message.role === 'staff'}
								<p class="mb-1 text-sm font-semibold">Henry's Liquidation Store</p>
							{/if}
							<div
								class="{bubble} w-fit {message.role === 'staff'
									? 'border border-brand-dark bg-white'
									: 'bg-brand-bg'}"
							>
								<ChatText body={message.body} onfollow={follow} />
							</div>
						</div>
					{/if}
				{/each}
			</div>

			{#if pending}
				<div class="flex justify-end">
					<p class="{bubble} bg-brand-dark break-words whitespace-pre-line text-white opacity-80">
						{pending}
					</p>
				</div>
				{#if status !== 'human'}
					<p class="{bubble} w-fit bg-brand-bg text-brand-mid-text" role="status">
						Looking that up...
					</p>
				{/if}
			{/if}

			{#if status === 'waiting' && !hasContact}
				<form
					onsubmit={sendContact}
					class="space-y-3 rounded-[var(--radius-lg)] border border-brand-light p-3.5"
				>
					<label class="block text-sm font-semibold">
						Name
						<input
							class="{field} mt-1"
							bind:value={contactName}
							autocomplete="name"
							maxlength="100"
						/>
					</label>
					<label class="block text-sm font-semibold">
						Phone number or email
						<input
							class="{field} mt-1"
							bind:value={contact}
							required
							maxlength="200"
							aria-invalid={contactError ? 'true' : undefined}
							aria-describedby={contactError ? 'chat-contact-error' : undefined}
						/>
					</label>
					{#if contactError}
						<p id="chat-contact-error" role="alert" class="text-sm text-red-700">{contactError}</p>
					{/if}
					<button type="submit" class={small} disabled={busy}>Send my details</button>
				</form>
			{/if}
		</div>

		<div
			class="border-t border-brand-light px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
		>
			{#if error}
				<p role="alert" class="mb-2 text-sm text-red-700">{error}</p>
			{/if}
			<form
				class="flex items-end gap-2"
				onsubmit={(event) => {
					event.preventDefault();
					send(draft);
				}}
			>
				<textarea
					bind:this={input}
					bind:value={draft}
					rows="1"
					maxlength={MAX_MESSAGE}
					aria-label="Your message"
					placeholder="Type a message"
					class="{field} field-sizing-content max-h-32 min-h-11 resize-none"
					onkeydown={(event) => {
						if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
							event.preventDefault();
							send(draft);
						}
					}}
				></textarea>
				<button
					type="submit"
					disabled={busy || !draft.trim()}
					class="min-h-11 shrink-0 rounded-[var(--radius-md)] bg-brand-action px-4 font-bold text-white hover:bg-brand-action-hover disabled:opacity-50"
					>Send</button
				>
			</form>
			<div class="mt-1 flex flex-wrap items-center justify-between gap-x-4 text-sm">
				{#if status === 'waiting' || status === 'human'}
					<a
						href="tel:{STORE_PHONE_TEL}"
						class="inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
						>Call {STORE_PHONE_DISPLAY}</a
					>
				{:else}
					<button
						type="button"
						onclick={askForPerson}
						disabled={busy}
						class="min-h-11 font-semibold underline underline-offset-2 disabled:opacity-50"
						>Talk to a person</button
					>
				{/if}
				<p class="text-brand-mid-text">
					Chats are saved. <a
						href={resolve('/privacy-policy')}
						onclick={follow}
						class="underline underline-offset-2">Privacy</a
					>
				</p>
			</div>
		</div>
	</div>
{:else}
	<!-- Sits above the phone "Add to cart" bar when that is showing. -->
	<button
		bind:this={opener}
		type="button"
		onclick={show}
		class="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex min-h-12 items-center gap-2 rounded-full bg-brand-red px-5 font-bold text-white shadow-[var(--shadow-card-hover)] hover:bg-brand-red-dark sm:right-6 sm:bottom-6 max-lg:[body:has([data-testid=sticky-buy-bar])_&]:bottom-[calc(6rem+env(safe-area-inset-bottom))]"
	>
		<svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
			<path d="M4 3a2 2 0 00-2 2v8a2 2 0 002 2h2v3l4-3h6a2 2 0 002-2V5a2 2 0 00-2-2H4z" />
		</svg>
		Chat
		{#if unread}
			<span class="h-2.5 w-2.5 rounded-full bg-white" aria-hidden="true"></span>
			<span class="sr-only">, new message</span>
		{/if}
	</button>
{/if}
