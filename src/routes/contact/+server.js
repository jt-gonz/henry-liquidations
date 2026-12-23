import { redirect } from '@sveltejs/kit';

// URL from the store's previous website.
export function GET() {
	redirect(301, '/#visit-us');
}
