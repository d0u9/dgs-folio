# Site configuration guide

This document explains what belongs in the configuration files. They are JSONC, so line and block
comments are allowed. Keep the existing key names and `schemaVersion`, and fill in values as
described here. `schemaVersion` and, in `site`, `name`, `url`, `description` and `timezone` are required.

The build, the development server, the commands and the Editor check `content/site.config.jsonc` by the same
rules. A misspelled name or a value of the wrong kind is refused with the name of the setting. When the
development server does not start for that reason, `mise run content:edit` still opens the Editor to repair it.

## Site-wide configuration

File: `content/site.config.jsonc`

Each setting stands with what it belongs to:

```jsonc
{
  "schemaVersion": 1,
  "site": {},                  // name, address, time zone
  "analytics": {},             // visitor statistics
  "contact": {},               // contact details
  "publish": ["writing"],      // which sections have pages, in menu order
  "homepage": {
    "layout": "blog",          // which home page
    "blog": {}                 // the settings of that home page only
  },
  "sections": {
    "writing": {}              // the settings of one section, whichever home page there is
  }
}
```

`schemaVersion` is the number of this structure. It changes only when the structure does.

- `site.url`: the site's canonical origin, without a trailing slash. Canonical links, hreflang, Open
  Graph addresses and the sitemap are all generated from it, so a domain change is made only here.
- `site.name`: the full site name, used in page titles and for SEO.
- `site.wordmark`: the brand text in the navigation, in two parts so that each can be set on its
  own. Leave a single element to show only one part. When omitted, the navigation shows `site.name`.
- `site.author`: the author's own name, for search engines. When omitted, the first part of `site.wordmark` stands in.
- `site.jobTitle`: what the author does, such as `{ "en": "Engineer", "zh": "工程师" }`. Only search engines
  see it. Pages in a language that is left out say nothing about it.
- `site.logo`: a picture in the header. Without it the header shows only the name.
  - `src`: its path in the site's `public/` directory, such as `/logo.svg`. The build fails when the file is not
    there. The picture is shown 1.4rem high and at most 9rem wide.
  - `position`: `before`, the default, puts it to the left of the name, `after` to the right.
  - `showName`: `false` leaves the picture alone, for one that holds the name already.
- `site.description`: the default SEO description.
- `site.timezone`: the time zone of content dates.
- `publish`: the sections to publish, in menu order. See [Choosing sections](#choosing-sections).
- `homepage`: what the home page looks like. See [Choosing a home page](#choosing-a-home-page).
  - `layout`: `photography` or `blog`.
  - `description`: the bilingual meta description of the home page.
  - `blog.recentWriting`: how many articles the blog home page lists. Without it the page lists them all.
- `sections`: what belongs to one section, whichever home page the site has. Its settings are ignored while
  the section is not published.
  - `collection.featured`: the public slug of the Collection that stands for the section on the home page. By
    default that is the bundle's directory name; if the Collection sets `urlSlug`, use the `urlSlug`.
  - `journal.recentEntries`: how many entries the Journal front page shows. Without it the page shows them all.
  - `writing.showProvenance`: a switch each for `ai-translated`, `self-translated`, `reposted` and `adapted`. An
    article of a kind that is on carries a short note on its origin. Without the block every kind does.
  - `collection.description`, `writing.description`, `writing.archiveDescription` and `journal.description`: the
    bilingual meta description of a landing page. Every description falls back to `site.description`.
- `analytics`: visitor statistics. Every supported service is listed and off by default; this
  decides which are enabled. See [Site analytics](#site-analytics) below.
- `contact`: the contact details in the Contact area of the About page. Empty strings are not shown, and the
  whole block can be left out.

```jsonc
"contact": {
  "email": "hello@example.com",
  "contacts": [
    {
      "label": "Instagram",
      "icon": "instagram",
      "hidden": false,
      "text": "your-account",
      "href": "https://www.instagram.com/your-account/"
    }
  ]
}
```

Entries in `contacts` can be added, removed and reordered. `hidden: true` keeps an entry in the
configuration without showing it on the About page. The single-colour icons `instagram` and
`xiaohongshu` are supported; any other value shows a plain dot. The email address is rendered in
pieces and no `mailto:` is generated, which only lowers the chance of simple crawlers collecting it.

## Choosing sections

In the Editor, open Settings, select the site configuration, and open the group of published sections.
Use the switches to publish sections and the arrows to move them. Enabling a section again
puts it last. Save writes the list to the configuration file. Closing a section leaves the original
content editable. After changing which sections have routes, restart the development server and
return to the Editor. Until then a section just enabled stays out of the menu and the home page. Reordering alone keeps the same routes. The Editor rechecks its public
links when the tab regains focus.

To make the same change by hand, set `publish` in `content/site.config.jsonc`. For a site that leads with writing, followed by
projects and an About page, use this top-level field:

```json
"publish": ["writing", "projects", "about"]
```

Omitting the field publishes all five sections in this order: `projects`, `collection`, `writing`,
`journal`, `about`. Use each name at most once. The projects share one position in the menu and
keep their own order within it. An empty array leaves the home page with the
site name and description.

The order does not change the [photography home page](#choosing-a-home-page), which leaves out a section
that is closed. An explicitly named gallery must exist when Collection is on. Without a slug, the first gallery
in the Collection index is used. When Collection is off, the setting is ignored.

Restart the development server after editing the list. Rebuild and publish the new output to apply
it in both languages. Omitted sections have no generated pages, sitemap entries or related entries
on project pages. Shared tags draw only from enabled sections and disappear when both Writing and
Journal are off. Source files stay in the site's content directory. Check links you wrote by hand
in the remaining pages before publishing.

## Choosing a home page

In the Editor, open Settings, select the site configuration, choose the home page at the top and save. It can also
publish Writing for a blog. By hand, set `homepage.layout` in `content/site.config.jsonc`. It decides what the home
page looks like, in both languages:

- `photography`, the default, leads with the featured Collection as one large photograph, and has the
  first visible project and the latest Journal entry beside it. When a section is closed or empty, the next of the
  three takes its place. A site with none of them shows the sections it has.
- `blog` opens with the site's name and `homepage.description`, then lists the articles with their summary, tags
  and date. Below them stands one line for each other section, in the order of `publish`. It shows no
  photographs. It needs `writing` in `publish`; without it the configuration is refused.

```json
"homepage": {
  "layout": "blog",
  "blog": { "recentWriting": 10 }
}
```

The settings of one home page stand below its name, so they stay in the file while another is chosen. Changing
`layout` never changes which articles are published. `recentWriting` decides whether the articles have a second
list:

| | Without `recentWriting` | With `recentWriting` |
| --- | --- | --- |
| Articles, their tags and the archive | published | published |
| A page with the full list, `/writing/` | none | yes, without an entry in the menu |
| The home page lists | every article, and links to the archive | the latest `recentWriting`, and links to `/writing/` |
| The way back from an article | the home page | `/writing/` |

The menu of a blog never names Writing: its home page is the way to the articles. Drafts and archived articles are
not listed.

## Share previews and indexing

Every page automatically gets a canonical link, an English/Chinese `hreflang` pair, and Open Graph
and Twitter card tags. They all come from `src/components/SiteMeta.astro`. Book pages build their
own `<html>` and share the same component, so the two cannot drift apart.

The share preview image is a photograph from the page itself. Writing uses its cover, or the first
photograph for a photoessay without one. The photography home page uses its lead photograph when present; the blog home page has none. Collection uses its cover, project
pages and galleries use the project cover, and a book uses the first photograph in it. Lists, tag
pages and About have no single representative photograph, so they carry no preview image.

`sitemap-index.xml` is generated by `@astrojs/sitemap` and includes the language pairs. Pages marked
`noindex`, currently the Writing archive, are excluded. When the domain changes, the Sitemap address
in `public/robots.txt` has to change with it.

## Site analytics

File: the `analytics` block of `content/site.config.jsonc`. The scripts are output by
`src/components/SiteAnalytics.astro` and injected through `SiteMeta.astro` like the share preview
tags, so ordinary pages and book pages both carry them.

Every supported service is already listed in `providers`, all off by default. To enable one, change
its `enabled` to `true` and fill in `siteId`. Several can be enabled at once; Google Analytics
together with CNZZ is a common setup. With all of them off, the site loads no third-party script.

```jsonc
"analytics": {
  "providers": [
    { "enabled": true, "provider": "google", "siteId": "G-XXXXXXXXXX" },
    { "enabled": true, "provider": "cnzz", "siteId": "1234567890", "scriptUrl": "" },
    { "enabled": false, "provider": "baidu", "siteId": "" }
  ],
  "enabledInDev": false
}
```

The fields of each entry:

- `enabled`: whether it is on. Omitted counts as on, so a hand-written entry works without the
  field.
- `provider`: `google` (GA4), `baidu` (Baidu Tongji), `cnzz` (Umeng CNZZ), `plausible`, `umami`,
  `cloudflare` (Web Analytics), and `custom` for any other service.
- `siteId`: the identifier the service gives you. For Google, the measurement id starting with `G-`;
  for Baidu, the hash after `hm.js?` in the tracking code; for CNZZ, the site id; for Plausible, the
  registered domain; for Umami, the website id; for Cloudflare, the beacon token. `custom` does not
  use this field.
- `scriptUrl`: replaces the script address; empty means the default. Use it for a self-hosted
  install (Plausible, Umami) or when the service assigned your account another host (CNZZ's `s4`,
  `s11`, `s19` and so on). With `provider: "custom"` it holds the full script address and is
  required.
- `attributes`: for `custom` only, extra attributes written on the `<script>` tag, such as `{
  "data-website-id": "..." }`.

Two notes about particular services:

- **Google**: when `scriptUrl` points at server-side tagging (sGTM) or your own proxy, the
  measurement id is appended as `?id=` automatically, unless the address already contains `id=`.
- **Cloudflare**: this outputs the manual beacon. If the domain is already proxied by Cloudflare and
  automatic Web Analytics injection is on in the dashboard, do not enable it here as well, or every
  visit is counted twice.

`enabledInDev` controls whether the enabled scripts also load during `astro dev`. It is off by
default, so local browsing is not counted. Turn it on temporarily, only to confirm that a script
really sends its requests.

An entry that is enabled but has no identifier is not output at all, rather than going live with an
empty value. The component also writes the initialisation snippets for Baidu and Google (`_hmt`,
`gtag`). CNZZ requests directly the address that the official code passes to `document.write`: the
statistics are the same, but it does not block rendering and shows no statistics icon.

## About page

Files:

```text
content/about/about.en.json
content/about/about.zh.json
```

The two files manage the English and the Chinese content. `profile.paragraphs` is the array of
introductory paragraphs, which can be added to or shortened. `details` is a list of key-value
information that can be freely extended and reordered; set it to `[]` to hide that area.

```json
"details": [
  { "key": "Based in", "value": "Fictional City" },
  { "key": "Contact", "value": "hello@example.com" }
]
```

`contactLabel` is the heading of the site-wide contact area. The contact details themselves always
stay in `site.config.jsonc`, so that links are not maintained twice in the English and Chinese About
files.

## Writing

Each Writing is a bundle under `content/writing/<date>-<slug>/`. Shared metadata goes in `index.md`,
and the English and Chinese bodies go in `en.md` and `zh.md`. The public address is by default the
directory name without its date prefix. Setting the optional `urlSlug` in `index.md` keeps the
address from following the directory name. Create one with:

```sh
mise run new:writing <slug>
```

`draft` and `archived` in `index.md` control visibility. `draft: true` generates no page at all.
`archived: true` keeps the page and its URL but removes the piece from every list except
`/writing/archive/`.

For content, images and the reusable Writing blocks in detail, see
[`content-publishing.md`](content-publishing.md).

## Collection and projects

A Collection's title, introduction, photographs and order are all maintained in its own content
bundle. The public address is by default the bundle's directory name. Setting the optional `urlSlug`
in `index.md` keeps the address from following the directory name.

There is no limit on the number of projects: every directory under `content/projects/` is a project,
and the navigation, the home page entrances and all routes are generated from them. A project looks
like this:

```text
content/projects/<project>/project.jsonc          Project configuration
content/projects/<project>/gallery.jsonc          Gallery order and captions
content/projects/<project>/gallery/               Gallery photographs
content/projects/<project>/volumes/<volume>/book.en.json
content/projects/<project>/volumes/<volume>/book.zh.json
content/projects/<project>/volumes/<volume>/gallery/  Photographs inside the book
```

`project.jsonc` manages:

- `title` and `description`: the project's name and its bilingual description.
- `urlSlug`: the public address `/projects/<urlSlug>/`; the directory name when omitted.
- `navLabel`: the name shown in the navigation; `title` when omitted.
- `order` and `hidden`: the position in the navigation, and hiding from the navigation while keeping
  the pages.
- `tags`: the default tags for the two lists below.
- `writing.tags`: which Writing the project page lists.
- `journal.tags` and `journal.recentEntries`: which Journal entries the project page lists, and how
  many.
- `volumes`: the `slug` (address segment) and `label` (volume number printed on the book) of each
  volume, in reading order.

`gallery.jsonc` manages the order of the gallery photographs, their ISO 8601 capture times, and the
bilingual descriptions and locations. The `gallery/` directory beside it holds the photographs. Each
page of a book is described in `book.<language>.json`, where `src` names a file in the same volume's
`gallery/`.

## Dates and how they are shown

Dates are always stored as ISO 8601 with a UTC offset, such as `2026-08-19T01:21:00+10:00`. The site
shows them in the time zone of the visitor's browser. Journal and Writing show the date with hours
and minutes; Collection and Project show only the date.

## The website's own words

Navigation, buttons, labels and notes are not in `content/`. They are in `src/locales/en.json` and
`src/locales/zh.json`, one file per language, under the same keys. Change the text and leave the key
and any `{placeholder}` as they are. An English text that depends on a number has two forms, `one`
and `other`. The sample text of the style guide is in the two `style-guide` files beside them.

These files belong to the website's framework, so commit them apart from `content/`.

## Random covers

The home page, the Collection index and the project entrances pick a random photograph from their
gallery each time the page is opened, from images already optimised by the build. The choice is made
by a small shared inline script, and no separate JS file is loaded.
