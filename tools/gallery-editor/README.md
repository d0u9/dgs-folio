# Local content editor

This local page manages Collection, Project, Writing and Journal in one place. It never enters the
website's routes and is never deployed.

The Editor's interface is in Chinese. This handbook quotes its labels as they appear on screen, with
the English meaning beside them.

## Starting and stopping

### Together with the development server (recommended)

```sh
mise run dev
```

Then open:

```text
http://localhost:4321/editor/
```

`integration.mjs` mounts the editor on the Astro development server. The same port serves both the
editing and, at <http://localhost:4321/>, an immediate view of the rendered result.

Each of the seven workspaces has its own address. Reloading stays where you were, and the address
can be bookmarked:

```text
/editor/project
/editor/collection
/editor/writing
/editor/journal
/editor/template
/editor/config
/editor/publish
```

The entry being edited has a fixed address too: the workspace followed by the entry's directory
name. For Writing and Journal, the current view comes after that:

```text
/editor/writing/260825-wechat-style-demo/zh
/editor/writing/260825-wechat-style-demo/en
/editor/writing/260825-wechat-style-demo/settings
/editor/journal/2026/260822-0131/both
/editor/journal/2026/260822-0131/settings
/editor/collection/collection/encounters
/editor/project/projects/mock-project
```

The view segments correspond to `中文` (Chinese), `English`, `双语正文` (both bodies), and `全局设置` / `条目设置`
(global settings / entry settings).

Switching the workspace, entry or language tab updates the address bar. Reloading stays on the same
view of the same content, and the browser's back and forward buttons move between them. If the entry
in the address does not exist, for example because its directory was renamed, the editor falls back
to the first entry of that workspace and rewrites the address to the entry actually opened.
Standalone mode works the same way without the `/editor` prefix, for example
<http://127.0.0.1:4174/writing/260825-wechat-style-demo>.

### Standalone

When Astro is not needed:

```sh
mise run content:edit
```

Then open:

```text
http://127.0.0.1:4174
```

Press `Ctrl+C` in the terminal to stop the service. Both ways share the same logic in `server.mjs`
and listen on the local machine only, so other devices on the network cannot reach them. With `--host 0.0.0.0`
the development server shows the site to the network, and the Editor still refuses every other device.

The Editor answers only when it is opened as `localhost`, `127.0.0.1` or `[::1]`, and refuses a write
that comes from another website open in the same browser. Command-line tools on this machine can
still call it.

## Why it never enters a production build

- `integration.mjs` implements only the `astro:server:setup` hook. The hook fires only during `astro
  dev`, and `mise run build` never calls it.
- The editor's HTML, CSS and JS are in `tools/gallery-editor/`, not under `src/pages/`, so Astro's
  route scan does not find them.
- The write API is provided by the development server's middleware. The static output contains no
  server code at all.

Before changing any of these three points, confirm that `dist/` still contains no editor files after
`mise run build`.

## Changing the editor itself

```text
tools/gallery-editor/
├── server.mjs          The table of endpoints, the static files and the answer to an error, shared by
│                       the dev server and the standalone service
├── git-routes.mjs      Publishing; repository.mjs reads the repository and remote.mjs
│                       updates from the remote and pushes to it
├── content-routes.mjs  Writing and Journal; bundles.mjs says where a bundle is, tags.mjs lists tags
├── config-routes.mjs   Configuration and templates; jsonc-source.mjs reads JSON as it is typed
├── gallery-routes.mjs  Collections and projects
├── wechat-routes.mjs   WeChat drafts, through scripts/wechat-draft.mjs
├── editable-files.mjs  Finds the galleries and configuration files there are
├── http.mjs            Reads a request and answers with JSON
├── images.mjs          Which images are taken, their sizes, and sending one
├── errors.mjs          What the Editor refuses, and the status each error is answered with
├── git.mjs             The only place git is started
├── integration.mjs     Mounts server.mjs at /editor on the Astro dev server
├── index.html          Page structure
├── app.js              Starts the page
├── page/               The page's modules: shell.js around one `*-workspace.js` per workspace, and
│                       what they are made of
├── diff.js             Reads a patch into rows for the side-by-side view
├── style.css           Styles
├── locales/            Text shown in the interface, one file per language (new text goes here)
└── test/               Tests, run on throwaway copies
```

Files are written, moved and deleted only through `src/lib/file-store.mjs`, which the scripts that
create content use too.

The tests that press buttons (`test/page.test.mjs`) run in the Chrome installed on the machine,
headless and with a throwaway profile. `CHROME_PATH` names another one; without any they are skipped.

Changes take effect in different ways:

- `index.html`, `app.js`, `page/`, `diff.js` and `style.css` are returned as static files with `cache-control:
  no-store`. **Reloading the page is enough.**
- The `.mjs` files are loaded once when the development server starts and are **not hot-reloaded**.
  After a change, `mise run dev` (or `mise run content:edit` in standalone mode) must be restarted.
  Otherwise a new endpoint returns 404 and a changed one still runs the old code.

## Interface structure

The seven workspaces share one structure:

```text
Top bar     Title  ·  Project / Collection / Writing / Journal / 模板 / 设置  ·  this workspace's buttons and 保存
Main area   File list on the left  ·  content being edited  ·  (Writing / Journal also have photographs / reusable blocks on the right)
Info bar    File being written  ……  what just happened  ……  this file's fixed information and links
```

`模板` is Templates, `设置` is Settings, and `保存` is Save.

The workspace switch is fixed in the middle of the top bar with half the width on either side, so it
does not move sideways when the workspace changes, and the number of buttons on the right does not
push it. Only the buttons themselves change with the workspace:

```text
Project / Collection   选择 Gallery (choose Gallery)  ·  添加照片 (add photographs)  ·  保存
Writing / Journal      微信草稿 (WeChat draft)  ·  保存
模板 / 设置             保存
发布 (Publish)          view changes and diffs · create a local commit · update · push to publish
```

The `发布` workspace separates `更改` (changes) from `已暂存的更改` (staged changes), as VS Code does. Each
file can be staged or unstaged on its own. Clicking a file shows a side-by-side text diff between
the working tree, the index and `HEAD`, and collapsed unchanged regions can be expanded as needed.
JPG, PNG and other images use a side-by-side image diff: an untracked image is shown only on the
current side, and a modified one shows the old image in Git and the new local one together. A commit
contains only the staged changes and never adds other files by itself.

The publishing area works on the branch that is checked out, whatever its name; the Editor never
switches branches. It says how many commits wait to be pushed and has two buttons:

- `更新` (Update) takes the new commits of the remote: what you wrote on another computer, or what a
  workflow committed. Commits that you have not pushed are put after them (`git pull --rebase`). It
  pushes nothing. It asks for a clean working tree and no unsaved edits, because it replaces files. If
  the commits conflict, the branch goes back to what it was, and the conflict has to be resolved in a
  terminal. When `package.json` or `pnpm-lock.yaml` changed, it asks you to run `mise run setup` and
  restart the Editor; it does not install anything itself.
- `推送并发布` (Push and publish) sends the commits of the branch, after asking. Uncommitted drafts do
  not block the push and are not pushed. The first push creates an `origin` branch of the same name and
  sets up tracking.

A push looks at the remote first. If the remote has commits that are not here, it pushes nothing and
asks for an update. The Editor never forces a push: after rewriting history on purpose, push from a
terminal and do not update first.

So publishing an article is: `更新`, write, stage, commit, `推送并发布`. The counts beside the branch are
as old as the last update or push; `刷新工作区` (Refresh the workspace) reads this computer only.

The commit message and both buttons are in the `提交与发布` (Commit and publish) section, which can be
collapsed. Collapsed, it keeps only the line with the current branch and gives the file change list
below more height. The Editor remembers whether the section was last open.

Project and Collection use a full-page photograph list. Every other workspace is a list on the left
and a file on the right. The Writing and Journal lists have state tabs, a filter box, and `新建` /
`重命名` (New / Rename) below. Templates are grouped by Writing and Journal. Settings are grouped by
site, About, projects and books, and Gallery. The width of the Writing and Journal lists can be
dragged. All these bordered sidebars can be collapsed.

Every bordered sidebar can be collapsed: the content list, the metadata form, the photographs /
reusable blocks column on the right, the publishing sidebar, the settings file list, and the
gallery.jsonc panel of Collection and Project. The handle is a small arrow in the middle of the
sidebar's inner edge. One click narrows the sidebar to a thin rail and gives all its width to the
content; another click expands it. The arrow always points the way the sidebar is about to move.
Once collapsed, it stays in the middle of the rail at the same position. Each sidebar remembers its
own state and keeps it the next time the editor opens.

The sidebar's name is written vertically on the handle. Expanded, it says what a click will put
away; collapsed, it says what the rail holds. It is lighter when expanded, so that a vertical strip
does not overpower the sidebar's own content. The name and the arrow are one button, so clicking the
name also expands or collapses. The sidebars of one workspace share a bottom edge, and the handles
are aligned to it, so whichever ones are collapsed they stay on the same horizontal line. The
metadata form is a whole tab bar lower than the columns beside it, and its handle is raised to
match.

The source column of the Settings workspace does not use a rail handle. It is completely hidden by
default and controlled by `显示源码` / `隐藏源码` (Show source / Hide source) at the top of the form. Once
open, drag the divider to set its width, and double-click to restore the default. Source is an
advanced view and should not squeeze the main form for long.

The info bar is fixed at the very bottom of the page in every workspace. It has three parts, left,
centre and right, each with its own alignment, and none pushes another:

```text
Left (left-aligned)     File being written; grey monospace, ending in an ellipsis when too long
Centre (centred)        What just happened: unsaved, saved, uploaded, deleted, errors; a light rounded label when there is something
Right (right-aligned)   This file's fixed information and links
```

The content on the right is fixed per workspace. For Writing and Journal it is the number of
photographs, the draft hint, and `打开页面 ↗` / `草稿预览 ↗` (Open page / Draft preview). For Collection and
Project it is the number of photographs, `展开 gallery.jsonc` (Expand gallery.jsonc) and `打开页面 ↗`.
Templates and Settings have only the path and messages. Any action changes only the centre; the two
sides neither move nor disappear.

The path shows the file being written: `gallery.jsonc` for Collection and Project; `zh.md`, `en.md`
or `index.md` for Writing and Journal, following the language tab; and the file selected in the list
for Templates and Settings.

The left column of Writing and Journal is the content list. The four tabs at the top are state
boxes, with a filter box and the entries below. The current entry is highlighted, and clicking the
list switches entries. The divider between the list and the body can be dragged to change the width,
and a double-click restores the default; the width is remembered.

The column to the right of the body switches between two tabs, `照片` (photographs) and `复用块`
(reusable blocks), and shows only one at a time. Both are tools for inserting content into the body,
and opening them together would only squeeze the editor. The chosen tab is remembered. `复用块` is
available only in the body view of Writing. It is hidden automatically in Journal and in `全局设置`,
where the right column shows the photographs.

## Visual and interaction design language

The Editor is a local content tool used only on a desktop, and has no mobile layout. It continues
the quiet, editorial character of the website, but at a higher information density than the public
pages. The aim is not display. It is that someone organising photographs, text and configuration for
a long time can still see clearly, find things, and avoid mistakes.

### Visual character

- Backgrounds use layers of white, warm grey and a slight off-white. Boundaries are thin lines and
  very light shadows. Cards do not build hierarchy with heavy shadows or large rounded corners.
- Body text and main controls are dark grey. Paths, counts, internal field names and supplementary
  information are lighter. Semantic colours are used only for state and feedback on actions, not as
  large areas of decoration.
- The Editor's actual semantic colours are a colour-blind-friendly pair, blue and orange. Blue is
  for focus, links, enabled states, drag and drop, and success. Orange is for warnings, errors and
  dangerous actions. Dark grey is for the current object. The interface never expresses state by
  opposing red and green, and besides colour it always keeps text, `+` / `−`, a checked state, a
  border or a filled shape.
- The interface is read in a sans-serif font, while paths, filenames, source and internal key names
  use a monospace font. Internal implementation details are present but recede, and must not
  overpower names that people can read.
- Writing and Journal share the fonts and density of the content tools. The left list, context tabs,
  metadata fields, help buttons, Markdown body, line numbers, photograph column and bottom info bar
  use one set of font sizes, line heights and padding. Journal's side-by-side bilingual editing is
  only a structural difference and should not start another, larger or smaller, visual
  specification.
- Sizes are compact but not crowded. One row carries one main decision, with steady gaps between
  controls. Lists meant for continuous scanning can be dense; forms and danger zones where meaning
  has to be judged should be looser.

### Information hierarchy

The interface is organised in four layers, the earlier the more stable:

1. The top bar answers "which workspace am I in". The workspace switch is always centred, and
   current actions such as Save are fixed on the right.
2. The centre of the main area is the main working surface of the current task, and always gets
   width first.
3. File lists, photographs, reusable blocks, metadata and source are context or auxiliary tools.
   They can be collapsed, switched or shown on demand.
4. The bottom info bar answers "which file am I changing, what just happened, and where can I look
   at it". A change of state must not push the content on either side.

A stable geometric position matters more than fitting in more information. When the workspace
changes, a message appears or the selection changes, the top navigation, the Save button, the bottom
path and the main editing surface should not jump about. A draggable column needs a minimum width, a
default width and a double-click reset, and should remember the user's choice where that makes
sense.

### Plain words first, structure second

- The user first sees names that make sense, such as site information, author name, Google Analytics
  and Instagram. Internal key names such as `site`, `author` and `provider` stay as light-coloured
  references.
- Objects and arrays must not show only "object · N items". List items should be named by title,
  platform, account, filename or slug first, and fall back to "item N" only when the content itself
  has no recognisable name.
- A count can only help with orientation and cannot replace a summary of the content. A group title
  has to say what that group of settings is responsible for, and an entry name has to say what is
  being edited.
- JSON, JSONC, YAML and Markdown are still the final source of truth, but source is an advanced
  view. Daily tasks should be done in readable forms, while a way to check and correct the source by
  hand always remains.

### Progressive disclosure

At rest, show only what the current task needs. Details appear when they are wanted:

- Field help is hidden in the `?` beside the name, and is visible only on mouse hover or keyboard
  focus. An explanation looked up now and then must not permanently add height to every row.
- Deep structures are collapsed by default, and a search match expands its path automatically.
  "Expand all / Collapse all" is offered as well, to avoid working item by item.
- Tools of the same kind in the same position switch with tabs, such as photographs and reusable
  blocks, showing one at a time.
- Source and sidebars give way to the main working surface by default. Once collapsed they still
  leave a clear, reversible way back.
- Secondary actions such as delete, move and restore default appear when the current entry is
  hovered or focused. Viewing help does not expose delete at the same time, which avoids visual
  noise and mistaken clicks.

Progressive disclosure does not mean hiding a feature where nobody finds it. The entrance must be
right next to the object it acts on, with a label, a direction or a state, and its position once
expanded must be predictable.

### Controls and state

- Buttons are grouped by responsibility and stay consistent within a group. Workspace navigation is
  one group; context tabs such as state, language and the tools on the right are another; main
  actions such as Save, ordinary secondary actions, and dangerous actions such as delete are one
  group each. Buttons of one group share size and selected, hover and focus appearance, and must not
  change visual grammar just because they are in another column. Context tabs use neutral grey for
  selection, not a coloured underline. Blue is for focus, drag and drop, links and success; orange
  is for errors and dangerous actions.
- "Current view" and "current object" must not rely on the same weak hint. Context tabs use a
  neutral grey pressed state. The entry, configuration file, template or diff file being edited uses
  a dark filled row with white text, so that the current position is found at a glance even in a
  long list.
- One setting has one main control. The field name and explanation are on the left, the value on the
  right. Long text can grow taller; short values stay on one line.
- A boolean must not show only `true / false`. It needs a state that fits its meaning, such as
  "enabled / not enabled" or "hidden / shown". Colour only assists; the text is the final
  explanation.
- Selection uses a stable background, border or side mark. Hover only says "this can be operated"
  and must not be confused with a selected state.
- An empty state says why it is empty and what can be done next. An error names the object and the
  way to recover, and must not say only "failed".
- The form and the source edit the same in-memory buffer, and only an explicit click on `保存` writes
  to disk. Input that passes through without changing the content is not marked as a modification. A
  real change gives consistent feedback in the bottom info bar and the related panels.

### Safety and accessibility

- A dangerous action must state its verb and object, such as "Delete this photograph" or "Delete
  item 2", not an unclear `×`. An action that is irreversible or affects a whole directory needs
  confirmation and says whether Git can restore it.
- Keyboard users can reach the workspaces, tabs, collapse buttons, help and form controls. The focus
  state is clear without being overbearing.
- Information that appears only on hover must also appear on focus. Inputs, switches and buttons all
  need readable names, and must not rely on position or colour for their purpose to be guessed.
- States such as collapsed, selected, enabled, draft, archived and error are also expressed by text
  or native semantics, never by colour and icon alone.
- Diffs use blue for additions and orange for deletions, and clearly show `+` / `−` beside the line
  numbers. Colour only helps quick scanning. The sign carries the stable meaning, so that it can be
  recognised with common colour vision differences.

When adding a workspace or redoing an existing interface, first decide what the main task is and
what is only for checking, then decide the columns and what is expanded by default. Do not generate
the visual hierarchy straight from the data structure, and do not let a feature used now and then
permanently take width from the main working surface.

## Collection and Project

Collection and Project are two separate entrances. The drop-down in the top bar of each lists only
content of its own type, which makes it easy to manage several Collections or Projects later. Both
maintain the order of photographs, the Cover, and bilingual metadata.

- Drag local images into the photograph list to add them to this Gallery, or click `添加照片` in the top
  bar to choose several files. A file with the same name is never overwritten; it is named
  `name-2.jpg`, `name-3.jpg` and so on automatically. New photographs appear at the end of the list
  at once, and are written to the JSONC only after `保存` is clicked.
- Drag the handle in the vertical list to change the order, or use `↑` and `↓`.
- The thin dividers in the column header can be dragged to set the widths of the photograph, the
  filename, and the Chinese and English summaries. Project and Collection each remember their own
  column widths. Double-click a divider to restore that column's default width.
- Chinese and English titles and descriptions in the overview can be edited in place with a
  double-click. When the mouse enters a language summary, a quiet inline hint appears beside the
  language label, without a floating bubble that covers the content. Enter submits a title,
  Command/Ctrl-Enter submits a description, Escape cancels, and leaving the input also submits.
  Location and capture time are still edited in the details.
- Choose the Cover in the list.
- The `显示` (Show) switch on each row controls whether the photograph appears on the website.
  Switched off, the row stays in place and turns grey. The number column counts only the photographs
  that are shown, so those numbers are the actual order on the website.
- Hiding only adds `hidden` to the entry in the JSONC. The description, capture time and position
  are all kept, and switching it back on restores everything. To remove a photograph permanently,
  delete the image file itself.
- A hidden photograph can still be the Cover. It then appears as the entrance cover but not in the
  Gallery sequence.
- To delete completely, open the photograph's details, expand `文件操作` (File actions) at the bottom of
  the form, and use `彻底删除照片` (Delete the photograph completely). It deletes the image file itself
  and removes the entry from the JSONC. The editor's undo cannot restore it; a file already
  committed to git can be recovered with `git checkout`. The deletion is written together with any
  unsaved changes, and is refused in two cases: the photograph is the current Cover, or the Gallery
  would have no photograph left to show. To hide it only for now, use the `显示` switch.
- Click a thumbnail or filename to open the photograph's details from the right. The top shows the
  number, filename, previous / next and close in one line. On the left the photograph is previewed
  whole on a light grey surface; on the right the capture time, Chinese and English are side by
  side, and the common fields are visible on one screen at an ordinary desktop height. Irreversible
  file actions are collapsed by default and do not take up the bottom for long.
- `上一张 / 下一张` (Previous / Next) at the top move between photographs without covering the picture.
  When the keyboard focus is not in an input, `←` / `→` work too.
- Capture time, and the title, description and location in Chinese and English, can be filled in.
  The date, the time and the UTC offset stay on one line.
- The date of the capture time is inferred by default from the `YYYYMMDD` at the start of the
  filename. Once one part is typed, the blank ones use their default values; a photograph whose date
  is left blank keeps none.
- The time zone accepts `+8`, `-5`, `+10:30` or `Z`, and is converted to ISO 8601 on saving.
- When reading `capturedAt`, omitted seconds are filled in as `00`. If a `capturedAt` cannot be
  recognised at all, the editor locks the time fields and shows a message. The value is kept as it
  is on saving, and has to be corrected by hand in the JSONC and loaded again.
- `保存` writes directly to the matching `gallery.jsonc`.

The gallery.jsonc panel on the right is read-only and shows this Gallery's file as it currently is
on disk. Like the other sidebars it collapses with the handle on its rail. `展开 gallery.jsonc` on the
right of the info bar is another entrance to the same switch, and the two always show the same
state. It is collapsed by default, and its state is remembered. When there are unsaved changes, the
panel notes that it shows the old content on disk. The panel is for checking; the actual editing is
done in the list on the left, and rewriting by hand belongs in the `设置` workspace.

Opening a Collection or Project never changes its file. If the JSONC names images that are not in
the image directory, the editor lists them and leaves them out of the photograph list, and shows the
first photograph that exists when the Cover is one of them. Saving, or deleting a photograph,
removes those entries together with their descriptions and capture times, and asks first. A
`gallery.jsonc` that is not valid JSON is not opened at all; fix it in the `设置` workspace.

## Writing

After switching to Writing, choose an existing entry in the left list or click `新建` below it. When
creating one, enter a slug containing only lowercase English, numbers and hyphens, for example:

```text
notes-on-light
```

Writing keeps a four-column desktop layout: content list, metadata, Markdown, and photographs or
reusable blocks. It is the densest workspace in the Editor, so the body stays the white main working
surface and the other columns have a warm grey background. The selected entry is filled with dark
charcoal and has white text, so that it is found quickly even in a long list. State, help and
internal field names stay light. The tab bar, form rows, list rows and bottom status bar keep a
compact rhythm, so that one 1440 × 900 screen shows more entries and text without losing any editing
ability.

The editor creates:

```text
content/writing/YYMMDD-notes-on-light/
├── index.md
├── en.md
├── zh.md
└── images/
```

`index.md` states `urlSlug: auto` explicitly. The public address is the directory name without its
date prefix, so renaming the directory changes the URL. Replace `auto` with a fixed value only when
the public address has to be fixed. A field that is present but empty makes the build fail.

- The four tabs at the top of the left column divide Writing into boxes: `所有` (All), `已发布`
  (Published), `草稿箱` (Drafts) and `归档箱` (Archived). `draft` and `archived` are two independent
  fields, and an entry with both set counts as a draft, because that is the switch deciding whether
  the page exists. The last three boxes therefore never overlap and together make up `所有`. In `所有`,
  drafts and archived entries show their state below the name. When the box changes, the current
  entry stays if it belongs to the new box; otherwise the first entry of that box is opened. The
  choice is remembered. Journal has neither field, so it shows no such tabs, and its left column has
  only the filter box and the list.
- `中文 / English` switches between editing `zh.md` and `en.md`.
- Each language file of a Writing explicitly contains `date: none` and `link: none`. A separate
  writing time uses an ISO 8601 time with a UTC offset, and a source uses a complete HTTP(S) URL.
  Each language file also contains `createdAt: none`, which inherits in the same way as link: the
  language's value first, otherwise createdAt from the global settings. When the language's date is
  none, the effective createdAt is used; if there is neither, the build fails. The build also fails
  when a language file is missing any of these three fields.
- When a field with a template default is changed away from it, a light `恢复默认` (Restore default)
  action appears on the right of the field's title row and writes back a default such as `auto`,
  `default`, `none` or `classic` in one click. It no longer takes a narrow column of its own on the
  left of the form, and is not mixed up with the help button. It does not appear when the value
  already equals the default, and fields without a default, such as the title and publication time,
  never have it.
- The form marks `有未保存的修改` (unsaved changes) only when the file content really changed. Passing
  through a field without changing it is not an edit, and an empty optional field does not add
  `none` for a key that was never declared: a line that is not in the file does not appear because
  someone looked at the form.
- The `中文` and `English` views also have a form on the left, which edits the frontmatter of that
  language file: title, description, writing time, creation time, cover, author, source link and
  provenance. It uses the same controls as the `全局设置` form. The only difference is that leaving an
  optional field empty here means "inherit from `index.md`", and saving writes back `none` rather
  than really clearing it. Times are filled in with a set of separate boxes for year, month, day,
  hour, minute and second; clearing them all means inherit.
- The language form changes only the frontmatter and does not touch a word of the body. A line in
  the body with the same name as a field is not mistaken for the field. A title or description
  containing a colon is quoted automatically, to avoid writing a line YAML cannot read.
- The `全局设置` view edits `index.md`; see the section below.
- The Tags area scans the site configuration and the Markdown and JSONC in `content/`, and collects
  the tags already used in Writing, Journal, Project and elsewhere. By default it shows only the
  selected tags and an input. `浏览已有标签` (Browse existing tags) expands on demand, with a search, the
  number available, and a scrolling list of fixed height, so a growing tag library does not stretch
  the form without limit. Clicking an existing tag avoids spelling differences, and new tags can be
  typed as well. Chinese or English commas add several tags at once.
- `保存` saves all three Markdown files together.
- `复用块` to the right of a Writing's body can insert `center` and `spacer` directly. Both share the
  `height` parameter: `center` uses it for the minimum height of the centred text area, `spacer` for
  the height of the blank space.

### Previewing drafts

A draft generates no page, so for a draft the bottom info bar has an extra `草稿预览 ↗` (Draft preview),
in the same place as `打开页面 ↗` for published content. It opens `/writing/preview/<urlSlug>/` in a new
tab (`/zh/writing/preview/<urlSlug>/` in Chinese) and renders the draft in the website's real
layout, following the current language tab.

The route exists only under `astro dev`. The page's `getStaticPaths` returns an empty array during a
build, so there is no `preview/` in `dist/`, and previewing cannot leak a draft to the live site.
The preview reads the files on disk and does not show unsaved changes; click `保存` first, then reload
the preview.

### Saving to the WeChat Official Account draft box

`微信草稿` in the Writing toolbar appears only in the local Editor. After opening it, Chinese or English
must be chosen explicitly; the editor does not pick a version for you.

First click `离线检查` (Offline check). The check uses the content currently visible in the editor,
including changes not yet saved to Markdown, and validates the title, digest, body images and cover.
Once it passes, `打开本地预览` (Open local preview) shows the converted WeChat article in a temporary tab.
That page uploads nothing. `上传至微信草稿箱` (Upload to the WeChat draft box) is enabled only after the
check passes, and the check must be run again when the body or language changes. There is one more
confirmation before the upload, and on success the `media_id` returned by WeChat is shown.

This feature calls only the material and draft creation interfaces of the WeChat Official Account,
never the publishing or broadcasting ones. `.env` is read only by the local Node service, and the
AppSecret is never sent to the Editor's browser page. Configuration and the command-line alternative
are in [`doc/wechat-drafts.md`](../../doc/wechat-drafts.md).

After the Editor's server code is updated, a `mise run content:edit` process that is already running
does not load the new endpoints by itself. Stop it with `Ctrl+C` in its terminal, run `pnpm
content:edit` again, and reload the browser page.
The texts in `locales/zh.json` are read when the service starts, so a change there needs the same.

### Log

A request that is refused, and a git or file error, is explained in the page and is not logged. An
error nobody foresaw is shown in the page too, and also leaves one line of JSON on the standard
error of the Editor's process: the endpoint, the type of the error, the code of its cause (such as
`ENOTFOUND` without a network) and where in the code it happened, when Node says so: a failed network
request has no place. The text of the error, the query and the request body are never logged. The page writes its own records to the browser console.

`EDITOR_LOG_LEVEL` sets the lowest level recorded by both: `debug`, `info` (the default), `warn` or
`error`.

## Journal

Journal is edited in the same way as Writing. `新建` needs no slug, and the directory name is
generated from the current date and time in the site's time zone (`site.timezone`):

```text
content/journal/YYYY/YYMMDD-HHMM/
├── index.md
├── en.md
├── zh.md
└── images/
```

By default Journal shows `zh.md` and `en.md` side by side, so a record and its translation can be
compared directly. On a narrow screen the two columns are stacked. Only two entrances remain above
the body: `双语正文`, and `条目设置` on the right. The shared date, tags, image list and external link are
still in `index.md`; click `条目设置` to edit them, so they are not mixed into everyday switching
between bodies.

## The global settings view

`全局设置` edits the language-independent fields in `index.md`. The view has three columns: the
filenames in this bundle's `images/` on the left, the form in the middle, and the source file on the
right.

The form and the source file are two views of the same content. A change in the form is written into
the source on the right at once, and an edit in the source is reflected in the form at once, so
either can be used. The left column shows filenames, which helps when adding or removing images by
hand in the source.

By default the form shows only field names and controls. Help text is kept in the small `i` after
the field name; click to expand it and click again to collapse it. The whole form can then be seen
on one screen, without scrolling far for one switch.

The form changes only the line of its field, or the field's list items. Everything else, including
the explanatory comments from the template, is kept as it is. New templates list the configuration
explicitly: `auto` for derived values, `default` for a cover that is not specified, `none` for an
external link that explicitly does not exist, `[]` for an empty list, `false` for booleans, and
`classic` for the ordinary Writing layout. Clearing the public address or choosing automatic Journal
images writes back `auto`, clearing the cover writes back `default`, and clearing the external link
writes back `none`. These fields are required, and the build fails when one is missing.

Publication time and creation time are both filled in with a set of separate boxes for year, month,
day, hour, minute and second plus the UTC offset, in the same style. Creation time is optional, and
clearing all its boxes writes back `none`.

The fields of Writing are publication time, global creation time, `urlSlug`, cover, showing the
cover in the body, global source link, layout, draft, archive and tags. Showing the cover in the
body is `showCover`: switched off, the cover is still used for the article list, home page and
social previews, but a classic article page no longer opens with it, and the image sequence of a
photoessay is not affected. `classic` is the ordinary article layout, and `photoessay` is the layout
with images on the left and text on the right that reads all the photographs in `images/`
automatically. When a language file's `link` is `none` it inherits the global source, and its own
URL overrides the global source. The fields of Journal are publication time, images, external link
and tags.

Draft and archive are different. A draft generates no page. Archiving keeps the page and its link
but no longer lists it anywhere except `/writing/archive/`.

`images` has three states, listed separately in the interface because their effects are completely
different:

```text
自动 (automatic)     images: auto        Shows every image in images/, sorted by filename
不显示 (not shown)   images: []          Shows none, even if the directory contains images
手动 (manual)        images: [list]      Shows only the listed images, in the listed order
```

## Opening the matching page

The file being written is on the left of the path row, and `打开页面 ↗` on the right opens this
content's place on the website in a new tab:

```text
Collection   /collection/<urlSlug or directory name>/
Project      /projects/mock-project/gallery/
Writing      /writing/<urlSlug or directory name without the date prefix>/
Journal      /journal/<year>/#<year>/<entry directory name>
```

The link is resolved by the site's own rules, so it follows a change of `urlSlug`. When a Writing is
a draft, no link is shown. A hint says instead that it is a draft and that no page has been
generated yet, because there really is no page then.

## Templates

The `模板` workspace edits the six Markdown files copied when a new Writing or Journal is created. The
left column groups them by Writing and Journal, and within each group `共享设置 / 中文版本 / English 版本`
(shared settings / Chinese version / English version) says what each file is for. `index.md`,
`zh.md` and `en.md` remain as light-coloured file information, so filenames no longer carry all the
navigation.

The source on the right is the main editing surface of this workspace. Above it, the content type,
purpose and target file of the current template are always shown, for example `新建 Writing →
index.md` (new Writing → index.md). This context updates when the template changes, while the editor
itself does not move. The left column can be collapsed to give templates with long lines the full
width.

A template change first stays in the browser's buffer, and the bottom info bar shows the current
path and the unsaved state. Only `保存` in the top bar writes to `templates/`. When there are unsaved
changes, switching the template or workspace first asks whether to discard them.

## Settings

### Home page

The site configuration opens with the home page: choose photography or blog. The form then shows the settings of
that home page and of the published sections. Those of another home page or of a closed section are put away, with
a line that names them. They stay in the file, a search finds them, and one with a mistake is always shown.

The blog lists the articles. While it is chosen, the switch of Writing is locked. When Writing is off, the button
below the blog publishes it and changes the home page in one step. Nothing else changes a switch, and nothing is
written before Save. What is wrong with a setting is shown beside it.

### Author's job and logo

The group `site` always shows the job of the author and the logo in the header, also when the file has neither yet.
A box that is emptied takes the setting out of the file. The picture has to be in the site's `public/` directory
first; the Editor does not upload it, and refuses to save the path of a file that is not there.

### Published sections

Open the site configuration and expand Sections and order. A switch controls whether
the section has pages in both languages. Use the arrows to order enabled sections in the menu and
on the blog home page. Disabled sections remain below them. Enabling one puts it last. All projects
move together. Saving changes only the configuration. The photographs, entries and drafts remain
editable even when their public links and previews are unavailable.

The source shows the ordered `publish` array. Without the field, every section is available in
the default order. An empty list closes every section. The editor checks the whole site configuration
before saving, by the rules of the build, and names the first setting that is wrong. The Editor checks the saved configuration and the current server when
you enter a workspace or refocus the tab. A disabled workspace keeps its files but loses the
link to the public page. The Editor refuses to save the blog home page
while Writing is off, also when the source was edited by hand. A section published since the server
started says that it waits for a restart. When the editor asks for a restart, restart the development server.
Returning to the open tab refreshes its links without discarding edits. Rebuild to update the public
output.

### Files and form

The `设置` workspace views and edits configuration files directly. The left column is grouped by site,
About, projects and books, and Gallery. Each entry shows a readable name first and then the actual
filename. The filter at the top narrows the list by name, group, path or filename. It contains:

```text
content/site.config.jsonc
content/about/about.zh.json
content/about/about.en.json
content/projects/<project>/project.jsonc
content/projects/<project>/volumes/<volume>/book.<language>.json
content/collection/<collection>/gallery.jsonc
content/projects/<project>/gallery.jsonc
```

The file list on the left and the form in the middle are the main parts of this workspace. The
source file on the right can be hidden, and is hidden by default. Click `显示源码` to open it for
checking word by word or editing by hand. Once open it behaves like `gallery.jsonc` in the
Collection workspace: drag the divider to change the width, double-click to restore the default, and
the width is remembered. The file list can still be collapsed.

When one of these files is not valid JSON, the Editor still starts, reads what it can, and names the
file in a bar below the header in every workspace. Repair it here: the bar goes away once every file
is valid. A repaired `project.jsonc` gives the project names and the list of books the next time the
workspace is entered, and so does a new Collection or project: no restart is needed.

The form is generated directly from the file's own structure and depends on no schema. The outermost
level is no longer shown as a meaningless "object", but as a table of contents by theme, such as
site information, visitor statistics and contact details. Known fields show a Chinese name, with the
internal key name moved aside as a reference. Field explanations are in the `?` after the name and
appear on mouse hover or keyboard focus. The search at the top filters by Chinese name, internal key
name or current value, and expands the matching path automatically. An object in an array is titled
by service name, account name, title or filename first, and shows `第 N 项` (item N) only when nothing
in it can be recognised.

Objects and lists are still expandable groups. Every other value has one control: a boolean is a
switch with state text, a number is a number box, and long text, such as an About paragraph, is a
multi-line box that can be made taller.

The buttons of a row follow the line with the field name, or the group title for a group, rather
than floating to the right of the whole entry. A field has its name and explanation on the left and
its control on the right, and the button reads `删除` (Delete) rather than `×`: without these values
the website fails to build, and a bare cross does not say what it deletes. The buttons appear only
when the mouse is over the row. List items can also be moved up and down, and `添加一项 / 添加字段` (Add an
item / Add a field) below a group adds a new one. A new list item copies its structure from one
already in the same list and then clears the values, so adding to the contact details gives a
contact detail, not an empty string. Apart from site information, top-level groups are collapsed by
default, and `全部收起 / 全部展开` (Collapse all / Expand all) is at the top.

Each change in the form rewrites only its own value. Comments, key order and indentation are kept as
they are, which is the same idea as the `全局设置` form changing frontmatter. A change first lands in
the editing buffer and the source file on the right follows at once, but it is written to disk only
when `保存` is clicked. Editing the source directly works in the other direction: when the input loses
focus, the form reads the text again and catches up.

Before saving, the file is checked to see whether it parses. If it does not, **nothing is written**,
and the line number of the error is shown. A broken configuration file fails the build of the whole
website, so the check is necessary. While the source is not valid JSON, the form also refuses
changes; fix it in the source column first.

The form is generated by the editor service after parsing the file, so after changing the editor's
code the development server has to be restarted (`astro dev stop`, then start it again). An old
process that is still running cannot read the structure, and the form says so directly.

A Gallery's `gallery.jsonc` can also be opened here as a source form. For everyday changes to
photographs, order and Cover, the Collection or Project workspace is still the first choice.

## Deleting a Writing or Journal directory

The orange `删` (Delete) to the right of `新建` and `重命名` below the list deletes the whole selected
bundle: `index.md`, `en.md`, `zh.md`, `images/` and the directory itself. It is the smallest of the
three buttons because this step cannot be undone.

A click opens a confirmation that lists the directory name to delete and how many photographs it
contains, and nothing happens until it is confirmed. The editor's undo cannot restore a deletion.
Files already committed to git can be recovered with `git checkout`; untracked files cannot be
recovered. After the deletion, the next entry in the list is opened automatically.

## Renaming a Writing or Journal directory

With an entry selected, click `重命名` below the list to change the bundle's directory name. A Journal
entry can also be moved to another year's directory. The whole directory moves together with
`images/`, and a missing year directory is created automatically.

The directory name must match the format of the creation scripts, or it is refused:

```text
Writing   YYMMDD-name          for example 250707-湖边的下午
Journal   YYYY/YYMMDD-HHMM     for example 2026/260822-0131
```

A Writing's public address comes from `urlSlug` in `index.md`, written as `auto` on creation. With
`auto` the address is the directory name without its date prefix, so **renaming the directory
changes the URL** and breaks old links. A fixed `urlSlug` keeps the address through a rename. The
message after renaming says which case applies. The order and yearly archive of Journal read only
`date` in `index.md`, never the directory name, so moving a Journal entry to another year's
directory does not change the year it is archived under on the website. To change both, edit `date`
as well.

If the target directory already exists, it is not overwritten and an error is shown. If there are
unsaved Markdown changes, the editor asks first, and confirming discards them.

## Uploading and inserting images

The `照片` tab in the right column of Writing and Journal shows thumbnails of the bundle's `images/`.
The line below the filename has the file size and pixel dimensions; a narrow column keeps only the
file size, and the full text is shown on hover. The photograph lists of Collection and Project show
the same line below the filename.

- Click a thumbnail: only selects the photograph and does not change the Markdown.
- Drag from the right column to the editor: inserts the image Markdown where it is dropped.
- Drag a local image to the right column: uploads it to the bundle's `images/`.
- Drag a local image straight to the Chinese or English editor: uploads it and inserts the link.
- `添加照片` in the right column also chooses several files.

The inserted format is:

```md
![01](./images/01.jpg)
```

Blank lines are added before and after the link automatically. A file with the same name is never
overwritten; the new file is named `name-2.jpg`, `name-3.jpg` and so on.

## Saving and safety

- The page points out changes that are not saved yet.
- A file is replaced only once its new contents are completely written, so an interrupted save
  leaves a whole file, old or new. The three Markdown files of a bundle are all written first and
  then replaced one after another.
- If a file changed on disk after it was opened, for example in Obsidian or through a change of
  branch in a terminal, saving is refused and nothing is written. The edits stay in the editor: copy what should
  be kept, then load the entry again.
- Every editing view supports undo with `Command-Z` (macOS) or `Ctrl-Z` (Windows/Linux), and redo
  with `Command-Shift-Z` or `Ctrl-Shift-Z`. Undo covers text, photograph metadata, order and Cover.
- Switching the workspace or entry asks for confirmation first.
- Uploading an image writes it into the current bundle at once. Markdown and JSONC are written only
  when the matching save button is clicked.
- After saving, run `git status --short` to check the changes, then `mise run build` to verify the
  website.
