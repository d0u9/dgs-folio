import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { WechatPublisher } from '../src/converter.mjs';

const publisher = new WechatPublisher();

// The converter's input is HTML carrying the documented block class vocabulary. These fixtures
// stand in for whatever renderer a host application uses, so the package is testable on its own.
const blockHtml = (inner) => `<section>${inner}</section>`;

test('removes inherited inline styles before applying the WeChat baseline', () => {
	const html = publisher.toWechatHtml('<section style="font-size:16px"><p style="font-size:16px;color:red;">Text <strong>bold</strong> <em>italic</em> <a href="#">link</a></p></section>');
	assert.match(html, /<p style="[^"]*font-size:14px;/);
	assert.match(html, /<strong style="[^"]*font-family:inherit;[^"]*font-size:inherit;[^"]*font-weight:700;/);
	assert.match(html, /<em style="[^"]*font-family:inherit;[^"]*font-size:inherit;[^"]*font-style:italic;/);
	assert.match(html, /<a href="#" style="[^"]*font-family:inherit;[^"]*font-size:inherit;[^"]*color:#576b95;/);
	assert.doesNotMatch(html, /font-size:16px|color:red/);
});


test('unwraps the website figure so image and caption stay siblings', () => {
	const html = publisher.toWechatHtml(blockHtml(
		'<figure class="essay-figure"><p><img src="./a.jpg" alt=""></p><div class="essay-image-caption">Caption</div></figure>',
	));
	assert.doesNotMatch(html, /<figure|<\/figure>/);
	assert.match(html, /<img src="\.\/a\.jpg"/);
});

test('emits no classes, ids, scripts, or event handlers', () => {
	const html = publisher.toWechatHtml(blockHtml('<h2 id="heading">Title</h2><p class="x">Body</p>'));
	assert.doesNotMatch(html, /\sclass=|\sid=|<script|<style|\son[a-z]+=/i);
});

test('applies the English preset without touching the Chinese one', () => {
	const source = blockHtml('<p>Text</p>');
	assert.match(publisher.toWechatHtml(source, { lang: 'en' }), /letter-spacing:\.15px;[^"]*line-height:1\.8em;/);
	assert.match(publisher.toWechatHtml(source, { lang: 'zh' }), /letter-spacing:\.8px;[^"]*line-height:2\.2em;/);
});
test('keeps a poem\'s stanzas and line breaks as structure', () => {
	const html = publisher.toWechatHtml(blockHtml('<div class="essay-poem"><p>First line<br>Second line</p><p>New stanza</p></div>'));
	assert.equal([...html.matchAll(/<p style=/g)].length, 2);
	assert.match(html, /First line<br>Second line<\/span><\/p>/);
	assert.match(html, /New stanza<\/span><\/p>/);
	assert.match(html, /<section style="[^"]*padding-left:16px;/);
	assert.doesNotMatch(html, /\sclass=/);
});

test('keeps inline markup inside a block', () => {
	const html = publisher.toWechatHtml(blockHtml('<div class="essay-lead"><p>Lead <strong>bold</strong> and <a href="https://example.com">a link</a></p></div>'));
	assert.match(html, /<strong style="[^"]*font-weight:700;[^"]*">bold<\/strong>/);
	assert.match(html, /<a href="https:\/\/example\.com" style="[^"]*color:#576b95;[^"]*">a link<\/a>/);
});

test('gives every run of lead, epigraph, and aside its own paragraph', () => {
	for (const [tag, className] of [['div', 'essay-lead'], ['div', 'essay-epigraph'], ['aside', 'essay-aside']]) {
		const html = publisher.toWechatHtml(blockHtml(`<${tag} class="${className}"><p>One</p><p>Two</p></${tag}>`));
		assert.equal([...html.matchAll(/<p style=/g)].length, 2, className);
		// Only the first run carries a trailing gap, so the container's padding stays true.
		assert.match(html, /margin:0 0 14px;/, className);
		assert.match(html, /margin:0;/, className);
	}
});

test('keeps a caption list as a sibling of the caption text', () => {
	const html = publisher.toWechatHtml(blockHtml(
		'<div class="essay-image-caption"><p>Caption text</p><ul class="essay-caption-list"><li class="essay-caption-item">One</li></ul></div>',
	));
	// WeChat drops block elements nested inside a paragraph, so the list must not be a child of one.
	assert.match(html, /<\/p><ul style="[^"]*font-size:11px;/);
	assert.match(html, /<p style="[^"]*font-size:11px;/);
	assert.doesNotMatch(html, /<p[^>]*>[^<]*<ul/);
});

test('renders center and spacer without fragile height or flex styles', () => {
	const html = publisher.toWechatHtml(blockHtml(
		'<div class="essay-center" data-height="120px"><p>Centred</p></div>'
		+ '<div class="essay-spacer" data-height="3rem" aria-hidden="true"></div>',
	));
	// A height of 120px becomes symmetric padding rather than a height WeChat would collapse.
	assert.match(html, /<section style="padding:60px 0;margin:0;text-align:center;">/);
	assert.match(html, /Centred/);
	assert.match(html, /&#8203;<br>/);
	assert.doesNotMatch(html, /data-height=/);
	assert.doesNotMatch(html, /(?:style="|;)(?:min-)?height:|display:flex/);
});

// The whole output for every element and block the converter styles. A change to either expected
// file is a change to what readers see, and its commit says why.
for (const lang of ['en', 'zh']) {
	test(`converts a complete article for ${lang}`, async () => {
		const fixture = (name) => readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
		assert.equal(`${publisher.toWechatHtml(await fixture('article.html'), { lang })}\n`, await fixture(`article.${lang}.expected.html`));
	});
}
