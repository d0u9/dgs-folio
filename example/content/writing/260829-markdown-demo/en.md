---
title: Markdown Element Demo
description: A reference page for every ordinary Markdown element and reusable block as the site renders them.

# Text provenance: original, ai-translated, self-translated, reposted, or adapted
provenance: original
date: none
createdAt: none
link: none
---

:::lead
This is the `lead` block, used at the opening of an essay.
It should differ from body text in tone rather than in decoration.
:::

## 1. Inline elements

This is an ordinary paragraph, used to check the typeface, size, leading, and spacing of English body text. It contains **bold emphasis**, *italic text*, `inline code`, and [a link that leaves the site](https://example.com).

Links between Writing bundles are written as relative paths and rewritten to real routes at build time: [WeChat article style demo](../260825-wechat-style-demo/en.md). If the target bundle is renamed or removed, the build fails rather than publishing a dead link.

This is a long paragraph for stress-testing. In practice a paragraph rarely carries a single simple sentence; it starts from the scene at hand, gathers the people, the hour, the place, and the judgement made while photographing, and only then connects those details to a more distant memory. On a phone such a paragraph wraps into many lines, which is what makes it useful here: it shows whether the body size stays legible, whether the leading carries the eye from one line to the next, and whether the text colour grows heavy over a long read.

### 1.1 Third-level heading

A third-level heading marks a smaller division. This paragraph checks that body text stays consistent after several headings.

## 2. Quotations and lists

> This is an ordinary Markdown blockquote. It should read differently from the `epigraph` block while keeping a clear hierarchy.
>
> A second paragraph inside the quote checks the spacing within the block.

- First unordered item
- Second unordered item
- A deliberately long third item, to see whether a wrapped line stays aligned with the start of the text rather than falling back under the bullet
  - A nested second level
- Fourth unordered item

1. First ordered item
2. Second ordered item
3. Third ordered item

:::epigraph
This is the `epigraph` block.
— Attribution line
:::

## 3. Images and captions

![Test photograph for the Markdown demo](./images/cover.jpg)

:::imgcap
This is the `imgcap` caption block.
A second line can carry a title, a place, a date, or the equipment used.
1. A list inside the caption keeps the caption size and leading, and only adds an indent.
2. Use it when one photograph needs several separate notes.
:::

:::aside
This is the `aside` block. It adds background, explains a term, or carries anything that should not interrupt the rhythm of the body text.

After a blank line, this second paragraph belongs to the same aside, which checks that a blank line becomes a real paragraph break inside the block.
:::

## 4. Poetry and whitespace

:::poem
This is the first line of the `poem` block,
and this is the second line directly beneath it.

The second stanza begins here,
and the empty line must remain a real division.

The final stanza has one line.
:::

This closing paragraph checks that body styling resumes correctly after the poem block.

:::center{height=18rem}
This `center` block uses `height=18rem`.
:::

This paragraph appears before the spacer.

:::spacer{height=4rem}
:::

This paragraph appears after `spacer{height=4rem}` to make the whitespace measurable.

::demo[An interactive example. Drag the sliders; the button opens a panel, and the frame grows with it.]{#wave src="wave" height="420px"}

This paragraph checks that body styling resumes correctly after the example. This link leads [back to the example](#wave).

---

:::compnote
— `compnote`, 29 August 2026, Sydney
:::
