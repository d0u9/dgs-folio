# Writing publishing template

Create a new Writing Bundle from the root of the site:

```sh
mise run new:writing <slug>
```

For example:

```sh
mise run new:writing notes-on-printing
```

The script uses the current local time. To specify another publication time:

```sh
mise run new:writing notes-on-printing 260818-1805
```

The date may use either `YYMMDD` or `YYYYMMDD`, and the time may use `HHMM` or
`HH:MM`. For example:

```sh
mise run new:writing notes-on-printing 20260818-18:05
```

To create a photoessay, provide the timestamp and the `photoessay` layout:

```sh
mise run new:writing the-space-between-photographs 260712-1200 photoessay
```

New bundles otherwise write `layout: classic` explicitly.

The generated structure is:

```text
content/writing/260818-notes-on-printing/
├── index.md
├── en.md
├── zh.md
└── images/
```

The Bundle directory is also the URL slug. Edit the ISO `date` value in
`index.md` to change the Writing's position. A date without a time is treated as
midnight (`T00:00:00`).

Keep only shared metadata in the YAML frontmatter of `index.md`. Write the
English body as normal Markdown in `en.md` and the Chinese body in `zh.md`. Put
an optional cover in `images/` and replace `cover: default` with its path.

The frontmatter in `index.md` is grouped into timing, publication state, identity,
presentation, and attribution, and the Editor's `全局设置` (shared settings) form lists the same
fields in the same order.

New templates keep configuration visible: `urlSlug: auto` derives the public
segment from the bundle directory, `cover: default` leaves the cover unspecified,
`showCover: true` opens the essay with that cover (set it to `false` to keep the
cover only for listings and social previews), `link: none` leaves the shared source empty, `author: none` leaves the shared byline empty, creation tools fill `createdAt`, tags
use `[]`, `layout` uses `classic`, and `archived` uses `false`. All
of these fields except `author` are required: the build fails when one is missing.

## Per-language date and source

`en.md` and `zh.md` each state their own writing date, source link and creation time.
All three fields are required, and `none` means the language has no value of its own:

```yaml
date: none
link: none
createdAt: none
```

Replace `date: none` with an ISO 8601 timestamp carrying a UTC offset, such as
`2026-08-27T18:30:00+10:00`, when that language version was written at a
different time. With `none`, the Writing page uses the effective `createdAt`
(language-specific first, then shared). If neither date nor createdAt is available,
the build fails. Listing order always uses the shared `date` from `index.md`.

The `link` in `index.md` is the shared source. A language file with `link: none`
inherits that shared link; replace it with a complete HTTP(S) URL only when that
language version has its own source, such as a different original article behind
a translation. The effective link appears in that language's Writing header.
When both links are `none`, no source appears. Invalid dates and links fail the build.

`createdAt` follows the same inheritance rule: the language value wins, while
`createdAt: none` inherits the shared value from `index.md`. Creation tools fill
the shared value automatically. Use an ISO 8601 timestamp with a UTC offset.
It becomes the displayed article date only when the language `date` is `none`,
and it never changes listing order.

## Per-language cover and author

`cover` and `author` follow the same inheritance rule as `date`, `createdAt`, and `link`: the
language file wins, and `none` falls back to the shared value in `index.md`.

```yaml
# in zh.md, when the Chinese page should open with a different photograph
cover: ./images/cover-zh.jpg
author: 中文版作者
```

The cover path is relative to the language file and must point at a real file inside the bundle;
a typo fails the build rather than shipping a page with no cover. With `cover: none` the page uses
the shared `cover` from `index.md`, and failing that a file named `cover` in `images/`.

`author` is not displayed anywhere on the site. It exists for WeChat drafts, where the article
carries a byline. The full order there is the `--author` option, then the language file, then
`index.md`, then `WECHAT_AUTHOR` in `.env`, then `site.name` from the site config.

## Text provenance

`en.md` and `zh.md` each carry a `provenance` field recording where that
language's text came from:

| Value | Meaning |
| --- | --- |
| `original` | Written directly in this language |
| `ai-translated` | Translated from the other language by AI |
| `self-translated` | Translated or rewritten in this language by hand |
| `reposted` | Someone else's text, republished |
| `adapted` | Reworked from someone else's text |

The value is per language, so the usual pair is `original` in `zh.md` and
`ai-translated` in `en.md`. Nothing in the build reads this field and it never
appears on the page; it is a note to yourself. The templates ship with
`provenance: original` and a comment listing the values.

## Linking to another essay

Link with the relative path to the target file, the way Obsidian writes it:

```markdown
[另一篇文章](../260422-notes-on-a-river/zh.md)
```

The build rewrites it to that bundle's real route. `zh.md` links to the Chinese
page, `en.md` to the English one, and `index.md` stays in whichever language the
link was written in. A `#heading` anchor is kept. Absolute paths, external
links, and anchor-only links are left alone.

The path is resolved against the file on disk, so a link that has gone stale
fails the build rather than shipping a dead link. Three cases stop it: the
target file is missing, usually because the bundle was renamed or moved; the
target is still `draft: true`, which builds no page; or the path leaves
`content/writing/`, which is where the per-entry pages live.

A moved bundle keeps its URL as long as it sets `urlSlug`, so fixing a broken
link is only a matter of updating the path in the source file. In Obsidian, set
Files & Links to *New link format: Relative path to file* and turn
*Use [[Wikilinks]]* off; wikilinks are not Markdown and the build cannot see
them.

## Images

Use simple lowercase filenames without spaces. For a cover shared by the
English and Chinese pages:

```text
images/cover.jpg
```

```yaml
cover: ./images/cover.jpg
```

To insert a photograph in either language body, use a path relative to `en.md`
or `zh.md`:

```md
![A useful description of the photograph](./images/01.jpg)
```

The alt text should describe meaningful images. Use empty alt text for a purely
decorative image:

```md
![](./images/decoration.jpg)
```

Both `en.md` and `zh.md` support normal Markdown paragraphs, headings, quotes,
lists, links, and inline images. The cover is shared across both languages.

For a visible caption under a classic Writing image, place an `imgcap` block after
the image. It supports one or more lines:

```md
![A useful description of the photograph](./images/01.jpg)

:::imgcap
Photograph title
Camera or location details
:::
```

Keep the `imgcap` block directly after the image paragraph: the two are paired
inside one `figure`, so the caption takes the rendered width of that image and its
left edge always matches, including a tall photograph that the maximum height
makes narrower than the text column.

The image alt text remains the accessibility description; `imgcap` is the
reader-facing caption.

A caption can also enumerate several frames. An ordered or unordered list inside
`imgcap` keeps the caption's type size, colour, and line height, and only adds an
indent for the markers:

```md
:::imgcap
Photograph title
1. The first frame
2. The second frame
:::
```

For a right-aligned date, location, or process note at the end of a Writing, use
a `compnote` block:

```md
:::compnote
-- July 7, 2025, Sydney
:::
```

For poetry or text that must preserve every authored line break and blank line,
use a `poem` block:

```md
:::poem
The first line.
The second line.

A new stanza begins after this blank line.
:::
```

For a prominent opening summary, use a `lead` block:

```md
:::lead
The first line introduces the essay's central idea.
The second line follows without a blank Markdown line.
:::
```

`lead` preserves both ordinary line breaks and intentional blank lines exactly as authored.
`epigraph` and `aside` keep the same rhythm, so a blank line inside any of the three starts a
new run of display copy on the site and a separate paragraph in a WeChat draft.

For an opening quotation or epigraph, use an `epigraph` block. Put the
attribution on a separate line:

```md
:::epigraph
An opening quotation.
-- Attribution
:::
```

For background information, a translation note, or a quiet digression, use an
`aside` block:

```md
:::aside
Supplementary context that should not interrupt the main narrative.

A blank line starts a second run inside the same aside.
:::
```

Use `center` for centered display text. Its optional shared `height` parameter
sets the block's minimum height and centers the text vertically within it:

```md
:::center{height=120px}
Centered display text
:::
```

Use `spacer` for vertical whitespace. It uses the same `height` parameter and
defaults to `3rem` when the parameter is omitted:

```md
:::spacer{height=5rem}
:::
```

`height` accepts non-negative CSS lengths such as `120px`, `5rem`, or `10vh`.
A bare number is treated as pixels; expressions, percentages, and negative
values are ignored.

Continue to use Markdown `>` for ordinary quotations and `---` for section
breaks.

Poem blocks are rendered left-aligned with a small left indent.

## Layouts

Every new Writing records its presentation explicitly in `index.md`:

```yaml
layout: classic
```

The supported values are `classic`, the default article flow that displays only
the shared `cover` and images referenced in the body, and `photoessay`, the
photograph-sequence layout described below. The field is required, and any
other value fails content validation.

## Photoessays

The `photoessay` layout presents a photograph sequence beside a separately
scrollable text column on desktop, and changes to a normal vertical reading
flow on smaller screens. The gallery loads all supported files from `images/`.
A cover is optional: when a file named `cover` is present, regardless of
extension case such as `.jpg` or `.JPG`, it is shown first; otherwise all files
are sorted by filename. Use numbered filenames such as `01.jpg`, `02.jpg`, and
`03.jpg` to set the sequence. The shared `cover` frontmatter field is optional,
but should point to `./images/cover.jpg` when the first gallery image is also
the essay's listing cover.

Do not put RAW, TIFF, PSD, or full-resolution archival files in the Bundle. Use
sRGB web-ready JPEG, WebP, AVIF, or PNG files, keep filenames case-sensitive,
and make sure every referenced filename exactly matches the file on disk.

New Writing bundles start with `draft: true`. Change it to `draft: false` only when the
English and Chinese content are ready to publish.

Show command help at any time:

```sh
mise run new:writing --help
```

The command requires Node and the installed dependencies.
