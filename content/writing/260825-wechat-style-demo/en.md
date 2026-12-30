---
title: WeChat Article Style Demo
description: A complete reference for every reusable Writing block and common Markdown element after WeChat conversion.

# Text provenance: original, ai-translated, self-translated, reposted, or adapted
provenance: ai-translated
date: none
createdAt: none
link: none
---

:::lead
This is the `lead` block.
It introduces an article in a quieter voice and can preserve a deliberate multi-line rhythm.
:::

# Level-one heading

This is an ordinary paragraph for checking type size, line height, and spacing. It also contains **bold emphasis**, *italic text*, and [a standard link](https://example.com).

This is a deliberately long paragraph for testing the body style under realistic reading conditions. An essay paragraph often begins with a visible scene, adds a person, a time, and a place, then follows the photographer's changing attention until the original observation becomes part of a larger memory. On a phone, that movement naturally wraps across many lines, which makes it useful for judging whether the 14px body type remains legible, whether the line height gives the eye enough room to travel, and whether the colour feels too dense during sustained reading. It also includes **emphasis that should remain visible without interrupting the paragraph** and [a link placed inside a long sentence](https://example.com) so their behaviour can be checked across line breaks.

The second long paragraph concentrates on uninterrupted prose. A photography essay may need to describe an entire walk in one movement: leaving before sunrise, waiting for the light in an unfamiliar neighbourhood, abandoning the planned route because someone briefly enters the frame, and only later—while editing at home—realising that the lasting image came from a relationship that had never been named in advance. As the text extends down the screen, the type should feel substantial without becoming a solid grey wall; the space after the paragraph should offer a breath without separating ideas that still belong together.

## Level-two heading

A level-two heading separates the principal sections of an article. The space around it should feel clear without becoming theatrical.

### Level-three heading

A level-three heading introduces a smaller division. This paragraph checks that body styling remains consistent after nested headings.

# Level-one heading

A longer paragraph after a heading confirms that the body style resumes without inheriting the heading's scale or alignment. This text deliberately uses commas, semicolons, and full stops so that line endings shift naturally with the viewport, while punctuation, links, and emphasis continue to sit comfortably within the same rhythm. If a reader changes the system text size or opens the article on a narrower device, the paragraph should still wrap normally and retain its left alignment and boundaries without relying on a fixed width or a browser-only styling rule. For essays built from long passages with photographs placed between them, this is a more revealing test than a sequence of short sample sentences.

> This is an ordinary Markdown blockquote. It should remain distinct from the `epigraph` block while preserving a clear hierarchy.

- First unordered item
- Second unordered item
- This deliberately long third item checks whether the second and third wrapped lines remain aligned with the text after the bullet instead of slipping underneath the marker, while also making it possible to judge whether the tighter list line height still feels comfortable across several consecutive lines on a narrow phone screen.

1. First ordered item
2. Second ordered item
3. Third ordered item

:::epigraph
This is the `epigraph` block.
— Attribution
:::

## Image and caption

![Cover image used by the WeChat style demo](./images/cover.jpg)

:::imgcap
This is the `imgcap` block.
A second line can hold a title, place, date, or camera note.
1. A list inside the caption keeps the caption type and only gains an indent.
2. Use it when one caption has to name several frames.
:::

:::aside
This is the `aside` block. It adds background, explains a term, or holds information that should not interrupt the main text.

This second run follows a blank line, so the block can be checked for real paragraph separation.
:::

## Poem and preserved line breaks

:::poem
This is the first line of the `poem` block,
and this is the line immediately after it.

The second stanza begins here,
and the empty line must remain a real division.

The final stanza has one line.
:::

This final ordinary paragraph checks that body styling resumes correctly after the poem block.

:::center{height=8rem}
This `center` block uses `height=8rem`.
:::

This paragraph appears before the spacer.

:::spacer{height=4rem}
:::

This paragraph appears after `spacer{height=4rem}` to make the whitespace measurable.

---

:::compnote
— `compnote`, 25 August 2026, Sydney
:::
