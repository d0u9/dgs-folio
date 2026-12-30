import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveTranslation } from './writing-translation.mjs';

const created = new Date('2026-01-01T00:00:00Z');
const shared = { createdAt: created, link: 'https://example.com/shared', author: 'Alice' };
const stated = { title: 'Title', description: 'Description', date: 'none', createdAt: 'none', link: 'none' };
const images = { 'images/01.jpg': { src: '/01.webp' } };
const resolve = (frontmatter, inherited = shared) => resolveTranslation({
	file: 'example/en.md',
	module: { Content: 'body', frontmatter: { ...stated, ...frontmatter } },
	shared: inherited,
	findImage: (path) => images[path],
});

test('inherits from the bundle whatever is none or left out', () => {
	assert.deepEqual(resolve({}), {
		Content: 'body',
		frontmatter: { ...stated, date: created, createdAt: created, link: shared.link, cover: undefined, author: 'Alice', provenance: 'original' },
	});
	assert.equal(resolve({ author: 'none' }).frontmatter.author, 'Alice');
	assert.equal(resolve({ author: ' ' }).frontmatter.author, 'Alice');
	assert.equal(resolve({ cover: 'none' }).frontmatter.cover, undefined);
});

test('prefers what the language file states', () => {
	const own = { date: '2026-02-02', createdAt: '2026-02-01', link: 'https://example.com/own', cover: './images/01.jpg', author: ' Bob ', provenance: 'translated ' };
	assert.deepEqual(resolve(own).frontmatter, { ...stated, ...own, cover: images['images/01.jpg'], author: 'Bob', provenance: 'translated' });
	assert.equal(resolve({ createdAt: '2026-02-01' }).frontmatter.date, '2026-02-01');
	assert.equal(resolve({ date: '2026-02-02' }, {}).frontmatter.date, '2026-02-02');
});

test('refuses a file that is missing, incomplete or malformed, and names it', () => {
	const without = (field) => {
		const { [field]: _, ...frontmatter } = stated;
		return () => resolveTranslation({ file: 'example/en.md', module: { frontmatter }, shared, findImage: () => undefined });
	};
	assert.throws(() => resolveTranslation({ file: 'example/en.md', shared }), /Missing Writing translation: example\/en\.md/);
	for (const field of ['title', 'description']) assert.throws(without(field), /must define title and description: example\/en\.md/);
	for (const field of ['date', 'createdAt', 'link']) assert.throws(without(field), new RegExp(`must state ${field} .*example/en\\.md`));
	for (const field of ['date', 'createdAt']) assert.throws(() => resolve({ [field]: 'soon' }), new RegExp(`translation ${field} must be .*example/en\\.md`));
	for (const link of ['example.com', 'ftp://example.com', '']) assert.throws(() => resolve({ link }), /link must be .*example\/en\.md/);
	assert.throws(() => resolve({ cover: './images/02.jpg' }), /example\/en\.md declares \.\/images\/02\.jpg/);
	assert.throws(() => resolve({}, {}), /must define date or inherit a createdAt value: example\/en\.md/);
});
