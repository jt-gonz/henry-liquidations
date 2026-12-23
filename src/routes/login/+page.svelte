<!-- Login Page -->
<script>
	import Button from '$lib/components/ui/Button.svelte';

	let { form } = $props();
</script>

<svelte:head>
	<title>Manager Login | Henry's Liquidation Store</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="flex min-h-[70vh] items-center justify-center px-4 py-12">
	<div class="w-full max-w-sm rounded-[var(--radius-xl)] bg-brand-bg p-6 sm:p-8">
		<h1 class="mb-6 text-3xl font-extrabold text-brand-dark sm:text-4xl">Manager login</h1>

		{#if form?.error}
			<div class="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">
				{form.error}
			</div>
		{/if}

		<form method="POST" action="?/login" class="space-y-4">
			<div>
				<label for="email" class="block text-sm font-medium text-brand-dark">Email</label>
				<input
					id="email"
					name="email"
					type="email"
					required
					value={form?.email ?? ''}
					class="mt-1 block min-h-12 w-full rounded-[var(--radius-md)] border border-brand-mid/60 bg-white px-3 py-2 text-base focus:border-brand-brown focus:ring-1 focus:ring-brand-brown focus:outline-none"
				/>
			</div>
			<div>
				<label for="password" class="block text-sm font-medium text-brand-dark">Password</label>
				<input
					id="password"
					name="password"
					type="password"
					required
					class="mt-1 block min-h-12 w-full rounded-[var(--radius-md)] border border-brand-mid/60 bg-white px-3 py-2 text-base focus:border-brand-brown focus:ring-1 focus:ring-brand-brown focus:outline-none"
				/>
			</div>
			<Button type="submit" variant="primary" size="lg" class="min-h-12 w-full">Sign in</Button>
		</form>
	</div>
</div>
