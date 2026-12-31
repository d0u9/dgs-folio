# dgs-wechat-publisher

**Publish local Markdown to the WeChat Official Account draft box.**

```sh
npm install dgs-wechat-publisher
wechat-draft article.md --dry-run
```

---

## What it solves

The WeChat Official Account editor is not a browser. It stores your `style` attributes faithfully
and then ignores a good part of the CSS in them — external stylesheets, CSS classes, `white-space`,
and flex layout are all unreliable. Paste ordinary web HTML into it and you usually get an article
with collapsed line breaks and the wrong type size.

This tool owns that awkward middle step:

1. **Render** — Markdown to HTML, plus a set of `:::` blocks suited to long-form writing (verse,
   opening paragraphs, captions).
2. **Rewrite** — HTML to the conservative form WeChat honours: inline styles only, with typography
   expressed through reliable HTML structure rather than CSS the client discards.
3. **Upload** — squeeze the cover and inline images under WeChat's size limits, upload them, rewrite
   the sources, and create the draft.

**It only ever writes drafts.** It never publishes and never sends to followers. That last step
stays a human decision in the WeChat console.

## Quick start

[`examples/hello-wechat/`](./examples/hello-wechat/) is a complete, runnable article covering every
block:

```sh
npm install
node src/cli.mjs examples/hello-wechat/article.md --dry-run
```

```
Validated: 白桦林的下午
Language: zh; author: 示例作者; inline images: 1
Cover: .../examples/hello-wechat/images/cover.jpg
Dry run complete. Nothing was sent to WeChat.
```

`--dry-run` renders the article, resolves every image, and compresses the cover and inline images to
prove they fit — without sending a byte, and without needing any credentials. Drop the flag once it
looks right.

The smallest possible article:

```
my-article/
├── article.md
└── images/
    ├── cover.jpg
    └── photo.jpg
```

```markdown
---
title: An afternoon at the reservoir
description: One sentence, shown in the subscriber's timeline.
cover: ./images/cover.jpg
lang: en
author: Your Name
---

The body starts here.

![](./images/photo.jpg)

:::imgcap
The caption goes under the photograph
:::
```

## An article can also be a folder

An article can be a single `.md`, or a bundle: one file per translation next to a shared `index.md`.
The cover belongs in the shared file — it is the same photograph whichever language a reader opens,
so it has no business living in either language file.

```
my-article/
├── index.md          shared: cover, author, anything language-independent
├── zh.md             title, description — per-language by nature
├── en.md
└── images/
    └── cover.jpg
```

```sh
wechat-draft my-article/ --lang zh    # publish one translation
wechat-draft my-article/zh.md         # the same; the index.md beside it is still read
```

`--lang` is only needed when a folder holds more than one translation. When several exist and none
is named, the command lists them and stops rather than guessing.

The cover is looked up in this order, first hit wins:

1. `--cover` (relative to where you typed the command)
2. `cover` in the article's own frontmatter
3. `cover` in the bundle's `index.md`
4. `images/cover.jpg` beside the article (or `.png` / `.webp` / `.avif`)

A cover that is declared but missing is an error, not a reason to fall through to the next source.

## Setup

In the [Official Account console](https://mp.weixin.qq.com), under Settings → Development:

- Note the **AppID** and **AppSecret**:

  ```sh
  export WECHAT_APP_ID=wx0123456789abcdef
  export WECHAT_APP_SECRET=...
  ```

- Add the **public IP** of the machine running the command to the allowlist. Home connections change
  address; when yours does, add it again or you will get `invalid ip`.
- Confirm the account has the **draft** and **material** interface permissions. Unverified
  subscription accounts are limited here, and calls come back `api unauthorized`.

Credentials are only exchanged with `api.weixin.qq.com` for an access token. Nothing is written to
disk.

## Command line

```sh
wechat-draft <article.md> [options]
```

Run `wechat-draft --help` for the full reference. In practice:

```sh
# The normal path: validate, then publish
wechat-draft article.md --dry-run
wechat-draft article.md

# Metadata passed as flags instead of frontmatter
wechat-draft article.md \
  --title "An afternoon at the reservoir" \
  --digest "One sentence for the timeline" \
  --cover ./images/cover.jpg

# Chinese typography: justified, wider tracking
wechat-draft post.md --lang zh

# Images kept somewhere else
wechat-draft article.md --base ./assets

# You already have rendered HTML
wechat-draft rendered.html --title "Title" --digest "Digest" --cover cover.jpg
```

Flags beat frontmatter; frontmatter beats the environment. A missing title, digest, or cover stops
the run and says which one to add — nothing is invented.

### Articles must be self-contained

**Images are the only thing an article may point at on disk.** They get uploaded and their sources
rewritten; anything else would be a dead link the moment the draft leaves your machine. Publishing
stops and lists every offending reference at once:

```
wechat-draft: This article references things other than images, so it cannot be published on its own:
  - link to "../other/post.md" — only images may point at local files
  - link to "./report.pdf" — only images may point at local files
  - in-page link to "#section" — WeChat articles have no heading anchors
Keep every reference either an image file or an absolute http(s) address.
```

| Written as | Result |
| --- | --- |
| `[a site](https://example.com)` | ✅ fine |
| `[mail](mailto:a@b.com)` | ✅ fine |
| `![](https://cdn.example.com/a.jpg)` | ✅ fine — remote images are fetched and re-hosted |
| `![](./images/a.jpg)` | ✅ fine — uploaded, source rewritten |
| `[another post](../other/post.md)` | ⛔ rejected |
| `[download](./report.pdf)` | ⛔ rejected |
| `[jump](#section)` | ⛔ rejected — heading ids are stripped, so the link is already dead |

## Writing: block syntax

Beyond standard Markdown (GFM tables included), these `:::` blocks are available:

| Syntax | Purpose |
| --- | --- |
| `:::lead` | Opening paragraph, set apart from the body |
| `:::poem` | Verse — blank lines separate stanzas, line breaks are kept |
| `:::epigraph` | Epigraph, right-aligned under a rule |
| `:::aside` | Side note in smaller type |
| `:::imgcap` | Caption for the image directly above it |
| `:::compnote` | Closing note, small and right-aligned |
| `:::center{height=6rem}` | A centred line, optionally given breathing room |
| `:::spacer{height=3rem}` | Vertical space |

`::demo[Caption]{...}`, with two colons and alone on its line, stands for an interactive example on a
website. WeChat runs no scripts, so the draft shows the caption as a paragraph in its place.

```markdown
:::poem
Wind through the birches,
shadows laid on snow.

We stop,
and hear a river somewhere.
:::
```

Bold, italics, links, and inline code all work inside a block. A blank line starts a new paragraph;
a single newline becomes a real `<br>` — never `white-space`, which WeChat ignores.

A caption can hold a list, and the list is laid out as its own element (WeChat discards block
elements nested inside a paragraph):

```markdown
![](./images/birches.jpg)

:::imgcap
Birches, afternoon
Canon EOS 6D · F8 1/250s

Notes:

- Meter for the highlights when shooting into the light
- Let the trunks run through the frame
:::
```

`lang` accepts `zh` and `en`. Chinese is justified with a `2.2em` line height and `.8px` tracking;
English switches to left-aligned with `1.8em` and `.15px`, since justified English opens uneven
gaps between words.

## Programmatic use

When the CLI's assumptions do not fit — articles in a database, metadata from elsewhere, images in
object storage — call it directly. A runnable example is in
[`examples/publish.mjs`](./examples/publish.mjs).

```js
import { resolve } from 'node:path';
import { assertSelfContained, renderForWechat } from 'dgs-wechat-publisher/markdown';
import { checkDraft, saveDraft } from 'dgs-wechat-publisher/publish';

const { frontmatter, html } = await renderForWechat(source, { lang: 'zh' });
assertSelfContained(html);

await saveDraft({
  html,
  title: frontmatter.title,
  digest: frontmatter.description,
  author: frontmatter.author,
  coverPath: resolve(articleDir, frontmatter.cover),
  // Turn an <img src> from the HTML into something uploadable
  resolveImage: (src) => resolve(articleDir, decodeURIComponent(src)),
  credentials: { appId, appSecret },   // omit to read the environment
});
```

`credentials` and `resolveImage` are supplied by the caller — the package never reads a `.env` of
its own and makes no assumption about where your articles live. `checkDraft` takes the same
arguments but stays offline, for validation before publishing.

**Only want the typography?** Bring your own renderer:

```js
import { wechatPublisher } from 'dgs-wechat-publisher/converter';
const html = wechatPublisher.toWechatHtml(myRenderedHtml, { lang: 'zh' });
```

The HTML you pass in should carry the block class names (`essay-poem`, `essay-lead`, …) listed
below.

## What is inside

```
Markdown ──▶ markdown.mjs ──▶ converter.mjs ──▶ publish.mjs ──▶ WeChat draft box
             (+ blocks.mjs)                      (+ api.mjs)
```

| File | Responsibility | Depends on | Entry point |
| --- | --- | --- | --- |
| `src/converter.mjs` | HTML to WeChat HTML — the core | **no imports at all** | `/converter` |
| `src/blocks.mjs` | remark plugin for the `:::` blocks and the caption of `::demo` | nothing | `/blocks` |
| `src/markdown.mjs` | Markdown to HTML, frontmatter, reference checks | remark | `/markdown` |
| `src/bundle.mjs` | Folder layout and cover lookup | — | `/bundle` |
| `src/files.mjs` | Whether a file is there | nothing | — |
| `src/api.mjs` | WeChat HTTP API and image compression | `sharp` | `/api` |
| `src/publish.mjs` | Orchestration: validate, upload, create the draft | the two above | `/publish` |
| `src/output.mjs` | What the command line prints: results and the final error | nothing | — |
| `src/text.mjs` | The words of the command line, read from `src/locales/en/` | nothing | — |
| `src/cli.mjs` | Command line | all of it | `wechat-draft` |

The layering is deliberate. **The converter touches no filesystem, no network, and no credentials**,
so it can be tested offline and lifted out as a single file. The upload side, in return, knows
nothing about Markdown and nothing about your directory layout — that arrives through the
`resolveImage` callback.

The `essay-*` class names are the **contract** between a renderer and the converter: emit them from
whatever renderer you already have and you get the matching WeChat typography.

| Block | Class |
| --- | --- |
| `:::lead` | `essay-lead` |
| `:::poem` | `essay-poem` |
| `:::epigraph` | `essay-epigraph` |
| `:::aside` | `essay-aside` |
| `:::imgcap` | `essay-image-caption` (lists inside use `essay-caption-list` / `essay-caption-item`) |
| `:::compnote` | `essay-comp-note` |
| `:::center` | `essay-center`, height carried in `data-height` |
| `:::spacer` | `essay-spacer`, height carried in `data-height` |

## If you already have a website

Render the same Markdown **twice** rather than reusing one pipeline:

```
                 ┌─▶ your site's renderer ──▶ web HTML + your CSS
your Markdown ───┤
                 └─▶ dgs-wechat-publisher ──▶ WeChat HTML ──▶ draft box
```

The two look alike and keep diverging. A web renderer emits things only the web wants — a `figure`
pairing a caption to its image, a custom property carrying a block height — which the WeChat side
then has to strip. And the WeChat side needs things the web never does: a `<span>` inside every
paragraph so the article shell cannot reclaim the font size, a zero-width character so a spacer is
not collapsed, a height turned into symmetric padding because `height` and flex are ignored. That
list only grows.

Let each side render for its own target. What they share is the class vocabulary above, not code.

## Common errors

The first three come back from WeChat verbatim, wrapped in `WeChat API request failed: ...`:

| Error | Cause and fix |
| --- | --- |
| `invalid appid` / `invalid credential` | Wrong AppID or AppSecret. Resetting the secret means updating the environment |
| `invalid ip` | This machine's public IP is not on the allowlist |
| `api unauthorized` | The account lacks draft or material interface permissions |
| `the response is not JSON` | Something other than the WeChat API answered, such as a proxy or a sign-in page. Check the network |
| `The article needs a cover image` | No `cover` in the frontmatter or `index.md`, no `images/cover.jpg`, no `--cover` |
| `Cover could not be compressed below WeChat's 64 KB thumbnail limit` | Still over 64 KB at quality 42 — use a simpler image |
| `Article image is still larger than 1 MB after compression` | Still over 1 MB at quality 58 — scale it down first |
| `This article references things other than images` | See “Articles must be self-contained” above |

Start with `--dry-run`: it performs the full validation and image compression without going online.

## Design: why not CSS

WeChat stores `style` attributes but ignores part of what they say. An earlier version of this
converter relied on `white-space: pre-wrap` to preserve line breaks in verse. The draft did contain
the style attributes — and the body contained zero `<p>` and zero `<br>`, collapsing into one block
of text on a phone.

Hence the rule: **express typography through reliable HTML structure; let inline styles only
enhance it.** A local preview can verify the conversion, but it is not a substitute for looking at
the draft in the WeChat client.

Raw HTML in the source is dropped, which keeps scripts, iframes, forms, and remote stylesheets out
of a draft.

## Development

Requires Node ≥ 22.12.

```sh
npm install
npm test        # offline; reads no .env and needs no external renderer
```

When changing a typography rule, reproduce the problem with the smallest possible fixture and add a
regression test first — WeChat's rendering is hard to predict from first principles, and the tests
are the only reliable record of it. Maintenance conventions are in [`AGENTS.md`](./AGENTS.md).

## License and disclaimer

[MIT](./LICENSE).

Not affiliated with Tencent, and not an official WeChat tool. It calls the public Official Account
interfaces and **only ever creates drafts** — it does not publish, does not broadcast, and does not
modify existing content.
