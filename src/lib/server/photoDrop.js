/**
 * Photo drop: someone without a login opens a private link and sends in
 * product photos with an ID and a price. Nothing here reaches the store; the
 * items wait in /admin/photo-inbox.
 *
 * The key in the link is the only thing that gives access, so every function
 * that a visitor can reach takes it and checks it first. The Supabase client is
 * passed in, which lets scripts/photo-drop.test.js run without a network.
 */

export const BUCKET = 'photo-drops';
export const MAX_PHOTOS = 12;
/** Vercel refuses request bodies over 4.5 MB, so stay under that. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const MAX_PRICE = 100_000;
const SIGNED_URL_SECONDS = 60 * 60;
const LIST_LIMIT = 1000;

/** @type {Record<string, string>} */
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** @typedef {{ status: number, body: Record<string, any> }} Result */
/** @typedef {{ id: string, item_code: string, price: number, photos: string[], status: string, created_at: string }} Drop */

/** @param {number} status @param {string} error @returns {Result} */
const refuse = (status, error) => ({ status, body: { error } });
const BAD_LINK = refuse(404, 'This link no longer works. Ask for a new one.');
const TRY_AGAIN = 'Could not save. Check your connection and try again.';

/** A new link key: 32 characters, not guessable. */
export function newKey() {
	const bytes = crypto.getRandomValues(new Uint8Array(24));
	return btoa(String.fromCharCode(...bytes))
		.replaceAll('+', '-')
		.replaceAll('/', '_');
}

/**
 * Reads a price as people type it: "$1,299.50", "450".
 * @param {unknown} raw
 * @returns {number | null} Dollars, or null if it isn't a usable price.
 */
export function parsePrice(raw) {
	const text = String(raw ?? '').replace(/[$\s]/g, '');
	if (!/^(\d+|\d{1,3}(,\d{3})+)?(\.\d{1,2})?$/.test(text)) return null;
	const price = Number(text.replaceAll(',', ''));
	return price > 0 && price <= MAX_PRICE ? price : null;
}

/**
 * @param {any} body
 * @returns {{ error: string } | { item_code: string, price: number }}
 */
function readDetails(body) {
	const item_code = String(body?.item_code ?? '').trim();
	if (!item_code) return { error: 'Enter the product ID.' };
	if (item_code.length > 60) return { error: 'The product ID is too long.' };
	const price = parsePrice(body?.price);
	if (price === null) return { error: 'Enter the price as a number, such as 450 or 1299.99.' };
	return { item_code, price };
}

/**
 * @param {any} db
 * @param {string | null | undefined} key
 * @returns {Promise<boolean>}
 */
export async function isActiveKey(db, key) {
	if (!key || key.length < 20 || key.length > 100) return false;
	const { data, error } = await db
		.from('photo_drop_links')
		.select('id')
		.eq('key', key)
		.is('revoked_at', null)
		.maybeSingle();
	if (error) throw new Error(`Failed to check photo link: ${error.message}`);
	return !!data;
}

/**
 * Stores one photo for an item that hasn't been saved yet.
 * @param {{ db: any, key: string | null, itemId: string | null, type: string, bytes: ArrayBuffer }} input
 * @returns {Promise<Result>}
 */
export async function savePhoto({ db, key, itemId, type, bytes }) {
	if (!(await isActiveKey(db, key))) return BAD_LINK;
	if (!itemId || !UUID.test(itemId)) return refuse(400, TRY_AGAIN);
	const extension = EXTENSIONS[type];
	if (!extension) return refuse(415, 'That photo type is not supported. Use a JPG or PNG.');
	if (bytes.byteLength === 0) return refuse(400, 'That photo is empty. Choose it again.');
	if (bytes.byteLength > MAX_PHOTO_BYTES) return refuse(413, 'That photo is too big.');

	const bucket = db.storage.from(BUCKET);
	const { data: existing, error: listError } = await bucket.list(itemId);
	if (listError) {
		console.error('Photo drop list failed:', listError.message);
		return refuse(500, TRY_AGAIN);
	}
	// Twice the limit leaves room for a retry whose first answer got lost.
	if (existing.length >= MAX_PHOTOS * 2) return refuse(400, 'Too many photos for one product.');

	const path = `${itemId}/${crypto.randomUUID()}.${extension}`;
	const { error } = await bucket.upload(path, bytes, { contentType: type });
	if (error) {
		console.error('Photo drop upload failed:', error.message);
		return refuse(500, TRY_AGAIN);
	}
	return { status: 200, body: { path } };
}

/**
 * Saves the product once its photos are stored. Sending the same id again is
 * fine: it answers as if it had just been saved, so a retry never makes two.
 * @param {{ db: any, key: string | null, body: any }} input
 * @returns {Promise<Result>}
 */
export async function saveDrop({ db, key, body }) {
	if (!(await isActiveKey(db, key))) return BAD_LINK;
	const id = body?.id;
	if (typeof id !== 'string' || !UUID.test(id)) return refuse(400, TRY_AGAIN);
	const details = readDetails(body);
	if ('error' in details) return refuse(400, details.error);

	const photos = body.photos;
	if (!Array.isArray(photos) || photos.length === 0) return refuse(400, 'Add at least one photo.');
	if (photos.length > MAX_PHOTOS) return refuse(400, `Use ${MAX_PHOTOS} photos or fewer.`);

	const { data: stored, error: listError } = await db.storage.from(BUCKET).list(id);
	if (listError) {
		console.error('Photo drop list failed:', listError.message);
		return refuse(500, TRY_AGAIN);
	}
	const paths = new Set(stored.map((/** @type {{ name: string }} */ f) => `${id}/${f.name}`));
	if (new Set(photos).size !== photos.length || !photos.every((p) => paths.has(p))) {
		return refuse(400, 'Some photos did not upload. Try again.');
	}

	const { error } = await db.from('photo_drops').insert({ id, ...details, photos });
	if (error && error.code !== '23505') {
		console.error('Photo drop insert failed:', error.message);
		return refuse(500, TRY_AGAIN);
	}
	return { status: 200, body: { saved: true } };
}

/**
 * Fixes the ID or price of an item, or takes it off the list. Only items that
 * haven't been processed can change, and a removed one keeps its photos so the
 * admin can bring it back.
 * @param {{ db: any, key: string | null, body: any }} input
 * @returns {Promise<Result>}
 */
export async function changeDrop({ db, key, body }) {
	if (!(await isActiveKey(db, key))) return BAD_LINK;
	const id = body?.id;
	if (typeof id !== 'string' || !UUID.test(id)) return refuse(400, TRY_AGAIN);

	/** @type {Record<string, any>} */
	let patch;
	if (body.remove === true) {
		patch = { status: 'removed' };
	} else {
		const details = readDetails(body);
		if ('error' in details) return refuse(400, details.error);
		patch = details;
	}
	const { data, error } = await db
		.from('photo_drops')
		.update(patch)
		.eq('id', id)
		.eq('status', 'new')
		.select('id');
	if (error) {
		console.error('Photo drop change failed:', error.message);
		return refuse(500, TRY_AGAIN);
	}
	if (data.length === 0) return refuse(409, 'This product was already processed.');
	return { status: 200, body: { saved: true } };
}

/**
 * Items with links to their photos that work for an hour, newest first.
 * @param {any} db
 * @param {string} status
 * @param {{ mainPhotoOnly?: boolean }} [options]
 * @returns {Promise<Array<Drop & { urls: string[] }>>}
 */
export async function listDrops(db, status, { mainPhotoOnly = false } = {}) {
	const { data, error } = await db
		.from('photo_drops')
		.select('id, item_code, price, photos, status, created_at')
		.eq('status', status)
		.order('created_at', { ascending: false })
		.limit(LIST_LIMIT);
	if (error) throw new Error(`Failed to load photo drops: ${error.message}`);

	/** @type {Drop[]} */
	const drops = data;
	const wanted = drops.flatMap((d) => (mainPhotoOnly ? d.photos.slice(0, 1) : d.photos));
	/** @type {Map<string, string>} */
	const urls = new Map();
	if (wanted.length > 0) {
		const { data: signed, error: signError } = await db.storage
			.from(BUCKET)
			.createSignedUrls(wanted, SIGNED_URL_SECONDS);
		// The list is still useful without pictures, so carry on.
		if (signError) console.error('Failed to sign photo links:', signError.message);
		for (const s of signed ?? []) if (s.signedUrl) urls.set(s.path, s.signedUrl);
	}
	return drops.map((d) => ({
		...d,
		price: Number(d.price),
		urls: d.photos.flatMap((p) => urls.get(p) ?? [])
	}));
}

/**
 * The active link's key, if there is one.
 * @param {any} db
 * @returns {Promise<string | null>}
 */
export async function activeKey(db) {
	const { data, error } = await db
		.from('photo_drop_links')
		.select('key')
		.is('revoked_at', null)
		.order('created_at', { ascending: false })
		.limit(1)
		.maybeSingle();
	if (error) throw new Error(`Failed to load photo link: ${error.message}`);
	return data?.key ?? null;
}

/**
 * Makes a new link and stops every earlier one.
 * @param {any} db
 */
export async function replaceKey(db) {
	const { error: revokeError } = await db
		.from('photo_drop_links')
		.update({ revoked_at: new Date().toISOString() })
		.is('revoked_at', null);
	if (revokeError) throw new Error(`Failed to stop the old link: ${revokeError.message}`);
	const { error } = await db.from('photo_drop_links').insert({ key: newKey() });
	if (error) throw new Error(`Failed to create photo link: ${error.message}`);
}
