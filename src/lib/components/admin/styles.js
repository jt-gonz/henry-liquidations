/**
 * Class names shared by the admin pages, so every form, panel and button lines
 * up the same way. Fields use 16px text on phones because iPhones zoom the page
 * in when a smaller field is tapped.
 */
export const panel = 'rounded-[var(--radius-xl)] border border-brand-light bg-white p-4 sm:p-6';

export const label = 'block text-sm font-semibold text-brand-dark';

export const hint = 'mt-1.5 text-sm text-brand-mid-text';

/** Text inputs, selects and textareas. Add a width where needed. */
export const field =
	'block min-h-12 w-full rounded-[var(--radius-md)] border border-brand-mid bg-white px-3 py-2 text-base text-brand-dark placeholder:text-brand-mid-text focus:border-brand-dark focus:ring-1 focus:ring-brand-dark focus:outline-none sm:min-h-11';

const button =
	'inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 text-[0.95rem] font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50';

export const primaryButton = `${button} bg-brand-dark text-white hover:bg-brand-red`;
export const outlineButton = `${button} border border-brand-mid bg-white text-brand-dark hover:border-brand-dark hover:bg-brand-bg`;
export const dangerButton = `${button} border border-brand-light bg-white text-red-700 hover:border-red-700 hover:bg-red-50`;
