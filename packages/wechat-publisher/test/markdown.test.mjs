import assert from 'node:assert/strict';
import test from 'node:test';
import { assertSelfContained, findForeignReferences, parseFrontmatter, renderMarkdown } from '../src/markdown.mjs';

test('separates frontmatter from the body', () => {
	const { frontmatter, content } = parseFrontmatter('---\ntitle: A title\ncover: ./c.jpg\n---\n\nBody.\n');
	assert.deepEqual(frontmatter, { title: 'A title', cover: './c.jpg' });
	assert.equal(content.trim(), 'Body.');
});

test('treats a document without frontmatter as all body', () => {
	const { frontmatter, content } = parseFrontmatter('Just a body.\n');
	assert.deepEqual(frontmatter, {});
	assert.equal(content.trim(), 'Just a body.');
});

test('renders blocks into the documented class vocabulary', async () => {
	const { html } = await renderMarkdown(':::poem\nOne\nTwo\n\nThree\n:::\n\n:::imgcap\nCaption\n:::\n');
	assert.match(html, /<div class="essay-poem"><p>One<br>\nTwo<\/p><p>Three<\/p><\/div>/);
	assert.match(html, /<div class="essay-image-caption"><p>Caption<\/p><\/div>/);
});

test('keeps inline markup and blank-line runs inside a block', async () => {
	const { html } = await renderMarkdown(':::lead\nA **bold** word and a [link](https://example.com)\n\nA second run\n:::\n');
	assert.match(html, /<strong>bold<\/strong>/);
	assert.match(html, /<a href="https:\/\/example\.com">link<\/a>/);
	assert.equal([...html.matchAll(/<p>/g)].length, 2);
});

test('carries the height of center and spacer as data attributes', async () => {
	const { html } = await renderMarkdown(':::center{height=120px}\nMiddle\n:::\n\n:::spacer{height=3rem}\n:::\n');
	assert.match(html, /<div class="essay-center" data-height="120px">/);
	assert.match(html, /<div class="essay-spacer" data-height="3rem" aria-hidden="true">/);
	// The custom property the website needs is a website detail and has no business here.
	assert.doesNotMatch(html, /--essay-block-height/);
});

test('applies typographic quotes and dashes', async () => {
	const { html } = await renderMarkdown("Don't stop -- keep going.\n");
	assert.match(html, /Don’t stop — keep going\./);
});

test('drops raw HTML rather than passing scripts through', async () => {
	const { html } = await renderMarkdown('<script>alert(1)</script>\n\n<iframe src="https://example.com"></iframe>\n\nText.\n');
	assert.doesNotMatch(html, /<script|<iframe/i);
	assert.match(html, /Text\./);
});

test('accepts an article whose only local references are images', () => {
	const html = '<p><img src="./a.jpg"><img src="https://cdn.example.com/b.png"></p>'
		+ '<p><a href="https://example.com">out</a><a href="mailto:a@b.com">mail</a></p>';
	assert.deepEqual(findForeignReferences(html), []);
	assert.doesNotThrow(() => assertSelfContained(html));
});

test('rejects every reference that is not an image', () => {
	const problems = findForeignReferences(
		'<a href="../other/zh.md">a</a><a href="./report.pdf">b</a><a href="/about">c</a>'
		+ '<a href="#section">d</a><img src="./notes.txt"><img src="data:image/png;base64,AA">',
	);
	assert.equal(problems.length, 6);
	assert.ok(problems.some((problem) => problem.includes('../other/zh.md')));
	assert.ok(problems.some((problem) => problem.includes('#section')));
	assert.ok(problems.some((problem) => problem.includes('./notes.txt')));
	assert.ok(problems.some((problem) => problem.includes('data:')));
});

test('names every offending reference in one error', () => {
	assert.throws(
		() => assertSelfContained('<a href="./one.md">a</a><a href="./two.md">b</a>'),
		(error) => error.message.includes('./one.md') && error.message.includes('./two.md'),
	);
});

test('reports a percent-encoded reference the way the author wrote it', () => {
	const [problem] = findForeignReferences('<a href="#%E4%B8%80">x</a>');
	assert.match(problem, /#一/);
});

test('keeps a time of day out of the directive syntax', async () => {
	// `remark-directive` claims any colon followed by a word or digit. Left alone it turns 10:30
	// into "10" plus an empty element, silently dropping the minutes and splitting the paragraph.
	const { html } = await renderMarkdown('It was 10:30, then 4:30, and 12:00:00.\n\n下午4:30出发。\n');
	assert.match(html, /<p>It was 10:30, then 4:30, and 12:00:00\.<\/p>/);
	assert.match(html, /<p>下午4:30出发。<\/p>/);
	assert.doesNotMatch(html, /<div><\/div>/);
});

test('restores an unknown inline directive as the text the author typed', async () => {
	const { html } = await renderMarkdown('See :note for details, and ::alsothis.\n');
	assert.match(html, /:note/);
	assert.match(html, /::alsothis/);
	assert.doesNotMatch(html, /<div><\/div>/);
});

test('still recognises the ::: blocks after restoring inline directives', async () => {
	const { html } = await renderMarkdown(':::poem\n发车 10:30\n:::\n');
	assert.match(html, /<div class="essay-poem"><p>发车 10:30<\/p><\/div>/);
});

test('shows the caption of an interactive example in its place', async () => {
	const { html } = await renderMarkdown('Before.\n\n::demo[Drag the *slider* at 10:30.]{src="wave" height="420px"}\n\nAfter.\n');
	assert.equal(html, '<p>Before.</p>\n<p>Drag the <em>slider</em> at 10:30.</p>\n<p>After.</p>');
});
