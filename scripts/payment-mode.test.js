import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTakeRealPayments } from '../src/lib/server/paymentMode.js';

test('production on a test key cannot take real payments', () => {
	assert.equal(canTakeRealPayments('sk_test_abc', 'production'), false);
	assert.equal(canTakeRealPayments('rk_test_abc', 'production'), false);
});

test('production on a live key behaves normally', () => {
	assert.equal(canTakeRealPayments('sk_live_abc', 'production'), true);
	assert.equal(canTakeRealPayments('rk_live_abc', 'production'), true);
});

test('previews and local dev keep test checkout', () => {
	for (const env of ['preview', 'development', '', undefined]) {
		assert.equal(canTakeRealPayments('sk_test_abc', env), true);
		assert.equal(canTakeRealPayments('rk_test_abc', env), true);
	}
});

test('production without a recognisable live key cannot take real payments', () => {
	for (const key of [
		'',
		undefined,
		'pk_live_abc',
		'x_sk_live_abc',
		' sk_test_abc',
		'"sk_test_abc"'
	]) {
		assert.equal(canTakeRealPayments(key, 'production'), false);
	}
});

test('no key means no checkout anywhere', () => {
	for (const env of ['production', 'preview', undefined]) {
		assert.equal(canTakeRealPayments('', env), false);
		assert.equal(canTakeRealPayments(undefined, env), false);
	}
});
