# Syncing drafts to a WeChat Official Account

A local command saves the Chinese or English version of a Writing to the draft box of a WeChat
Official Account. It calls only the draft interfaces and never publishes or broadcasts an article.

## Configuration

Create `.env` in the repository root. The file is already in `.gitignore`; do not commit it or share
the values in it:

```env
WECHAT_APP_ID=your-app-id
WECHAT_APP_SECRET=your-app-secret
WECHAT_AUTHOR=Mock Photography
```

In the development settings of the Official Account console, add the public IP that the command runs
from to the IP allowlist, and confirm that the account has the interface permissions for creating
drafts and managing materials.

## Saving a draft

### From the local Editor

Run `mise run dev`, open <http://localhost:4321/editor/>, go to Writing, choose an article, and click `微信草稿` (WeChat draft) in the
toolbar. Choose Chinese or English explicitly, change the author (`作者`) if needed, then run the
offline check. The author defaults to `WECHAT_AUTHOR` in `.env`, or to `site.name` in
site.config.jsonc when that is not set. Changing the author invalidates a check that has passed, so
it has to be run again. Once the check passes, a temporary local preview can be opened in a new tab
to confirm the title, digest, cover and body as converted for WeChat. When it looks right, click
`上传至微信草稿箱` (upload to the WeChat draft box). There is one more confirmation before the upload, and
nothing in the process publishes or broadcasts an article.

Both the offline check and the upload use the Editor's current content, so an article can be checked
before its Markdown is saved. When the content or language changes, the earlier check result expires
and the check must be run again.

### From the command line

Run from the repository root. The argument can be the name of a Writing bundle.

The language must be given every time; the script does not choose one itself:

```sh
mise run wechat:draft 260818-notes-on-printing --lang zh
mise run wechat:draft 260818-notes-on-printing --lang en
```

A full bundle path works too:

```sh
mise run wechat:draft content/writing/260818-notes-on-printing --lang zh
```

Before the first use, run an offline check. It validates the article, the images in the body and the
cover, without contacting WeChat:

```sh
mise run wechat:draft 260818-notes-on-printing --lang zh --dry-run
```

The draft's title and digest come from `title` and `description` in the language file. The author is
taken from, in this order: `--author` (or the value entered in the Editor), `WECHAT_AUTHOR` in
`.env`, and `site.name` in `site.config.jsonc`. Local images in the body are uploaded and replaced
with WeChat image addresses. The converted paragraphs, headings, lists, quotations, poems and notes
use inline styles, so that the layout survives when WeChat removes the website's CSS. The cover is
chosen in this order:

1. `--cover <path>` on the command line;
2. `cover` in `index.md`;
3. `images/cover.jpg` in the bundle, or the same name in another supported format.

WeChat is an add-on to the website. **The same Markdown is rendered by two independent renderers.**
The web version goes through `src/lib/remark-writing-blocks.mjs` and
`src/styles/writing-blocks.css`, and an interactive example, `::demo`, through
`src/lib/remark-writing-demos.mjs`; a draft shows the caption of an example in its place. The WeChat version goes through
[`packages/wechat-publisher`](../packages/wechat-publisher/), which has its own renderer, imports
none of the website's code, and can be open-sourced on its own.
[`scripts/wechat-draft.mjs`](../scripts/wechat-draft.mjs) does only the website's part: it finds the
bundle, picks the language, finds the cover, and hands the Markdown to the package.

Do not merge the two renderers. They look alike now but keep diverging. WeChat has to strip the
`figure` and `--essay-block-height` that the web side produces, and the web needs none of what the
WeChat side does: the `<span>` that carries the font size, zero-width characters for blank space,
and heights turned into padding. What the two share is the set of `essay-*` class names, not code.

After a change, run `pnpm test:wechat`.

When maintaining this, do not treat the local preview as a full simulation of the WeChat client. A
real draft once kept its inline `style` and still did not reliably render a poem structure that
depended on `white-space`. The current module therefore generates real `<p>` and `<br>` elements and
uses inline styles as an enhancement. Regression tests should protect that compatibility decision.

After a successful save, the terminal shows the draft's `media_id`. Log in to the Official Account
console, then preview, adjust and publish it by hand from the draft box.

## Common errors

- `invalid appid` or `invalid credential`: check the AppID and AppSecret in `.env`. After resetting
  the AppSecret, `.env` must be updated too.
- `invalid ip`: add the current public IP to the IP allowlist in the Official Account console.
- `api unauthorized`: the account lacks the draft or material interface permission. Confirm it on
  the interface permissions page.
- `No cover found`: add `images/cover.jpg`, configure a cover in `index.md`, or pass `--cover`.
