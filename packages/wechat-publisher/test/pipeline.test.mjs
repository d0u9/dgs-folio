import assert from 'node:assert/strict';
import test from 'node:test';
import { renderForWechat as convert } from '../src/markdown.mjs';

// The whole WeChat pipeline, Markdown in and draft-ready HTML out. converter.test.mjs covers the
// HTML-in/HTML-out half on its own; this file checks that the Markdown front half feeds it the
// block vocabulary it expects.

test('converts ordinary Markdown to inline-only WeChat HTML', async () => {
	const result = await convert(`---
title: Test
description: Description
---

Paragraph with **emphasis**.

## Heading

![Alt](./images/one.jpg)
`);
	assert.equal(result.frontmatter.title, 'Test');
	assert.match(result.html, /<p style="[^"]*margin:25px 0;[^"]*font-size:14px;[^"]*letter-spacing:\.8px;[^"]*line-height:2\.2em;[^"]*text-align:justify;/);
	assert.match(result.html, /<p style="[^"]*font-family:mp-quote,'PingFang SC'/);
	assert.match(result.html, /<p style="[^"]*font-size:14px;[^>]*><span style="display:inline;[^"]*max-width:100%;[^"]*font-size:14px;[^"]*letter-spacing:\.8px;[^"]*line-height:2\.2em;[^"]*overflow-wrap:break-word;[^"]*text-align:justify;[^"]*word-break:normal;"/);
	assert.match(result.html, /<h2 style="/);
	assert.match(result.html, /<h2 style="[^"]*color:rgb\(0,128,128\)[^"]*font-size:20px;[^"]*text-align:center;/);
	assert.match(result.html, /<img src="\.\/images\/one\.jpg" alt="Alt" style="/);
	// No caption follows, so the image paragraph keeps a full paragraph gap underneath it.
	assert.match(result.html, /<p style="[^"]*margin:25px 0 25px;[^"]*font-size:0;[^"]*line-height:0;[^>]*><img src="\.\/images\/one\.jpg"/);
	assert.doesNotMatch(result.html, /\sclass=/);
	assert.doesNotMatch(result.html, /\sid=/);
});

test('compacts structural whitespace that WeChat turns into empty list items', async () => {
	const result = await convert(`---
title: Lists
description: Description
---

- First
- Second

1. One
2. Two
`);
	assert.doesNotMatch(result.html, /<(?:ul|ol)\b[^>]*>\s+<li\b/);
	assert.doesNotMatch(result.html, /<\/li>\s+<li\b/);
	assert.doesNotMatch(result.html, /<\/li>\s+<\/(?:ul|ol)>/);
});

test('keeps inferred reusable blocks in the published typography system', async () => {
	const result = await convert(`---
title: Blocks
description: Description
---

:::poem
First line
Second line
:::

:::lead
Lead
:::

:::epigraph
Epigraph
:::

![Alt](./images/one.jpg)

:::imgcap
Caption
:::

:::compnote
Note
:::
`);
	assert.match(result.html, /font-size:14px;[^>]*>First line<br>Second line/);
	assert.match(result.html, /padding-left:16px;[^>]*font-size:14px;/);
	assert.match(result.html, /padding:14px 16px;[^>]*border-left:3px solid rgb\(216,216,216\);[^>]*background:rgb\(247,247,247\);[^>]*font-size:14px;[^>]*line-height:1\.7;[^>]*>.*Lead/s);
	assert.match(result.html, /font-size:12px;[^>]*>.*Epigraph/s);
	assert.match(result.html, /padding:0 0 16px;[^>]*font-size:11px;[^>]*line-height:1\.7;[^>]*>.*Caption/s);
	assert.match(result.html, /font-size:11px;[^>]*text-align:right;[^>]*>.*Note/s);
});

test('keeps an imgcap list as real list elements in the caption typography', async () => {
	const result = await convert(`---
title: Caption list
description: Description
---

![Alt](./images/one.jpg)

:::imgcap
Caption line one
Caption line two
1. First frame
2. Second frame
:::
`, { lang: 'en' });
	assert.match(result.html, /<section style="[^"]*font-size:11px;[^>]*><p style="/);
	assert.match(result.html, /<p style="[^"]*font-size:11px;[^"]*line-height:1\.55;[^>]*>.*Caption line one<br>Caption line two/s);
	assert.match(result.html, /<ol style="[^"]*padding:0 0 0 22px;[^"]*font-size:11px;[^"]*line-height:1\.55;/);
	assert.match(result.html, /<li style="[^"]*font-size:11px;[^"]*line-height:1\.55;[^>]*>First frame<\/li><li [^>]*>Second frame<\/li>/);
	assert.doesNotMatch(result.html, /<p[^>]*>(?:(?!<\/p>)[\s\S])*<(?:ul|ol)\b/);
	assert.doesNotMatch(result.html, /font-size:11px;[^"]*font-size:14px;[^>]*>First frame/);
	assert.doesNotMatch(result.html, /<figure|<\/figure>/i);
	assert.doesNotMatch(result.html, /\sclass=/);
});

test('renders center and spacer as non-empty paragraphs without fragile height or flex styles', async () => {
	const result = await convert(`---
title: Layout blocks
description: Description
---

:::center{height=120px}
Centered line
:::

:::spacer{height=4rem}
:::
`);
	// The block is a section holding a paragraph now, so the height still becomes symmetric padding
	// on the container while the line itself stays a real paragraph.
	assert.match(result.html, /<section style="padding:60px 0;margin:0;text-align:center;"><p style="[^"]*text-align:center;[^>]*>.*Centered line/s);
	assert.match(result.html, /<p style="[^"]*padding:4rem 0 0;[^\"]*font-size:0;[^\"]*line-height:0;[^>]*aria-hidden="true">&#8203;<br><\/p>/);
	assert.doesNotMatch(result.html, /(?:style="|;)(?:min-)?height:|display:flex|align-items:|justify-content:/);
	assert.doesNotMatch(result.html, /data-height=/);
	assert.doesNotMatch(result.html, /\sclass=/);
});

test('uses structural paragraphs and breaks for poems', async () => {
	const result = await convert(`---
title: Poem
description: Description
---

:::poem
First line
Second line

Next stanza
:::
`);
	assert.equal((result.html.match(/<p\b/g) ?? []).length, 2);
	assert.equal((result.html.match(/<br>/g) ?? []).length, 1);
	assert.doesNotMatch(result.html, /\sclass=/);
});

test('keeps blank lines inside lead, epigraph, and aside as separate paragraphs', async () => {
	const result = await convert(`---
title: Display copy
description: Description
---

:::lead
Lead first line
Lead second line

Lead after a blank line
:::

:::epigraph
Quotation

\u2014 Attribution
:::

:::aside
Aside first run

Aside second run
:::
`);
	assert.equal((result.html.match(/<p\b/g) ?? []).length, 6);
	assert.match(result.html, /font-size:14px;[^>]*text-align:left;[^>]*>Lead first line<br>Lead second line<\/span><\/p><p /);
	assert.match(result.html, /margin:0 0 14px;[^"]*font-size:12px;[^"]*text-align:right;[\s\S]*?>Quotation/);
	assert.match(result.html, /margin:0;[^"]*font-size:13px;[^"]*text-align:left;[\s\S]*?>Aside second run/);
	assert.doesNotMatch(result.html, /<br><br>/);
	assert.doesNotMatch(result.html, /\sclass=/);
});

test('uses a tighter left-aligned reading rhythm for English without changing Chinese', async () => {
	const markdown = `---
title: Language styles
description: Description
---

A long English paragraph for checking line height and letter spacing.

## Heading

- A list item that is long enough to wrap naturally on a phone screen.
`;
	const english = await convert(markdown, { lang: 'en' });
	const chinese = await convert(markdown, { lang: 'zh' });

	assert.match(english.html, /<p style="[^"]*margin:20px 0;[^"]*letter-spacing:\.15px;[^"]*line-height:1\.8em;[^"]*text-align:left;/);
	assert.match(english.html, /<h2 style="[^"]*margin:42px 0 22px;[^"]*text-align:left;/);
	assert.match(english.html, /<ul style="[^"]*margin:20px 0;[^"]*line-height:1\.45em;/);
	assert.match(english.html, /<li style="[^"]*margin:6px 0;[^"]*line-height:1\.45em;/);
	assert.match(chinese.html, /<p style="[^"]*margin:25px 0;[^"]*letter-spacing:\.8px;[^"]*line-height:2\.2em;[^"]*text-align:justify;/);
});

test('tightens an image paragraph only when a caption follows it', async () => {
	const result = await convert(`---
title: Captions
description: Description
---

![Alt](./images/one.jpg)

:::imgcap
The caption.
:::

![Alt](./images/two.jpg)

Ordinary paragraph.
`);
	assert.match(result.html, /margin:25px 0 6px;[^>]*><img src="\.\/images\/one\.jpg"/);
	assert.match(result.html, /margin:25px 0 25px;[^>]*><img src="\.\/images\/two\.jpg"/);
});

test('styles a first-level heading like the section headings below it', async () => {
	const result = await convert(`---
title: Heading
description: Description
---

# Chapter

Body.
`);
	assert.match(result.html, /<h1 style="[^"]*color:rgb\(0,128,128\)[^"]*font-size:22px;[^"]*text-align:center;/);
});
