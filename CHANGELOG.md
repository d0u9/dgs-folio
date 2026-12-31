# Changelog

What a site has to change after an update, newest first. Updates that need nothing from a site are not
listed; the commit messages say what they changed.

## The site configuration has version 2

`content/site.config.jsonc` keeps each setting with what it belongs to. A file of version 1 is refused and left as
it is. `mise run content:edit` opens it in the Editor, where its source can be changed. Set `schemaVersion` to 2
and move:

| Version 1 | Version 2 |
| --- | --- |
| `homepage.featuredCollection` | `sections.collection.featured` |
| `journal.recentEntries` | `sections.journal.recentEntries` |
| `writing.showProvenance` | `sections.writing.showProvenance` |
| `sections.home` | `homepage.description` |
| `sections.collection` | `sections.collection.description` |
| `sections.writing` | `sections.writing.description` |
| `sections.writingArchive` | `sections.writing.archiveDescription` |
| `sections.journal` | `sections.journal.description` |

`publish` is new: it lists the sections to publish, in menu order. Without it all of them are published, as before.

The file is also checked as a whole, and the error names every setting to correct:

- `site` needs `name`, `url`, `description` and `timezone`.
- A setting the framework does not know was ignored before. Correct its spelling, or remove it.
- A value of the wrong kind, such as text where a number belongs, has to be corrected.

`mise run new:writing` and `mise run new:journal` refuse such a file too.

## Writing can hold interactive examples

`::demo[Caption]{src="name" height="420px"}` shows an example from the `demos/` directory of the bundle. A
site that uses one with modules or `fetch` adds `public/_headers`, or the same setting of its host. See
[Interactive examples](doc/content-publishing.md#interactive-examples).
