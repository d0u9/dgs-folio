# Publishing handbook for Collection, Journal and Writing

This document explains how to organise and publish Collection, Journal and Writing with a shell, Vim
and Git. Only `mise run new:journal` and `mise run new:writing` need Node and the installed
dependencies; without them, copy the files of `templates/journal/` or `templates/writing/` by hand.

There is also a single graphical content editor. Run `mise run dev` and open <http://localhost:4321/editor/> to manage the photograph metadata of Collection and Project, create and
edit bilingual Writing and Journal, and upload or insert images by dragging. The full instructions
are in the [local content editor handbook](../tools/gallery-editor/README.md). The shell and Vim
workflow below still applies without the Editor, and to bulk work.

## Shared conventions

The site's time zone is set once, in `site.timezone` of `content/site.config.jsonc`, and is
currently `Australia/Sydney`. The scripts that create Journal and Writing write the UTC offset that
was correct on the content's date, such as `+10:00` in standard time or `+11:00` in daylight saving
time:

```yaml
date: 2026-08-19T01:21:00+10:00
```

Without a valid `site.timezone`, the scripts and the Editor refuse to create new content.

Use this ISO 8601 form, not something like `1:21am+10`. The site shows times in the visitor's own
time zone: Journal and Writing show hours and minutes, Collection and Project show only the date.

- Run every command from the root of the site.
- Sorting by date reads only `date` in the Markdown, never the directory name.
- The full time format is `YYYY-MM-DDTHH:MM:SS`.
- A date alone, such as `2026-08-18`, sorts as `2026-08-18T00:00:00`.
- Image filenames are case-sensitive. Use lowercase English, numbers and hyphens, without spaces.
- Do not put RAW, TIFF, PSD or full-resolution archive files into the website repository.
- sRGB JPEG, WebP, AVIF or PNG is recommended for website images.

### Text provenance

`en.md` and `zh.md` of both Journal and Writing carry a `provenance` field in their frontmatter,
which records where the text came from. The values are always in English:

| Value | Meaning |
| --- | --- |
| `original` | Written by the author directly in this language |
| `ai-translated` | Translated from the other language by AI |
| `self-translated` | Translated or rewritten in the other language by the author, by hand |
| `reposted` | Someone else's text, republished |
| `adapted` | Reworked from someone else's text |

`provenance` is recorded per language. The most common pair is `original` in `zh.md` and
`ai-translated` in `en.md`. The field takes no part in the build and is not shown on the page; it is
only a note to yourself. The template frontmatter already has a comment listing the values, so
change it to match when creating a bundle.

## Collection

## About page

The About page content is maintained in these files:

```text
content/about/about.en.json
content/about/about.zh.json
```

In each file, `profile.paragraphs` controls the introductory paragraphs. `details` is an optional
key-value array whose entries can be added, removed or reordered freely, for example:

```json
"details": [
  { "key": "Based in", "value": "Fictional City" },
  { "key": "Contact", "value": "hello@example.com" }
]
```

With `details` set to `[]`, that information area at the bottom of the About page is not shown.

Each Collection is a bundle of its own, and its directory name is also the URL slug:

```text
content/collection/ordinary-light/
├── index.md
├── gallery.jsonc
└── images/
    ├── cover.jpg
    ├── 01.jpg
    └── 02.jpg
```

The matching page URL is `/collection/ordinary-light/`. A Collection's images must be in its own
`images/` folder. Do not reference assets of a Project, a Journal entry or another Collection.

`index.md` holds only the title and introduction. Images need not be written into the Markdown one
by one; the system reads the `images/` folder of the bundle.

To control the display order or choose the cover separately, use the optional `gallery.jsonc`:

```json
{
  "cover": "cover.jpg",
  "images": [
    { "src": "01.jpg", "en": { "description": "Description" }, "zh": { "description": "照片介绍" } },
    { "src": "02.jpg" }
  ]
}
```

The order of the `images` array is the display order of the Collection's own Index and Gallery. Each
photograph is an object with its `src`; the caption, `capturedAt` and `hidden` are optional.
`cover` is the cover used by the Collection index and the home page, and does not have to be in
`images`.

### Address of a single photograph

Index and Gallery are two separate routes, not two states of one page:

```text
/collection/<slug>/          Thumbnail index, loads small images
/collection/<slug>/<photo>/  Single photograph, loads the full size
```

The routes are split so that the index page downloads only thumbnails. The full-size image of a
photograph is loaded only when it is opened.

The address of a single photograph is generated from its filename and has nothing to do with its
position in `images`: `01.jpg` is at `/collection/ordinary-light/01/`. Changing the order, or
inserting or deleting other photographs, does not change it, so a shared link to a single photograph
stays valid. When two filenames collide after conversion, such as `01.jpg` and `01!.jpg`, the build
fails with a clear error; rename one of the files.

### Hiding a photograph for now

Add `hidden` to an entry and it no longer appears on the website, while its description, capture
time and place in the sequence stay in the file:

```json
{
  "src": "02.jpg",
  "hidden": true,
  "zh": { "description": "照片介绍" }
}
```

To stop showing a photograph use `hidden`, and do not delete the entry from `images`. Deleting it
loses the metadata and the position too, and bringing it back means filling them in and ordering
again. Hidden photographs do not enter `dist/` during the build.

`cover` is resolved against all entries, so a hidden photograph can still be the cover. It then
appears on the Collection index and the home page, but not in the Gallery sequence. A Project's
`gallery.jsonc` works in exactly the same way.

If there is no `gallery.jsonc`, the file is empty, the JSONC is `{}`, or `images` is an empty array,
the system includes every supported image in `images/`, in alphabetical order of filename, and the
first one is also the cover. If a file listed in the JSONC does not exist, the build fails with a
clear error.

Collections are organised by theme and have no year field. The Featured Collection on the home page
is named by bundle slug in the site-wide configuration, `content/site.config.jsonc`:

```json
"sections": {
  "collection": { "featured": "ordinary-light" }
}
```

The value must match the Collection's public slug exactly. By default that is the bundle's directory
name under `content/collection/`; if the Collection sets `urlSlug`, use the `urlSlug`.

### A fixed public address

A Collection's public address is its directory name by default, so renaming the directory breaks old
links. With the optional `urlSlug` in `index.md`, the address comes from it and no longer depends on
the directory name:

```yaml
---
title: Encounters
zhTitle: 相遇
description: ...
zhDescription: ...
urlSlug: encounters
---
```

After that the directory can be renamed freely and `/collection/encounters/` stays the same.
`gallery.json` and `images/` are still located by directory and are not affected. `urlSlug` allows
only lowercase letters, numbers and single hyphens. When two Collections resolve to the same
address, the build fails explicitly.

As with Writing, do not use `slug` as the field name. Astro treats it as the id of the content
entry, which breaks locating `gallery.json` and `images/`. If `slug` is used, the build fails and
suggests `urlSlug` instead.

## Project Gallery

Each project's Gallery takes its photographs, order and captions from the configuration in its own
directory:

```text
content/projects/<project>/gallery.jsonc
```

The image files go in `gallery/` in the same directory and are listed in display order in the JSONC
array:

```json
{
  "images": [
    {
      "filename": "20260323-1.jpg",
      "capturedAt": "2026-03-23T00:00:00+11:00",
      "details": {
        "en": { "description": "Description", "location": "Location" },
        "zh": { "description": "照片介绍", "location": "地点" }
      }
    }
  ]
}
```

The Gallery, the home page and the project entrance share this one configuration and the same image
resolution. The home page and the project entrance choose a random candidate each time they are
opened. A file listed in the JSONC but missing from `gallery/` makes the build fail explicitly.

### Finished volumes

The three finished books are three bundles that do not depend on each other:

```text
mock-project/
├── i/
│   ├── index.astro
│   ├── book.en.json
│   ├── book.zh.json
│   └── gallery/
├── ii/
│   ├── index.astro
│   ├── book.en.json
│   ├── book.zh.json
│   └── gallery/
└── iii/
    ├── index.astro
    ├── book.en.json
    ├── book.zh.json
    └── gallery/
```

`book.en.json` and `book.zh.json` of each volume define its own description, cover, page order and
image filenames. An image referenced by a page must exist in the same volume's `gallery/`, and
cannot rely on the project Gallery or another volume. The address segments, volume numbers and
number of volumes come from `volumes` in `project.jsonc`. The three volumes currently use copied
placeholder images; when editing one for real, change only that volume's bundle.

## Journal

### Creating a bundle

With the current local date and time:

```sh
mise run new:journal
```

For a backdated Journal entry at a given time:

```sh
mise run new:journal 260818-1735
```

For help:

```sh
mise run new:journal --help
```

The generated structure looks like this:

```text
content/journal/2026/260818-1735/
├── index.md
├── en.md
├── zh.md
└── images/
    └── .gitkeep
```

`260818-1735` means 17:35 on 18 August 2026. The directory name is for management and keeps bundles
unique; the order on the page comes from `date` in `index.md`.

### Editing the content

```sh
vim content/journal/2026/260818-1735/index.md
vim content/journal/2026/260818-1735/en.md
vim content/journal/2026/260818-1735/zh.md
```

`index.md` holds only shared metadata. Its minimum is:

```yaml
---
date: 2026-08-18T17:35:00+10:00
---
```

The English title and body go in `en.md`, the Chinese title and body in `zh.md`. The title is
optional YAML frontmatter in each language file, and the body follows the YAML:

```md
---
title: English title
provenance: ai-translated
---

The Journal entry begins here.

Additional paragraphs use normal Markdown.
```

The Chinese file has the same structure:

```md
---
title: 中文标题
provenance: original
---

日记正文从这里开始。
```

When no title is needed, delete or comment out `title` in that language file; `index.md` no longer
holds `title` or `zhTitle`. Keeping `provenance` in every language file is recommended; see "Text
provenance" for the values.

The Journal stream outputs the complete text directly. No client script measures heights or expands
content.

With no tags, the template uses an explicit empty list:

```yaml
tags: []
```

To add tags, change it to:

```yaml
tags:
  - mock-project
  - printing
  - sequencing
```

One Journal entry can have several tags. Use lowercase English with hyphens, and keep the spelling
consistent.

With no external link, the template says so explicitly:

```yaml
link: none
```

To add an external link, replace it with:

```yaml
link: https://example.com
```

`none` states that there is no external link. `auto` for `images` means the automatic discovery rule
applies. Both fields are required, and the build fails when one is missing.

### Adding images

Put the images in the bundle's `images/`:

```text
images/
├── 01.jpg
├── 02.jpg
└── 03.jpg
```

`images: auto` in the template includes every supported image in the `images/` directory, in
alphabetical order of filename.

Zero-padded filenames are recommended:

```text
01.jpg
02.jpg
03.jpg
```

To choose some of the images or control the order by hand:

```yaml
images:
  - ./images/03.jpg
  - ./images/01.jpg
```

To show no images even though the directory contains some:

```yaml
images: []
```

Automatic discovery supports AVIF, GIF, JPEG, PNG and WebP.

## Writing

### Creating a bundle

Writing needs a short English identifier for its directory and URL:

```sh
mise run new:writing notes-on-printing
```

With a given publication time:

```sh
mise run new:writing notes-on-printing 260818-1805
```

New Writing uses the ordinary article layout by default, written explicitly in `index.md`:

```yaml
layout: classic
```

To create a photoessay, add the layout argument after the publication time:

```sh
mise run new:writing the-space-between-photographs 260712-1200 photoessay
```

For help:

```sh
mise run new:writing --help
```

The generated structure:

```text
content/writing/260818-notes-on-printing/
├── index.md
├── en.md
├── zh.md
└── images/
    └── .gitkeep
```

`260818` in the directory name is for managing files. The public URL drops the date prefix
automatically:

```text
/writing/notes-on-printing/
/zh/writing/notes-on-printing/
```

The real order of Writing still reads only the full `date` in `index.md`.

### A fixed public address

The creation script and `新建` (New) in the editor write `urlSlug: auto` explicitly, so the public
address is the directory name without its date prefix. To keep the address unaffected by later
directory renames, replace `auto` with a fixed value:

```yaml
urlSlug: notes-on-printing
```

The public address then comes from it and does not depend on the directory name, so the directory
can be renamed or its date prefix changed freely while `/writing/notes-on-printing/` stays the same.
Conversely, **changing `urlSlug` itself changes the public address**, and links already shared stop
working.

With `urlSlug: auto`, the address is the directory name without its date prefix, and renaming the
directory changes the address. A custom value allows only lowercase letters, numbers and single
hyphens. A missing or empty field makes the build fail. When two pieces of Writing resolve to the
same address, the build also fails explicitly.

Do not use `slug` as the field name. Astro's glob loader treats `slug` as the id of the content
entry, which breaks locating `en.md`, `zh.md` and `images/`. If `slug` is used, the build fails and
suggests `urlSlug` instead.

### Editing the content

```sh
vim content/writing/260818-notes-on-printing/index.md
```

`index.md` holds only language-independent metadata:

```yaml
---
date: 2026-08-18T18:05:00+10:00
urlSlug: auto
tags: []
cover: default
showCover: true
link: none
createdAt: 2026-08-18T18:05:00+10:00
layout: classic
archived: false
draft: true
---
```

The English title, description, own writing time, source link, provenance and body all go in
`en.md`:

```sh
vim content/writing/260818-notes-on-printing/en.md
```

```md
---
title: Notes on Printing
description: A short English description of the essay.
date: none
link: none
createdAt: none
provenance: ai-translated
---

Write the first English paragraph here.

Write the next paragraph after one blank line.
```

The Chinese title, description, own writing time, source link, provenance and body all go in
`zh.md`:

```sh
vim content/writing/260818-notes-on-printing/zh.md
```

```md
---
title: 关于打印的笔记
description: 一段简短的中文文章介绍。
date: none
link: none
createdAt: none
provenance: original
---

在这里写第一段中文正文。

段落之间保留一个空行。
```

`date`, `link` and `createdAt` are set independently for each language. All three are required in
both language files, and the build fails when one is missing:

- `date: none` means this language has no writing time of its own, and the article page uses the
  effective `createdAt` instead: the language's value first, otherwise the inherited global one. If
  the Chinese and English were written at different times, use an ISO 8601 time with a UTC offset,
  such as `date: 2026-08-27T18:30:00+10:00`. Lists are always sorted by the shared `date` in
  `index.md`.
- `link` in `index.md` is the global source link. A language file with `link: none` inherits it. If
  a language has its own source, change that language's `link` to a complete HTTP(S) URL, which
  takes precedence over the global link. When both are `none`, no source is shown. The page shows
  `来源 ↗` or `Source ↗` in the title area of the current language.
- `createdAt` follows the same inheritance: the language's value first, and the global value in
  `index.md` when the language says `none`. The creation script and the editor write the global
  creation time automatically. Use an ISO 8601 time with a UTC offset. When the language's `date` is
  `none`, it becomes the date shown on the article page. If there is neither an effective `date` nor
  a `createdAt`, the build fails. `createdAt` does not affect the order of the article list.

An invalid date, creation time or link fails the build with a clear error.

`en.md` and `zh.md` both support normal Markdown headings, paragraphs, quotations, lists, links and
images. The shared publication date, tags, cover, global source, global creation time and draft
state are maintained in `index.md`. The writing time, source and creation time belonging to one
language, and everything else that varies by language, go in that language's file.

In a new bundle, the default title, description and body of both language files say that this
language version is not available yet, rather than giving sample sentences. Publishing with only one
language written is therefore safe: the page in the other language says truthfully that it has not
been translated, and no placeholder text appears. The same goes for Journal.

`tags` is a language-independent internal field that can associate an Essay with a Project or
Collection. Unlike Journal, **Writing publishes only tags with the `pub/` prefix**:

```yaml
tags:
  - pub/mock-project
  - status/revising
```

To the outside this article has a single tag, `mock-project`. The prefix is stripped on
reading, so the pages, the `/tags/` routes and the selectors in `project.jsonc` all see the name
without it. `status/revising` appears nowhere on the website.

The reason is that Writing is usually written in Obsidian, and a vault's `tags:` contain many
entries that should not be public. Sharing the one `tags:` field keeps Obsidian's tag pane,
completion and `tag:` search working as usual, and `pub/` even groups itself into one branch there,
so a glance shows what an article exposes. More importantly, the default is reversed: **a tag
without an explicit opt-in is never published**, so forgetting to delete a private tag when copying
a manuscript leaks nothing.

The Editor's tag panel handles only published tags. It shows and accepts names without the prefix
and adds `pub/` when writing the file. Private tags in the file are not shown in the panel and are
not overwritten.

Tags in Journal and `project.jsonc` are written in this repository rather than in a vault, so they
carry no prefix and are not filtered.

A project entrance reads `writing.tags` and `journal.tags` from its own `project.jsonc` and selects
the related Writing and Journal, with `journal.recentEntries` in `project.jsonc` deciding how many. Writing is on the
left; the project's random cover and Journal are on the right. The separate Gallery page offers two
views, Gallery and Index. They are separate routes that follow the same rules as Collection: the
index page loads only thumbnails, `/projects/<project>/gallery/<photo>/` loads the full size, and
the address is generated from the filename, so ordering does not affect it.

### Adding a cover

Put the cover at:

```text
images/cover.jpg
```

The template writes `cover: default`, meaning nothing is specified. To choose a cover, replace it
with:

```yaml
cover: ./images/cover.jpg
```

The cover is shown on both the English and the Chinese page. A Classic Essay also recognises an
image named `cover` in `images/` and shows it at the start of the article. With `cover: default`,
`cover.jpg`, `cover.JPG`, `cover.png` or `cover.PNG` can therefore all be the opening image.
Replacing `default` with an image path chooses the cover used by the article list and the home page
explicitly.

To show the cover in the article list, on the home page and in social previews but not at the start
of the article, set `showCover` to `false`:

```yaml
showCover: false
```

The field defaults to `true` and affects only the opening image of a Classic Essay. The image
sequence of a Photoessay is not affected.

### Inserting images in the body

Put the image in the bundle:

```text
images/01.jpg
```

Reference it in the English body, `en.md`, or the Chinese body, `zh.md`:

```md
Paragraph before the photograph.

![A useful description of the photograph](./images/01.jpg)

Paragraph after the photograph.
```

An image with real content should have a meaningful alt description. A purely decorative image can
have an empty alt:

```md
![](./images/decoration.jpg)
```

Unlike Journal, an Essay does not show all its images automatically. Only images referenced
explicitly by `cover` or in the Markdown are shown.

The Chinese and English Markdown files are in the same bundle, so they can reference the same images
or use a different order. The cover is still controlled by the `cover` field in `index.md` and shown
on the pages of both languages.

### Image captions

In a Classic Essay, an `imgcap` block after an image adds a small caption. The caption is light
grey, left-aligned with the left edge of the image, and can be one line or several:

```md
![A useful description of the photograph](./images/01.jpg)

:::imgcap
Photograph title
Camera or location details
:::
```

`imgcap` must follow its image directly and be a paragraph of its own. The image and caption are
then combined into one `figure`: the caption is as wide as the image is actually displayed, and its
left edge always lines up with the image. When a portrait photograph is narrowed by the maximum
height, the caption narrows with it. If `imgcap` does not follow a standalone image, it is still
rendered as an ordinary caption. The alt in the image Markdown remains the accessibility
description, while `imgcap` is the caption that readers see.

When a caption needs separate items, write an ordered or unordered list directly inside `imgcap`.
The list has exactly the same size, colour and line height as the other lines of the caption, with
one more level of indent:

```md
:::imgcap
Title of the work
1. First photograph
2. Second photograph
:::
```

### Composition notes

A `compnote` block adds a right-aligned date, place or composition note at the end of an article. It
comes with a quiet rule at the bottom:

```md
:::compnote
-- July 7, 2026, Fictional City
:::
```

### Poems

A Classic Essay uses the `poem` block for poems or poetic text whose original line breaks must be
kept. It is left-aligned with a moderate indent on the left. Every line break and blank line in the
block is shown as written in the Markdown file:

```md
:::poem
The first line.
The second line.

A new stanza begins after this blank line.
:::
```

### Leads, epigraphs and asides

A `lead` block places an opening paragraph or summary, more prominent than the body, at the start of
an article:

```md
:::lead
This is the first line of a lead that sums up the article.
This is the line right after it, with no blank Markdown line needed.
:::
```

`lead` keeps ordinary single line breaks and deliberate blank lines as they are in the source: one
return starts a new line, and two leave a blank line. `epigraph` and `aside` follow the same rhythm.
A blank line inside the block stays a real blank line on the website, and becomes a separate
paragraph in a WeChat draft.

An `epigraph` block adds a right-aligned epigraph. The quotation and its source can be on separate
lines:

```md
:::epigraph
The camera is an instrument that teaches people how to see without a camera.
-- Dorothea Lange
:::
```

An `aside` block inserts background, a translator's note or a supplement without interrupting the
main narrative:

```md
:::aside
Background, a translator's note, or how the photograph was made.

After the blank line comes the second paragraph of the same aside.
:::
```

### Centring and blank space

`center` centres the text in the block. The optional `height` sets the block's minimum height, and
the text is centred horizontally and vertically within that area:

```md
:::center{height=120px}
A centred line of text
:::
```

`spacer` inserts vertical blank space, and the same `height` parameter sets how much. The default is
`3rem` when omitted:

```md
:::spacer{height=5rem}
:::
```

`height` can be a CSS length such as `120px`, `5rem` or `10vh`; a bare number is treated as pixels.
To keep content from generating invalid styles, expressions, percentages and negative numbers are
not supported.

Ordinary quotations still use Markdown's `>`, and section breaks use `---`.

### Interactive examples

A Classic Essay or a photoessay can hold an example that readers try out: a complete little website of
HTML, CSS and JavaScript. Each has a directory of its own in the bundle, with an `index.html`:

```text
content/writing/260818-notes-on-printing/
├── index.md
├── en.md
├── zh.md
└── demos/
    └── wave/
        ├── index.html
        ├── style.css
        └── script.js
```

Put it into the text with two colons, alone on its line. The three colons set text; these two insert
something:

```md
::demo[Drag the sliders and watch the wave.]{src="wave" height="420px"}
```

- The text in brackets is the caption. A screen reader names the example by it, and a WeChat draft shows
  it in place of the example, because WeChat runs no scripts.
- `src` is the name of the directory, in lowercase letters, numbers and single hyphens.
- `height` is the height of the frame in pixels. Check it on a phone too.

- `#name`, before `src`, is optional. It lets a link in the same text lead to the example:
  `::demo[…]{#try-focus src="wave" height="420px"}` and `[Back to the example](#try-focus)`. It is written like
  `src`, and must differ from the names of other examples and headings of the text. An essay with such a link cannot
  become a WeChat draft, because WeChat has no links within an article.

The caption, `src` and `height` are required. A missing directory or a spelling that would not show the example makes the build fail with the file
and line. The
development server finds a file added to `demos/` once the essay is saved again.

An example that shows words can follow the language of the essay. Its frame opens `index.html?lang=en` or
`index.html?lang=zh`, by the file the text is in, and its script reads that. Opened on its own it has no such value,
so choose a language for that case:

```js
const lang = new URLSearchParams(location.search).get('lang') === 'zh' ? 'zh' : 'en';
```

Hidden files and symbolic links are left out; the others are published as they are, at `/demos/<essay>/<example>/`; both languages can use the same
one. Refer to them with relative addresses, such as `./style.css`, and keep libraries among them. Of an
example made with a build tool, put only the result there, built for relative addresses (`base: './'` in
Vite). The Editor does not show these files, but deletes and renames them with the bundle.

The example runs in a frame of its own. Its styles and scripts do not touch the page, and it has no
access to the page, cookies or `localStorage`. Forms work; dialogs such as `alert()`, new windows and
downloads do not. Publish only examples you trust all the same.

Modules (`<script type="module">`) and `fetch` need the host to send `Access-Control-Allow-Origin: *`
for `/demos/`. On Cloudflare a file `public/_headers` does it:

```text
/demos/*
  Access-Control-Allow-Origin: *
  Content-Security-Policy: sandbox allow-scripts allow-forms
```

Browsers that support it, Chrome from version 154, can fit the frame to the example. The example then needs
both of these. The first goes into the `<head>` of its `index.html`:

```html
<meta name="responsive-embedded-sizing" content="allow-origins=*">
```

The second goes into its script, and follows every later change of its height:

```js
if (window.parent !== window && 'requestResize' in window) {
  document.documentElement.style.overflowY = 'hidden';
  new ResizeObserver(() => window.requestResize()).observe(document.body);
}
```

Every other browser uses `height`, and scrolls inside the frame when the example is higher.
`example/content/writing/260829-markdown-demo/demos/wave/` is a complete one.

### Article layout

Writing supports two layouts, always written explicitly in `index.md`:

```yaml
layout: classic
```

- `classic`: the default ordinary article flow, showing only `cover` and the images referenced
  explicitly in the body.
- `photoessay`: on desktop, the photograph sequence on the left and independently scrolling text on
  the right. It reads the photographs in `images/` automatically.

New templates, the creation script and the editor all write `layout: classic` explicitly. The field
is required, and any other value fails content validation.

#### Photoessay

On desktop a photoessay has the photograph sequence on the left and independently scrolling text on
the right. Smaller screens change to a normal reading flow with the photographs above and the text
below. Use the script's `photoessay` argument when creating one, or change the `layout` of an
existing bundle to:

```yaml
layout: photoessay
```

A photoessay reads every supported image in the bundle's `images/` automatically and needs no
`cover`. If there is an image named `cover`, with an extension such as `.jpg` or `.JPG`, it always
comes first. If there is none, all images are sorted by filename. Naming them like this is therefore
recommended:

```text
images/
├── cover.jpg
├── 01.jpg
├── 02.jpg
└── 03.jpg
```

The `cover` frontmatter is still optional, but when the first photograph is also used in the article
list and on the home page, set it explicitly:

```yaml
cover: ./images/cover.jpg
```

The order of the photographs in a photoessay comes from their filenames, so they need not be
inserted into the Markdown one by one. The text still goes in `en.md` and `zh.md`. Before
publishing, check switching between photographs and the scroll hint for long text on desktop, and
the normal vertical reading on mobile.

### Archiving

`draft` and `archived` solve two different problems:

```text
draft: true      No page is generated; it does not exist on the website at all
archived: true   The page is generated as usual at the same URL, but appears in no list
```

To take an old piece off the article pages without breaking links already shared, use `archived`:

```yaml
archived: true
```

Once archived, it no longer appears in the article list, tag pages or project pages, and is listed
only at `/writing/archive/` (`/zh/writing/archive/` in Chinese). The archive page itself carries
`noindex`, and the `归档 →` (Archive) entrance appears at the bottom of the article pages only when
there really are archived articles.

`/writing/archive/` and `/writing/style-guide/` are built-in pages, so no Writing may set its
`urlSlug` to `archive`, `style-guide` or `tag`. If one does, the build fails with a clear error.

### Markdown style demo

`content/writing/260829-markdown-demo/` is a bilingual test article kept at `draft: true`. One real
Markdown source covers everything the website's Writing pages support:

- the eight reusable blocks: `lead`, `epigraph`, `poem`, `aside`, `imgcap`, `compnote`, `center`,
  `spacer`;
- an interactive example, `::demo`;
- second- and third-level headings, ordinary and long paragraphs, bold, italics, inline code, and
  external links;
- relative links to another bundle, ordinary quotations, ordered and unordered lists (nested ones
  included), images, and rules.

It is a pair with `260825-wechat-style-demo/`: that one checks the conversion for the WeChat
Official Account, this one checks the website's own typography. Both are drafts, so the build
generates no page for them and they appear in no list. When changing `src/styles/writing-blocks.css`
or `src/components/EssayBody.astro`, open `/writing/preview/markdown-demo/`
(`/zh/writing/preview/markdown-demo/` in Chinese) under `mise run dev` to compare against the real
layout without touching `draft`. `草稿预览 ↗` (Draft preview) in the top bar of the Editor's draft page
opens it directly as well.

`getStaticPaths` in `src/pages/[...lang]/writing/preview/[id].astro` returns an empty array during a build, so
there is no `preview/` in `dist/`: the route serves local development only.

To look at the typography without changing a draft's state, `/writing/style-guide/` is a built-in
reference page for the reusable blocks that is always available.

### Drafts and publishing

New Writing defaults to:

```yaml
draft: true
```

It then appears neither in the website's lists nor as a public article page. Once the Chinese and
English content is complete, change it to:

```yaml
draft: false
```

## Checking and committing

First confirm which files were added and changed:

```sh
git status --short
```

To commit a single Journal entry:

```sh
git add content/journal/2026/260818-1735
git commit -m "Add journal entry"
git push
```

To commit a single Essay:

```sh
git add content/writing/260818-notes-on-printing
git commit -m "Add writing: notes on printing"
git push
```

If the full development environment is installed on this computer, run this before committing:

```sh
mise run build
```

Without a development environment, content can still be created, edited and pushed. The repository
still needs a proper remote CI workflow before GitHub can automatically run checks equivalent to a
local `mise run build`.

## Common questions

### Changing the display order

Edit `index.md` directly:

```yaml
date: 2026-08-18T19:30:00+10:00
```

The directory name does not have to change with it.

### An image is not shown

Check:

1. Whether the path is relative to the current `index.md`.
2. Whether the case of the filename and extension matches exactly.
3. Whether an Essay image is referenced explicitly by `cover` or in the body Markdown.
4. Whether a Journal entry has an explicit `images: []`, which turns off automatic images.

### The bundle already exists

The scripts do not overwrite an existing directory. If a Journal entry is created twice within the
same minute, wait for the next minute or give another time explicitly. If an Essay uses an existing
directory name, choose a new short identifier for the title.
