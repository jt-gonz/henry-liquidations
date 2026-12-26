<!-- One customer chat, live: read along, take over, reply. -->
<script>
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ChatText from '$lib/components/chat/ChatText.svelte';
	import Notice from '$lib/components/admin/Notice.svelte';
	import PageHeader from '$lib/components/admin/PageHeader.svelte';
	import StatusPill from '$lib/components/admin/StatusPill.svelte';
	import {
		dangerButton,
		field,
		outlineButton,
		panel,
		primaryButton
	} from '$lib/components/admin/styles.js';
	import { chatStatus, chatTime } from '$lib/utils/chatStatus.js';

	let { data, form } = $props();

	let chat = $derived(data.chat);
	let shown = $derived(chatStatus(chat.status));
	let isEmail = $derived(!!chat.contact_info?.includes('@'));
	let reply = $state('');
	let sending = $state(false);
	let confirmDelete = $state(false);

	/** @type {HTMLElement | undefined} */
	let log = $state();

	// Follow new messages, unless someone scrolled up to read.
	let count = $derived(data.messages.length);
	let seen = 0;
	$effect(() => {
		if (!log || count === seen) return;
		const nearEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 200;
		if (seen === 0 || nearEnd) tick().then(() => log?.scrollTo({ top: log.scrollHeight }));
		seen = count;
	});

	$effect(() => {
		if (chat.status === 'closed') return;
		const timer = setInterval(() => {
			if (document.visibilityState === 'visible' && !sending) invalidate('chat:thread');
		}, 4000);
		return () => clearInterval(timer);
	});

	/** @type {Record<string, string>} */
	const names = { customer: 'Customer', bot: 'Assistant', staff: 'You' };

	/** Keeps what was typed if sending fails. @type {import('@sveltejs/kit').SubmitFunction} */
	const submit = () => {
		sending = true;
		return async ({ result, update }) => {
			if (result.type === 'success') reply = '';
			await update({ reset: false });
			sending = false;
		};
	};
</script>

<svelte:head>
	<title>Chat | Admin | Henry's Liquidation Store</title>
</svelte:head>

<div class="px-4 py-6 sm:px-6 lg:px-8">
	<PageHeader
		title={chat.contact_name || 'Customer chat'}
		back={{ href: resolve('/admin/chats'), label: 'Chats' }}
	>
		{#snippet actions()}
			<StatusPill tone={shown.tone}>{shown.text}</StatusPill>
		{/snippet}
	</PageHeader>

	{#if form?.error}
		<Notice tone="error">{form.error}</Notice>
	{/if}

	<div class="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
		<section class="{panel} !p-0" aria-label="Messages">
			<div
				bind:this={log}
				class="max-h-[60dvh] min-h-48 space-y-4 overflow-y-auto px-4 py-4"
				role="log"
				aria-live="polite"
			>
				{#each data.messages as message (message.id)}
					{#if message.role === 'notice'}
						<p class="text-center text-sm text-brand-mid-text">{message.body}</p>
					{:else}
						<div class={message.role === 'staff' ? 'flex flex-col items-end' : ''}>
							<p class="mb-1 text-sm text-brand-mid-text">
								<span class="font-semibold text-brand-dark">{names[message.role]}</span>
								{chatTime(message.created_at)}
							</p>
							<div
								class="w-fit max-w-[85%] rounded-[var(--radius-lg)] px-3.5 py-2.5 {message.role ===
								'staff'
									? 'bg-brand-dark text-white'
									: message.role === 'customer'
										? 'border border-brand-mid'
										: 'bg-brand-bg'}"
							>
								<ChatText body={message.body} />
							</div>
						</div>
					{/if}
				{:else}
					<p class="text-brand-mid-text">No messages yet.</p>
				{/each}
			</div>

			<div class="border-t border-brand-light p-4">
				{#if chat.status === 'human'}
					<form method="POST" action="?/reply" use:enhance={submit}>
						<label for="reply" class="block text-sm font-semibold">Your reply</label>
						<textarea
							id="reply"
							name="text"
							rows="3"
							required
							maxlength="4000"
							bind:value={reply}
							class="{field} mt-1.5"
						></textarea>
						<button class="{primaryButton} mt-3" disabled={sending}>Send reply</button>
					</form>
					<form method="POST" action="?/handBack" use:enhance class="mt-3">
						<button class={outlineButton}>Hand back to the assistant</button>
					</form>
					<p class="mt-2 text-sm text-brand-mid-text">
						Keep this page open while you chat. If it is closed for 10 minutes, the assistant
						answers the customer's next message.
					</p>
				{:else if chat.status === 'closed'}
					<p class="text-brand-mid-text">
						This chat has ended. The customer's next message starts a new one.
					</p>
				{:else}
					<form method="POST" action="?/takeOver" use:enhance>
						<button class={primaryButton}>Take over</button>
					</form>
					<p class="mt-2 text-sm text-brand-mid-text">
						The assistant stops answering and the customer is told that someone joined.
					</p>
				{/if}
			</div>
		</section>

		<aside class={panel}>
			<h2 class="font-bold">Details</h2>
			<dl class="mt-3 space-y-3 text-[0.95rem]">
				{#if chat.contact_info}
					<div>
						<dt class="text-sm text-brand-mid-text">Contact</dt>
						<dd class="break-words">
							<!-- eslint-disable svelte/no-navigation-without-resolve -->
							<a
								href="{isEmail ? 'mailto' : 'tel'}:{isEmail
									? chat.contact_info
									: chat.contact_info.replace(/[^\d+]/g, '')}"
								class="inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
								>{chat.contact_info}</a
							>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
						</dd>
					</div>
				{/if}
				<div>
					<dt class="text-sm text-brand-mid-text">Started</dt>
					<dd>{chatTime(chat.created_at)}</dd>
				</div>
				{#if chat.last_page}
					<div>
						<dt class="text-sm text-brand-mid-text">Last page seen</dt>
						<dd class="break-words">{chat.last_page === '/' ? 'Home page' : chat.last_page}</dd>
					</div>
				{/if}
				{#if chat.summary}
					<div>
						<dt class="text-sm text-brand-mid-text">Summary</dt>
						<dd>{chat.summary}</dd>
					</div>
				{/if}
			</dl>

			<div class="mt-5 flex flex-col items-start gap-2 border-t border-brand-light pt-4">
				{#if chat.status !== 'closed'}
					<form method="POST" action="?/close" use:enhance>
						<button class={outlineButton}>End chat</button>
					</form>
				{/if}
				{#if confirmDelete}
					<p class="text-sm">Delete this chat for good? It can't be brought back.</p>
					<form method="POST" action="?/delete" use:enhance>
						<button class={dangerButton}>Yes, delete it</button>
					</form>
					<button type="button" class={outlineButton} onclick={() => (confirmDelete = false)}
						>Keep it</button
					>
				{:else}
					<button type="button" class={dangerButton} onclick={() => (confirmDelete = true)}
						>Delete chat</button
					>
				{/if}
			</div>
		</aside>
	</div>
</div>
