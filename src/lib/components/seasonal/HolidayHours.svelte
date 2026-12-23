<!-- Holiday hours note shown under the regular hours, Dec 23 to Jan 2 only. -->
<script>
	import { holidayHoursStatus } from '#lib/constants/hours.js';
	import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '#lib/constants/delivery.js';

	/** @type {{ tone?: 'light' | 'dark' }} */
	let { tone = 'light' } = $props();

	const { inWindow, season, confirmed } = holidayHoursStatus();

	let muted = $derived(tone === 'dark' ? 'text-brand-light' : 'text-brand-mid-text');
	let strong = $derived(tone === 'dark' ? 'text-white' : 'text-brand-dark');

	/** @param {string} date */
	const formatDate = (date) =>
		new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
			timeZone: 'UTC',
			weekday: 'short',
			month: 'short',
			day: 'numeric'
		});

	/** @param {string} time 24-hour 'HH:MM' */
	const formatTime = (time) => {
		const [h, m] = time.split(':').map(Number);
		return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
	};

	/** @param {import('#lib/constants/hours.js').HolidayEntry} e */
	const hoursText = (e) => {
		if (e.closed) return 'Closed';
		if (e.display) return e.display;
		if (e.opens && e.closes) return `${formatTime(e.opens)} – ${formatTime(e.closes)}`;
		return 'Please call';
	};
</script>

{#if inWindow && (season.length > 0 || !confirmed)}
	<div class="mt-3 text-sm leading-6">
		{#if season.length > 0}
			<p class="font-semibold {strong}">Holiday hours</p>
			<dl class="mt-1 space-y-2">
				{#each season as e (e.date)}
					<div>
						<dt class={muted}>{e.label}, {formatDate(e.date)}</dt>
						<dd class="font-semibold {strong}">{hoursText(e)}</dd>
					</div>
				{/each}
			</dl>
		{:else}
			<p class={muted}>Holiday hours may be different. Please call before you visit.</p>
			<a
				href="tel:{STORE_PHONE_TEL}"
				class="inline-flex min-h-11 items-center font-semibold whitespace-nowrap underline underline-offset-2 {strong}"
				>Call {STORE_PHONE_DISPLAY}</a
			>
		{/if}
	</div>
{/if}
