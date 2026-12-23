import { fail, redirect } from '@sveltejs/kit';
import { supabase, supabaseAdmin } from '#lib/server/supabase.js';
import { trackServerEvent } from '#lib/analytics.js';
import { slugify } from '#lib/server/slugify.js';

/** @type {import('./$types').PageServerLoad} */
export async function load() {
	const { data: categories } = await supabase
		.from('categories')
		.select('id, value, label, sort_order')
		.eq('is_active', true)
		.order('sort_order', { ascending: true });

	return { categories: categories ?? [] };
}

/** @type {import('@sveltejs/kit').Actions} */
export const actions = {
	default: async ({ request }) => {
		const form = await request.formData();

		const name = form.get('name')?.toString()?.trim() ?? '';
		const priceStr = form.get('price')?.toString() ?? '';
		const category = form.get('category')?.toString() ?? '';
		const description = form.get('description')?.toString()?.trim() ?? '';
		const imageFiles = /** @type {File[]} */ (form.getAll('images'));

		// ── Validation ──────────────────────────────────────────
		if (!name)
			return fail(400, {
				error: 'Product name is required.',
				name,
				price: priceStr,
				category,
				description
			});
		if (!priceStr || isNaN(Number(priceStr)) || Number(priceStr) < 0) {
			return fail(400, {
				error: 'A valid price is required.',
				name,
				price: priceStr,
				category,
				description
			});
		}
		if (!category)
			return fail(400, {
				error: 'Category is required.',
				name,
				price: priceStr,
				category,
				description
			});

		// Filter out empty files and validate at least one image
		const validImageFiles = imageFiles.filter((f) => f && f.size > 0);
		if (validImageFiles.length === 0) {
			return fail(400, {
				error: 'At least one product image is required.',
				name,
				price: priceStr,
				category,
				description
			});
		}

		const price = Number(priceStr);
		const slug = slugify(name);

		// ── Parse optional stock quantity ────────────────────────
		// Left blank, a product keeps the legacy single-unit behavior
		// (in_stock boolean only, no numeric count shown).
		const stockQuantityStr = form.get('stock_quantity')?.toString().trim() ?? '';
		/** @type {number | null} */
		let stockQuantity = null;
		if (stockQuantityStr !== '') {
			if (isNaN(Number(stockQuantityStr)) || Number(stockQuantityStr) < 0) {
				return fail(400, {
					error: 'Stock quantity must be 0 or more.',
					name,
					price: priceStr,
					category,
					description
				});
			}
			stockQuantity = Math.floor(Number(stockQuantityStr));
		}

		// ── Parse optional dimensions ────────────────────────────
		const dimW = form.get('dim_width')?.toString();
		const dimH = form.get('dim_height')?.toString();
		const dimD = form.get('dim_depth')?.toString();
		const dimUnit = form.get('dim_unit')?.toString() ?? 'in';
		/** @type {import('#lib/types/database.js').ProductDimensions | null} */
		let dimensions = null;
		if (dimW || dimH || dimD) {
			dimensions = {
				...(dimW ? { width: Number(dimW) } : {}),
				...(dimH ? { height: Number(dimH) } : {}),
				...(dimD ? { depth: Number(dimD) } : {}),
				unit: dimUnit
			};
		}

		// ── Parse optional colors ────────────────────────────────
		/** @type {string[] | null} */
		let colors = null;
		try {
			const rawColors = form.get('colors')?.toString();
			if (rawColors) {
				const parsed = JSON.parse(rawColors);
				if (Array.isArray(parsed) && parsed.length > 0) {
					colors = parsed;
				}
			}
		} catch {
			/* ignore */
		}

		// ── Upload images to Supabase Storage ────────────────────
		// Upload multiple images and collect their URLs
		const imageUrls = [];
		const uploadedFileNames = [];

		for (let i = 0; i < validImageFiles.length; i++) {
			const imageFile = validImageFiles[i];
			const ext = imageFile.name.split('.').pop() ?? 'jpg';
			const fileName = `${slug}-${Date.now()}-${i}.${ext}`;

			const { error: uploadError } = await supabaseAdmin.storage
				.from('product-images')
				.upload(fileName, imageFile, {
					contentType: imageFile.type,
					// File names are unique per upload (slug + timestamp), so the
					// file at a given URL never changes — let browsers and the CDN
					// keep it for a year instead of Supabase's 1-hour default.
					cacheControl: '31536000',
					upsert: false
				});

			if (uploadError) {
				console.error('Image upload failed:', uploadError.message);

				// Clean up already uploaded images on failure
				if (uploadedFileNames.length > 0) {
					await supabaseAdmin.storage.from('product-images').remove(uploadedFileNames);
				}

				return fail(500, {
					error: 'Failed to upload images. Please try again.',
					name,
					price: priceStr,
					category,
					description
				});
			}

			// Get the public URL for the uploaded image
			const { data: urlData } = supabaseAdmin.storage.from('product-images').getPublicUrl(fileName);
			imageUrls.push(urlData.publicUrl);
			uploadedFileNames.push(fileName);
		}

		// ── Insert the product row ──────────────────────────────
		const { error: insertError } = await supabaseAdmin.from('products').insert(
			/** @type {any} */ ({
				name,
				slug,
				description,
				price,
				category,
				image_url: imageUrls,
				in_stock: stockQuantity === null ? true : stockQuantity > 0,
				dimensions,
				colors,
				stock_quantity: stockQuantity
			})
		);

		if (insertError) {
			console.error('Product insert failed:', insertError.message);

			// Clean up the uploaded images on failure
			await supabaseAdmin.storage.from('product-images').remove(uploadedFileNames);

			// Handle unique slug collision
			if (insertError.code === '23505') {
				return fail(409, {
					error: 'A product with this name already exists. Use a different name.',
					name,
					price: priceStr,
					category,
					description
				});
			}

			return fail(500, {
				error: 'Failed to save product. Please try again.',
				name,
				price: priceStr,
				category,
				description
			});
		}

		// Track product creation
		trackServerEvent('product_created', {
			product_name: name,
			product_price: price,
			product_category: category,
			image_count: imageUrls.length,
			has_dimensions: dimensions !== null,
			has_colors: colors !== null
		});

		throw redirect(303, '/admin/inventory');
	}
};
