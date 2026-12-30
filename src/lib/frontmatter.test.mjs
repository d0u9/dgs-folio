import assert from 'node:assert/strict';
import test from 'node:test';
import { frontmatterField, frontmatterList, replaceField } from './frontmatter.mjs';
import { writingSlug } from './writing-slug.mjs';

const read = (line, field = 'title') => frontmatterField(`---\n${line}\n---\n\nBody\n`, field);

test('reads a scalar without its comment or quotes', () => {
	assert.equal(read('draft: true # later', 'draft'), 'true');
	assert.equal(read('title: Plain text'), 'Plain text');
	assert.equal(read('title: "Plate #1" # a comment'), 'Plate #1');
	assert.equal(read("title: 'It''s #2'"), "It's #2");
	assert.equal(read('title: C#'), 'C#');
	assert.equal(read('title: Say "hi"'), 'Say "hi"');
	assert.equal(read('title: # nothing'), '');
	for (const text of ['Say "hi": yes', 'Back\\slash', 'Two\nlines']) assert.equal(read(`title: ${JSON.stringify(text)}`), text);
});

test('ignores the body and says when a field is not stated', () => {
	assert.equal(frontmatterField('---\ntitle: A\n---\n\ndraft: true\n', 'draft'), undefined);
	assert.equal(frontmatterField('draft: true\n', 'draft'), undefined);
});

test('takes the slug from urlSlug, and from the directory name when it states none', () => {
	assert.equal(writingSlug('260101-first', 'chosen'), 'chosen');
	for (const none of ['auto', '', undefined]) assert.equal(writingSlug('260101-first', none), 'first');
});

test('reads a value written over several lines', () => {
	for (const [lines, value] of [
		['title: |-\n  One #1\n    two\n\n  three', 'One #1\n  two\n\nthree'],
		['title: >\n  One\n  two\n\n  three', 'One two\nthree'],
		['title: One\n  two', 'One two'],
		['title: "One\n  #2"', 'One #2'],
		['title: One\n  # a comment', 'One'],
		['title:\n  - one', ''],
	]) {
		assert.equal(read(`${lines}\ndraft: true`), value);
		assert.equal(read(`${lines}\ndraft: true`.replaceAll('\n', '\r\n')), value);
	}
});

test('replaces a value together with every line it was written on', () => {
	for (const lines of ['title: One', 'title: |-\n  One\n\n  two', 'title: One\n  two', 'title: "One\n  two"', 'title:\n  - one\n  - two', 'title: [one,\n  two]']) {
		assert.equal(replaceField(`a: 1\n${lines}\n\n# note\nb: 2\n`, 'title', "$& $'"), "a: 1\ntitle: $& $'\n\n# note\nb: 2\n");
	}
	assert.equal(replaceField('title: One # c\n  # kept\nb: 2\n', 'title', 'x'), 'title: x\n  # kept\nb: 2\n');
	assert.equal(replaceField('a: 1\n', 'title', 'x'), 'a: 1\n');
});

test('reads a list written one item to a line or in brackets', () => {
	const list = (lines) => frontmatterList(`---\n${lines}\ndraft: true\n---\n`, 'tags');
	for (const lines of ['tags:\n  - one\n  - "two"', "tags: [one, 'two']", 'tags: \n\t- one\n\t- two  ', 'tags:\n\n  - one\n\n  - two']) {
		assert.deepEqual(list(lines), ['one', 'two'], lines);
		assert.deepEqual(list(lines.replaceAll('\n', '\r\n')), ['one', 'two'], lines);
	}
	for (const lines of ['tags: []', 'tags: auto', 'tags:', 'other:\n  - one']) assert.deepEqual(list(lines), [], lines);
});
