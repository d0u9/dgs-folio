# Journal publishing template

## Recommended: create a bundle with one command

From the root of the site:

```sh
mise run new:journal
```

The command uses the current date and time in the configured site time zone as the bundle identifier.
It also writes the date and time to the `date` field in `index.md`. Journal pages
are sorted by this YAML value, so you can edit it later to reposition an entry.
A value containing only a date is treated as midnight (`T00:00:00`).
The time zone is read from `content/site.config.jsonc`; the generated timestamp includes
the correct UTC offset for that date, including daylight-saving changes.

```yaml
date: 2026-08-18T17:35:00+10:00
```

```sh
mise run new:journal
```

Example output:

```text
content/journal/2026/260818-1735/
├── index.md
├── en.md
├── zh.md
└── images/
```

For a backdated entry, provide an explicit timestamp:

```sh
mise run new:journal 260818-1735
```

Show the built-in instructions at any time:

```sh
mise run new:journal --help
```

The script requires Node and the installed dependencies.

## Manual method

1. Create `content/journal/<year>/<YYMMDD>-<HHMM>/images/`.
2. Copy `templates/journal/index.md`, `en.md`, and `zh.md` into the new bundle.
3. Change the `date` field in `index.md`, then write each language's optional
   `title` frontmatter, its `provenance` value, and the body in `en.md` and
   `zh.md`.
4. Put photographs in `images/`. They are included automatically in filename order.
5. Leave unused options at their visible defaults (`tags: []`, `images: auto`,
   and `link: none`).
6. Commit and push. Remote CI is responsible for the production build.

With `images: auto`, every supported image in the bundle's `images/`
directory is included automatically and sorted alphabetically by filename.
The `images` field is required. Supported formats are
AVIF, GIF, JPEG, PNG, and WebP.

List paths explicitly only when you want to choose a subset or control the
display order. For example, given `images/test1.jpg` and `images/test2.jpg`:

```yaml
images:
  - ./images/test1.jpg
  - ./images/test2.jpg
```

Use an explicit empty list to show no images even when the folder contains
image files:

```yaml
images: []
```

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

Do not copy this `README.md` into `content/journal/`; Astro would treat it
as another content entry.

Example destination:

```text
content/journal/2026/260818-1735/
├── index.md
├── en.md
├── zh.md
└── images/
    ├── 01.jpg
    └── 02.jpg
```
