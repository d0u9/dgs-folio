import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { languagePaths, languagePrefix } from './language-path.mjs';
import { collectionAddress, journalAddress, projectAddress, slugOf, writingAddress } from './page-address.mjs';
import { publishedTag, publishedTags, taggedAsPublished } from './published-tags.mjs';

test('publishes only the tags that opted in, once each and without the prefix', () => {
	assert.deepEqual(publishedTags(['pub/travel', 'private', 'pub/ travel', 'pub/', 'public', 'pub/a/b']), ['travel', 'a/b']);
	assert.equal(publishedTag('draft-idea'), '');
	assert.equal(publishedTag(taggedAsPublished('travel')), 'travel');
});

test('pairs the two language versions of an address', () => {
	assert.deepEqual([languagePrefix('en'), languagePrefix('zh')], ['', '/zh']);
	for (const [path, en, zh] of [['/', '/', '/zh/'], ['/zh/', '/', '/zh/'], ['/writing/', '/writing/', '/zh/writing/'], ['/zh/writing/', '/writing/', '/zh/writing/'], ['/zhejiang/', '/zhejiang/', '/zh/zhejiang/']]) {
		assert.deepEqual(languagePaths(path), { en, zh });
	}
});

test('gives each kind of page its address in both languages', () => {
	assert.deepEqual([writingAddress('first', 'en'), writingAddress('first', 'zh')], ['/writing/first/', '/zh/writing/first/']);
	assert.equal(journalAddress('2026/260102-0304', 2026, 'zh'), '/zh/journal/2026/#2026/260102-0304');
	assert.deepEqual([collectionAddress(slugOf('chosen', 'example'), 'en'), projectAddress(slugOf(undefined, 'example'), 'zh')], ['/collection/chosen/', '/zh/projects/example/']);
});

test('no page puts the address of another one together itself', async () => {
	const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
	const pages = (await readdir(directory, { recursive: true })).filter((name) => name.endsWith('.astro'));
	assert.ok(pages.length > 50);
	pages.push('../tools/gallery-editor/app.js', '../tools/gallery-editor/server.mjs');
	for (const name of pages) {
		const source = await readFile(path.join(directory, name), 'utf8');
		assert.doesNotMatch(source, /(?<!content)\/(?:collection|projects|journal|writing|tags)\/\$\{/, `${name}: use page-address.mjs, or the href of the owner`);
	}
});
