import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate } from './date-format.mjs';
import { isTimeZone, timeAt, timeFromClock } from './zoned-time.mjs';

const clock = (text) => {
	const [year, month, day, hour, minute] = text.split(/[- :]/);
	return { year, month, day, hour, minute };
};
const offset = (timeZone, text) => timeFromClock(timeZone, clock(text))?.offset;

test('finds the offset in force at a time read off the clock', () => {
	assert.equal(offset('Australia/Sydney', '2026-07-01 12:00'), '+10:00');
	assert.equal(offset('Australia/Sydney', '2026-01-01 12:00'), '+11:00');
	// Daylight saving starts at 02:00 on 4 October 2026 and ends at 03:00 on 5 April 2026.
	assert.equal(offset('Australia/Sydney', '2026-10-04 01:59'), '+10:00');
	assert.equal(offset('Australia/Sydney', '2026-10-04 03:00'), '+11:00');
	assert.equal(offset('Australia/Sydney', '2026-04-05 01:59'), '+11:00');
	assert.equal(offset('Australia/Sydney', '2026-04-05 03:00'), '+10:00');
	assert.equal(offset('Australia/Sydney', '2026-04-05 02:30'), '+11:00', 'the first of two');
	assert.equal(offset('Australia/Sydney', '2026-10-04 02:30'), '+11:00', 'a skipped hour');
	assert.equal(offset('America/New_York', '2026-07-01 12:00'), '-04:00');
	assert.equal(offset('America/St_Johns', '2026-01-01 00:00'), '-03:30');
	assert.equal(offset('UTC', '2026-01-01 00:00'), '+00:00');
});

test('knows when a date or time does not exist', () => {
	for (const text of ['2026-02-29 00:00', '2026-13-01 00:00', '2026-04-31 00:00', '2026-01-01 24:00', '2026-01-01 00:60']) assert.equal(offset('UTC', text), undefined);
	assert.equal(offset('UTC', '2028-02-29 00:00'), '+00:00');
	assert.equal(offset('UTC', 'a-b-c d:e'), undefined);
});

test('reads the clock of the time zone, not of the machine', () => {
	assert.deepEqual(timeAt('Asia/Kolkata', new Date('2026-12-31T18:30:05Z')), { year: '2027', month: '01', day: '01', hour: '00', minute: '00', second: '05', offset: '+05:30' });
});

test('recognises the name of a time zone', () => {
	for (const name of ['Australia/Sydney', 'UTC']) assert.equal(isTimeZone(name), true);
	for (const name of ['Australia/Sidney', '', undefined, 5]) assert.equal(isTimeZone(name), false);
});

test('writes a date in the language of the page and in the zone it is given', () => {
	const date = new Date('2026-01-01T20:04:00Z');
	const timeZone = 'Asia/Tokyo';
	assert.deepEqual([formatDate(date, 'en', { timeZone }), formatDate(date, 'zh', { timeZone })], ['Jan 2, 2026', '2026年1月2日']);
	assert.deepEqual([formatDate(date, 'en', { timeZone, mode: 'date-time' }), formatDate(date, 'zh', { timeZone, mode: 'date-time' })], ['Jan 2, 2026, 05:04', '2026年1月2日 05:04']);
});
