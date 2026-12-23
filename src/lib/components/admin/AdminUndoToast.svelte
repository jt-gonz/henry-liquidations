<script>
	import { pendingDeletes, deleteError, undoDelete } from '#lib/stores/adminUndo.js';
</script>

<!-- Admin-only: "Deleted … Undo" toasts for storefront deletes still in
     their undo window, plus any delete the server refused. -->
{#if $pendingDeletes.length > 0 || $deleteError}
	<div
		class="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md flex-col gap-2"
		aria-live="polite"
	>
		{#each $pendingDeletes as p (p.id)}
			<div
				class="flex items-center gap-3 rounded-lg bg-brand-dark px-4 py-3 text-sm text-white shadow-card-hover"
			>
				<span class="min-w-0 flex-1 truncate">Deleted “{p.name}”</span>
				<button
					type="button"
					class="shrink-0 font-semibold text-amber-300 underline-offset-2 hover:underline"
					onclick={() => undoDelete(p.id)}>Undo</button
				>
			</div>
		{/each}
		{#if $deleteError}
			<div
				class="flex items-center gap-3 rounded-lg bg-red-700 px-4 py-3 text-sm text-white shadow-card-hover"
				role="alert"
			>
				<span class="min-w-0 flex-1">{$deleteError} The product was not deleted.</span>
				<button
					type="button"
					class="shrink-0 font-semibold underline-offset-2 hover:underline"
					onclick={() => deleteError.set(null)}>Dismiss</button
				>
			</div>
		{/if}
	</div>
{/if}
