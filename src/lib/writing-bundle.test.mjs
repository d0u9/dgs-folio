// What the plugins do that go by the files of a Writing bundle: links between bundles, and photo essays.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import remarkDirective from 'remark-directive';

// The plugins find `content/writing` from the directory of the site, as Astro starts it.
const site = await realpath(await mkdtemp(join(tmpdir(), 'folio-bundles-')));
const before = process.cwd();
process.chdir(site);
after(async () => { process.chdir(before); await rm(site, { recursive: true, force: true }); });
const { default: remarkWritingLinks } = await import('./remark-writing-links.mjs');
const { default: remarkPhotoessayBody } = await import('./remark-photoessay-body.mjs');

const index = (fields) => `---\n${fields}\n---\n`;
const files = {
	'writing/260101-here/index.md': index('urlSlug: auto\nlayout: classic'),
	'writing/260102-named/index.md': index('urlSlug: a-name'),
	'writing/260103-plain/index.md': index('urlSlug: auto'),
	'writing/260104-draft/index.md': index('draft: true'),
	'writing/260105-photos/index.md': index('layout: photoessay'),
	'writing/loose/en.md': '',
	'journal/2026/entry/en.md': '',
};
for (const bundle of ['260101-here', '260102-named', '260103-plain', '260104-draft']) for (const lang of ['en', 'zh']) files[`writing/${bundle}/${lang}.md`] = '';
for (const [name, source] of Object.entries(files)) {
	await mkdir(dirname(join(site, 'content', name)), { recursive: true });
	await writeFile(join(site, 'content', name), source);
}

const processor = await createMarkdownProcessor({ remarkPlugins: [remarkDirective, remarkPhotoessayBody, remarkWritingLinks] });
const render = async (markdown, file) => (await processor.render(markdown, { fileURL: pathToFileURL(join(site, 'content', file)) })).code;

test('links to the page of another bundle, in the language of the file', async () => {
	for (const [from, link, address] of [
		['en.md', '../260103-plain/en.md', '/writing/plain/'], ['en.md', '../260102-named/zh.md', '/zh/writing/a-name/'],
		['zh.md', '../260102-named/index.md', '/zh/writing/a-name/'], ['en.md', '../260103-plain/en#part', '/writing/plain/#part'],
		['en.md', 'https://example.com/a.md', 'https://example.com/a.md'], ['en.md', '#part', '#part'],
	]) assert.match(await render(`[a](${link})`, `writing/260101-here/${from}`), new RegExp(`href="${address}"`), link);
});

test('refuses a link that leads to no page', async () => {
	for (const [link, reason] of [
		['../260109-gone/en.md', /does not exist/], ['../260104-draft/en.md', /points at a draft/],
		['../loose/en.md', /outside a Writing bundle/], ['../../journal/2026/entry/en.md', /leaves content\/writing/],
	]) await assert.rejects(render(`[a](${link})`, 'writing/260101-here/en.md'), reason, link);
});

test('leaves links outside Writing alone', async () => {
	assert.match(await render('[a](../gone/en.md)', 'journal/2026/entry/en.md'), /href="\.\.\/gone\/en\.md"/);
});

test('leaves the images out of the text of a photo essay, with their captions', async () => {
	const source = 'One ![a](https://example.com/a.jpg) two.\n\n![b](https://example.com/b.jpg)\n\n:::imgcap\nGone\n:::\n\nLast.\n';
	assert.equal((await render(source, 'writing/260105-photos/en.md')).replace(/\s+/g, ' '), '<p>One two.</p> <p>Last.</p>');
	for (const file of ['writing/260101-here/en.md', 'journal/2026/entry/en.md']) {
		const html = await render(source, file);
		assert.equal(html.match(/<img/g).length, 2);
		assert.match(html, /Gone/);
	}
});
