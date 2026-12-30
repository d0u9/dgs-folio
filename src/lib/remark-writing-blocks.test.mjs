import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import remarkDirective from 'remark-directive';
import remarkWritingBlocks from './remark-writing-blocks.mjs';

// The website's own rendering of the reusable blocks. The WeChat side renders the same Markdown
// through its own pipeline and is tested in packages/wechat-publisher.
const processor = await createMarkdownProcessor({ remarkPlugins: [remarkDirective, remarkWritingBlocks] });
const render = async (markdown) => (await processor.render(markdown)).code;

test('keeps a time of day out of the directive syntax', async () => {
	// remark-directive claims any colon followed by a word or digit. Left alone it turns 10:30 into
	// "10" plus an empty element, silently dropping the minutes and splitting the paragraph — which
	// is exactly what shipped on the site until this was fixed.
	const html = await render('It was 10:30, then 4:30, and 12:00:00.\n\n下午4:30出发。\n');
	assert.match(html, /<p>It was 10:30, then 4:30, and 12:00:00\.<\/p>/);
	assert.match(html, /<p>下午4:30出发。<\/p>/);
	assert.doesNotMatch(html, /<div><\/div>/);
});

test('restores an unknown inline directive as the text the author typed', async () => {
	const html = await render('See :note for details, and ::alsothis.\n');
	assert.match(html, /:note/);
	assert.match(html, /::alsothis/);
	assert.doesNotMatch(html, /<div><\/div>/);
});

test('renders each block with its class', async () => {
	const html = await render(
		':::lead\nLead\n:::\n\n:::poem\nPoem\n:::\n\n:::epigraph\nEpigraph\n:::\n\n'
		+ ':::aside\nAside\n:::\n\n:::compnote\nNote\n:::\n',
	);
	for (const [tag, className] of [
		['div', 'essay-lead'], ['div', 'essay-poem'], ['div', 'essay-epigraph'],
		['aside', 'essay-aside'], ['div', 'essay-comp-note'],
	]) {
		assert.match(html, new RegExp(`<${tag} class="${className}"><p>`), className);
	}
});

test('keeps stanzas as paragraphs and authored breaks as real elements', async () => {
	const html = await render(':::poem\nOne\nTwo\n\nThree\n:::\n');
	assert.match(html, /<div class="essay-poem"><p>One<br>\nTwo<\/p><p>Three<\/p><\/div>/);
});

test('keeps inline markup working inside a block', async () => {
	const html = await render(':::lead\nA **bold** word and a [link](https://example.com)\n:::\n');
	assert.match(html, /<strong>bold<\/strong>/);
	assert.match(html, /<a href="https:\/\/example\.com">link<\/a>/);
});

test('pairs a caption with the image directly above it', async () => {
	const html = await render('![Alt](./a.jpg)\n\n:::imgcap\nCaption\n:::\n');
	assert.match(html, /<figure class="essay-figure">/);
	assert.match(html, /<div class="essay-image-caption"><p>Caption<\/p><\/div>/);
	assert.match(html, /<\/figure>/);
});

test('leaves a caption unwrapped when no image precedes it', async () => {
	const html = await render('Just text.\n\n:::imgcap\nCaption\n:::\n');
	assert.doesNotMatch(html, /<figure/);
	assert.match(html, /<div class="essay-image-caption">/);
});

test('tags caption lists so they take the caption type', async () => {
	const html = await render(':::imgcap\nCaption\n\n- One\n- Two\n:::\n');
	assert.match(html, /<ul class="essay-caption-list">/);
	assert.match(html, /<li class="essay-caption-item">One<\/li>/);
});

test('carries block height as both a data attribute and a custom property', async () => {
	const html = await render(':::center{height=120px}\nMiddle\n:::\n\n:::spacer{height=3rem}\n:::\n');
	assert.match(html, /<div class="essay-center" data-height="120px" style="--essay-block-height:120px">/);
	assert.match(html, /<div class="essay-spacer" data-height="3rem" style="--essay-block-height:3rem" aria-hidden="true">/);
});

test('ignores a height that is not a length', async () => {
	const html = await render(':::center{height=javascript:alert(1)}\nMiddle\n:::\n');
	assert.doesNotMatch(html, /javascript:/);
	assert.match(html, /<div class="essay-center"><p>Middle<\/p><\/div>/);
});
