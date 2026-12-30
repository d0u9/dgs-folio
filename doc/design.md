# Visual design handbook

The reference for layout, typography and spacing. "Visual design" in `AGENTS.md` has the rules that
always hold; this has the sizes and the method. The Editor has a design language of its own, in
[its handbook](../tools/gallery-editor/README.md#visual-and-interaction-design-language).

## Character

Quiet, editorial and relaxed: generous leading and measured whitespace, light metadata, clear
hierarchy, no crowded rows. English and Chinese should have the same *optical* weight, not necessarily
the same numeric size. English often needs to come down a little while Chinese needs to come up a
little, and Chinese needs more leading.

## Reference sizes

The Writing index is the reference. These are sizes as rendered at the given viewport, not constants
to apply blindly; the values that produce most of them are in `src/styles/tokens.css`.

| | Desktop, 1440px | Mobile, 390px |
| --- | --- | --- |
| Page title | about 31.7px | English 28.1px, Chinese 27.3px |
| Entry title | English 18.7px, Chinese 19.2px | English 17.9px, Chinese 17.6px |
| Summary | 14px | 14px |
| Metadata | about 11px | about 10.8px |

The other pages follow the same scale:

- **Project, Journal, About, Writing Archive.** The page title is the shared one. Descriptive copy is
  14–14.4px and metadata as above. Secondary titles are 16–17px on desktop, 17–18px on mobile.
- **Tag indexes and tag pages.** A Tags index uses the page-title size; tag names and the headings of
  tagged Writing and Journal use the entry-title size. Summaries stay at 14px and metadata near 11px,
  with the roomier Chinese line height.

Body copy:

| | Desktop | Mobile |
| --- | --- | --- |
| Journal, both languages | 14px, more leading for Chinese | 14px |
| About | about 14.4px | about 14.4px |
| Writing, ordinary paragraphs | English 15px, Chinese 16px | English 16px, Chinese 17px |

## Changing the body text of Writing

The body text lives in `src/components/EssayBody.astro`, which the style guide shows too. Work on it for
consistency across pages changes ordinary Markdown body copy only, unless the request says more. The article header, date, tags, source, table of contents, toolbar,
photo-essay frame, gallery behaviour and end mark are not part of it.

The `:::` blocks are a firm boundary: `.essay-poem`, `.essay-lead`, `.essay-epigraph`, `.essay-aside`,
`.essay-comp-note`, `.essay-image-caption`, `.essay-center` and `.essay-spacer`. Tuning body text does
not change their typography, spacing, width or inherited metrics.

- Target direct children, such as `.essay-body > p`, `ul` or `ol`, so that what is inside a block is
  left out.
- A change to a block takes an explicit request. It goes in `src/styles/writing-blocks.css` and does not
  spill into the separate WeChat renderer.

## Verification

Compare English and Chinese at 1440×900 for desktop work and at 390×844 for mobile work, and check the
platform that was not meant to change.

When the body styles of Writing change, record the computed styles of the blocks before and after.
Font size, line height, margins, padding and width must be the same.
