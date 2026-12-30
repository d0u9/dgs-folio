import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate } from './date-format.mjs';

test('writes a date in the language of its page, and refuses one without', () => {
	const date = new Date('2026-01-02T03:04:00Z');
	assert.equal(formatDate(date, 'en', { timeZone: 'UTC' }), 'Jan 2, 2026');
	assert.equal(formatDate(date, 'zh', { timeZone: 'UTC' }), '2026年1月2日');
	assert.throws(() => formatDate(date, undefined), /needs the language/);
});
