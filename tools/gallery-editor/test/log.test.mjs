import assert from 'node:assert/strict';
import test from 'node:test';
import { needsChrome, openPage } from '../../../scripts/test-chrome.mjs';
import { createLog, faultFields, isFault } from '../log.mjs';
import { startEditor } from './harness.mjs';

test('writes the records at or above the level, and refuses an unknown level', () => {
	const written = [];
	const log = createLog({ level: 'warn', write: (...record) => written.push(record) });
	for (const level of ['debug', 'info', 'warn', 'error']) log[level]('Example', { level });
	assert.deepEqual(written, [['warn', 'Example', { level: 'warn' }], ['error', 'Example', { level: 'error' }]]);
	assert.throws(() => createLog({ level: 'loud', write() {} }), /Unknown log level: loud/);
});

test('keeps the cause and the place of a fault, not its text', () => {
	const error = new TypeError('withheld\n    at withheld', { cause: Object.assign(new Error('withheld'), { code: 'ENOTFOUND' }) });
	const fields = faultFields(error);
	assert.deepEqual([isFault(error), fields.type, fields.cause], [true, 'TypeError', 'ENOTFOUND']);
	assert.match(fields.at[0], /log\.test\.mjs/);
	assert.doesNotMatch(JSON.stringify(fields), /withheld/);
	assert.equal(isFault(new Error('refused')), false);
	assert.equal(isFault(undefined), true);
	assert.deepEqual(faultFields(undefined).at, []);
});

test('logs an unforeseen error once, and neither a refusal nor what was sent', async (t) => {
	const editor = await startEditor(t);
	const lines = [];
	t.mock.method(console, 'error', (line) => { lines.push(line); });
	const failed = await editor.postChunks('/api/content/create?slug=secret', ['{ secret']);
	assert.equal(failed.status, 500);
	assert.match(failed.body.error, /JSON/);
	assert.equal(lines.length, 1);
	const [line] = lines;
	const { level, message, route, type, at } = JSON.parse(line);
	assert.deepEqual([level, message, route, type], ['error', 'Unexpected error', 'POST /api/content/create', 'SyntaxError']);
	assert.ok(at.some((frame) => frame.includes('server.mjs')));
	assert.doesNotMatch(line, /secret/);

	assert.equal((await editor.post('/api/content/create', { type: 'writing', slug: '' })).status, 400);
	assert.equal((await editor.post('/api/git/commit', { message: 5 })).status, 400);
	assert.equal(lines.length, 1);
});

test('says in the browser console that stored column widths are unreadable', needsChrome, async (t) => {
	const editor = await startEditor(t);
	const evaluate = await openPage(t, `${editor.origin}/writing`);
	const { records, width } = await evaluate(async () => {
		const seen = [];
		console.warn = (...record) => seen.push(record);
		localStorage.setItem('editor-gallery-columns-collection', '{ broken');
		document.querySelector('[data-workspace="collection"]').click();
		for (let attempt = 0; attempt < 500 && !seen.length; attempt += 1) await new Promise((resolve) => { setTimeout(resolve, 10); });
		return { records: seen, width: document.querySelector('#photo-list').style.getPropertyValue('--gallery-preview-width') };
	});
	assert.deepEqual(records, [['Stored column widths are unreadable, using the defaults', { workspace: 'collection', type: 'SyntaxError' }]]);
	assert.match(width, /^\d+px$/);
});
