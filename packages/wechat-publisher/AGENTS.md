# dgs-wechat-publisher AI maintenance instructions

## The port

This package adapts **rendered HTML** into WeChat Official Account draft HTML and saves it to the
draft box. It is a standalone library: it must keep working with no website around it, and any host
application must keep working with this package deleted.

That boundary is the most important property here. Preserve it:

- `src/converter.mjs`: HTML in, WeChat HTML out. **Zero imports.** No Markdown, no filesystem, no
  network, no credentials. Adding an import here is almost always the wrong fix.
- `src/markdown.mjs` and `src/blocks.mjs`: the optional Markdown front half, so the CLI works with
  no host application. Rendering for WeChat is deliberately a *separate* pipeline from a host's own
  rendering — see below.
- `src/api.mjs`: WeChat HTTP API and image compression. No Markdown, no content layout.
- `src/publish.mjs`: orchestration. Receives `resolveImage` and `credentials` from the caller so it
  never learns a host application's directory layout or reads `.env` itself.
- `src/cli.mjs`: a thin standalone entry point over the two modules above.
- `src/text.mjs` and `src/locales/en/`: every word the command line shows, the help included.
  `src/cli.mjs` and `examples/publish.mjs` look a text up by its key and write none themselves. The
  errors the library throws are for its caller and stay in the code.
- `src/files.mjs`: whether a file is there, for the modules that look for covers and images.
- `src/output.mjs`: the only module that prints. The library modules never do.

Never add `freepublish`, mass-send, or automatic publishing. This workflow ends in the draft box for
human review.

## Two renderers on purpose

A host application with a website renders the same Markdown twice: once for the web with its own
renderer, once for WeChat with this one. Do not try to merge them.

They diverge because the targets diverge. A web renderer emits things only the web wants — a
`figure` pairing a caption to its image, a custom property carrying a block height — which WeChat
then has to strip. This side emits things only WeChat wants: a `<span>` inside every paragraph so
the article shell cannot reclaim the font size, a zero-width character so a spacer is not collapsed,
a height turned into symmetric padding because `height` and flex are ignored. That list only grows.

What the two share is the class vocabulary in `README.md`, not code. Keep it that way: a fix for a
WeChat rendering problem belongs here, and a fix for a web layout problem belongs in the host.

## Compatibility rules

The HTML is consumed by the WeChat Official Account editor, not a normal browser. Assume CSS support
is incomplete even when the API stores a `style` attribute.

- Use inline `style`; never depend on `<style>`, external CSS, CSS classes, or generated heading IDs.
- Prefer semantic structure over CSS effects. Authored line breaks must use `<br>` and paragraphs
  must use `<p>`; do not rely only on `white-space`.
- Keep the fragment below 20,000 characters and 1 MB when practical.
- Keep JavaScript, forms, iframes, event attributes, and remote stylesheets out of the output.
- Leave inline image paths intact during conversion. `src/publish.mjs` resolves, compresses,
  uploads, and replaces them with WeChat-hosted URLs later.
- Title, author, digest, cover, language selection, comments, and publishing state are not body HTML
  concerns.

## The class vocabulary is a public contract

`toWechatHtml` recognises the block classes listed in `README.md` (`essay-poem`, `essay-lead`,
`essay-image-caption`, ...). Host applications emit those classes from whatever renderer they use,
so renaming or removing one is a breaking change. Document it in `README.md` when the set changes.

The contract also fixes the shape inside a block: real `<p>` elements, with authored line breaks
already expressed as `<br>`. The converter restyles those paragraphs; it does not rebuild them from
plain text, and it must never go back to doing so. A block whose lines are held together only by
`white-space` renders as one run-on paragraph in the WeChat client.

## Known debugging history

An early implementation emitted custom blocks as styled `<div>` elements and depended on
`white-space: pre-wrap`. A real draft inspection showed that WeChat stored the style attributes but
the client still appeared unstyled, and the poem body contained zero `<p>` and zero `<br>` elements.
The converter therefore turns poems into stanza `<p>` elements and authored line breaks into real
`<br>` elements, then removes `class` and `id` attributes.

Do not regress to browser-only rendering assumptions. A local browser preview is useful, but it is
not proof that the WeChat client will render the same CSS.

## Articles must be self-contained

`assertSelfContained` refuses to publish an article that points at anything on disk other than an
image. Images are uploaded and their sources rewritten; a link to a sibling Markdown file, a PDF, or
a heading anchor is dead the moment the draft leaves the author's machine. Absolute http(s) links,
`mailto:`, and `tel:` travel fine. Do not add an escape hatch without the owner asking for one — the
check exists so a broken draft is caught before it reaches the draft box, not after.

## Required workflow for changes

1. Read this file, `README.md`, `src/converter.mjs`, and the tests completely.
2. Reproduce the issue with the smallest fixture possible — HTML for a conversion problem, Markdown
   for a rendering one.
3. Add or update a regression test before changing a conversion rule.
4. Run `npm test`. Tests must stay offline and must not read `.env`.
5. Confirm the package still stands alone: `src/` must contain no import outside this package,
   Node builtins, and `sharp`.
6. Inspect a real draft only when the owner requests it. Existing drafts do not update
   automatically.
7. When diagnosing a real draft, use read-only API calls and report structural counts rather than
   printing article bodies, credentials, access tokens, or other secrets.

## Acceptance checklist

- The output contains no `class=`, `id=`, `<style>`, `<script>`, or event handler attributes.
- Ordinary paragraphs, headings, lists, blockquotes, images, and tables retain inline styles.
- Poems and display-copy blocks retain authored structure using actual HTML elements.
- `src/converter.mjs` remains deterministic and import-free.
- Tests pass offline.

## Copyable handoff prompt

> Continue maintaining `dgs-wechat-publisher`. Read its `AGENTS.md`, `README.md`, implementation, and
> tests before editing. The package takes rendered HTML and returns WeChat-compatible HTML; keep
> `src/converter.mjs` import-free, and keep Markdown parsing, content directory layout, and `.env`
> reading out of the package entirely — those belong to the host application. Treat WeChat as a
> restricted HTML renderer: use semantic `<p>`/`<br>` structure and inline styles, never classes or
> external CSS. Reproduce the requested rendering issue with a minimal HTML fixture, add a
> regression test, make the smallest conversion change, then run `npm test`. Do not publish,
> mass-send, inspect secrets, or modify a real draft unless the owner explicitly asks.
