import test from 'node:test';
import assert from 'node:assert/strict';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import journalExcerpt from './journal-excerpt.mjs';

const render = async (value, path = 'content/journal/2026/entry/en.md') => {
	const pipeline = unified().use(remarkParse).use(remarkRehype, { allowDangerousHtml: true }).use(journalExcerpt).use(rehypeStringify);
	const file = await pipeline.process({ path, value, data: { astro: { frontmatter: { title: 'Kept' } } } });
	return file.data.astro.frontmatter;
};

test('Journal provides plain text from the first paragraph, with inline content decoded once', async () => {
	const source = '# Morning\n\n![Image](./cover.jpg)\n\nSalt &amp; [water *today*](./next/)  \nwith `x < y` and &#x2605;.\n\nNot included.';
	assert.deepEqual(await render(source), { title: 'Kept', journalExcerpt: 'Salt & water today with x < y and \u2605.' });
	assert.equal((await render('A **short** note.', 'content/journal/2026/entry/zh.md')).journalExcerpt, 'A short note.');
});

test('an empty Journal body and a different section have no Journal excerpt', async () => {
	assert.deepEqual(await render('# Heading only'), { title: 'Kept' });
	assert.deepEqual(await render('An essay.', 'content/writing/entry/en.md'), { title: 'Kept' });
});

test('paragraph attributes do not affect the excerpt and nested paragraphs stay out', async () => {
	const source = [
		'<blockquote><p>Nested</p></blockquote>',
		'<p class="lead">A <strong>walk</strong><br>by the &amp; sign. <script>hidden()</script></p>',
		'Later.',
	].join('\n\n');
	assert.equal((await render(source)).journalExcerpt, 'A walk by the & sign.');
	assert.equal((await render('First <em>light</em> &amp; rain.')).journalExcerpt, 'First light & rain.');
});
