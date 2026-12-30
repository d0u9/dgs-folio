import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDiff } from '../diff.js';

const header = ['diff --git a/en.md b/en.md', 'index 1111111..2222222 100644', '--- a/en.md', '+++ b/en.md'];
const parse = (...lines) => parseDiff([...header, ...lines].join('\n'));
const texts = (hunk) => hunk.rows.map(({ left, right }) => [left.text, right.text]);

test('reads changed lines that look like file headers', () => {
	const [hunk, ...rest] = parse('@@ -1,4 +1,3 @@', '----', '--- item', '-title: Old', '++++', '+++ item', ' ---');
	assert.equal(rest.length, 0);
	assert.deepEqual(texts(hunk), [['---', '+++'], ['-- item', '++ item'], ['title: Old', undefined], ['---', '---']]);
});

test('numbers both sides and pairs deleted with added lines', () => {
	const [first, second] = parse('@@ -2,3 +2,4 @@ Heading', ' same', '-old', '+new', '+extra', ' end', '\\ No newline at end of file', '@@ -20 +21 @@', '-gone', '');
	assert.deepEqual([first.oldLine, first.newLine, first.title, second.oldLine, second.newLine, second.title], [2, 2, 'Heading', 20, 21, '']);
	assert.deepEqual(first.rows, [
		{ left: { number: 2, text: 'same' }, right: { number: 2, text: 'same' } },
		{ left: { number: 3, text: 'old', change: 'delete' }, right: { number: 3, text: 'new', change: 'add' } },
		{ left: { change: 'placeholder' }, right: { number: 4, text: 'extra', change: 'add' } },
		{ left: { number: 4, text: 'end' }, right: { number: 5, text: 'end' } },
	]);
	assert.deepEqual(second.rows, [{ left: { number: 20, text: 'gone', change: 'delete' }, right: { change: 'placeholder' } }]);
});

test('finds no hunks in text that is not a patch', () => {
	assert.deepEqual(parseDiff('Binary file'), []);
	assert.deepEqual(parseDiff(''), []);
});

test('reads a change longer than a call can take as arguments', () => {
	assert.equal(parseDiff(`@@ -0,0 +1,300000 @@\n${'+x\n'.repeat(300_000)}`)[0].rows.length, 300_000);
});
