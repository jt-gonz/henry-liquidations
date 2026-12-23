import { NEEDS_ACTION } from '$lib/server/adminOverview.js';
import { supabaseAdmin } from '$lib/server/supabase.js';

const PAGE_SIZE = 25;

/** @type {import('./$types').PageServerLoad} */
export async function load({ url }) {
	const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
	const from = (page - 1) * PAGE_SIZE;
	const to = from + PAGE_SIZE - 1;
	const requested = url.searchParams.get('status');
	const status = requested === 'todo' || requested === 'ready' ? requested : 'all';

	// Filtered in the query, not in the browser, so it covers every page.
	let query = supabaseAdmin.from('orders').select('*', { count: 'exact' });
	if (status === 'todo') {
		query = query
			.eq('payment_status', 'paid')
			.is('shipping_address->>completed_at', null)
			.or(NEEDS_ACTION);
	} else if (status === 'ready') {
		query = query
			.eq('payment_status', 'paid')
			.is('shipping_address->>completed_at', null)
			.eq('fulfillment_method', 'pickup')
			.not('shipping_address->>pickup_ready_sent_at', 'is', null);
	}

	const {
		data: orders,
		error,
		count
	} = await query.order('created_at', { ascending: false }).range(from, to);

	if (error) {
		console.error('Failed to load orders:', error.message);
		return { orders: [], status, page: 1, totalPages: 1, totalCount: 0, loadFailed: true };
	}

	const totalCount = count ?? 0;

	return {
		orders: orders ?? [],
		status,
		page,
		totalPages: Math.max(1, Math.ceil(totalCount / PAGE_SIZE)),
		totalCount
	};
}
