import { fail } from '@sveltejs/kit';
import { loadZipTable } from '#lib/server/deliveryQuote.js';
import { parseZip } from '#lib/utils/zip.js';
import { haversineMiles } from '#lib/utils/distance.js';
import { STORE_ZIP, deliveryTierForMiles } from '#lib/constants/delivery.js';

/** @type {import('./$types').Actions} */
export const actions = {
	estimate: async ({ request }) => {
		const form = await request.formData();
		const raw = String(form.get('zip') ?? '').trim();

		const zip = parseZip(raw);
		if (!zip) {
			return fail(400, {
				zip: raw.slice(0, 10),
				error: 'Please enter a 5-digit US ZIP code, for example 47904.'
			});
		}

		const zips = await loadZipTable();
		const dest = zips[zip];
		const origin = zips[STORE_ZIP];
		if (!dest || !origin) {
			return fail(404, {
				zip,
				error:
					"We couldn't find that ZIP code. Check it and try again, or call us to confirm delivery to your address."
			});
		}

		const miles = Math.round(haversineMiles(origin, dest) * 10) / 10;
		const tier = deliveryTierForMiles(miles);
		if (!tier) {
			// Beyond the delivery limit: no price is shown (call the store).
			return { zip, miles, outside: true };
		}

		return {
			zip,
			miles,
			price: tier.price,
			tierLabel: tier.label,
			outside: false
		};
	}
};
