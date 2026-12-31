# Changelog

What a site has to change after an update, newest first. Updates that need nothing from a site are not
listed; the commit messages say what they changed.

## The site configuration is checked as a whole

`content/site.config.jsonc` is refused when something in it is wrong, and the error names every setting to
correct:

- `schemaVersion` has to be 1, and `site` needs `name`, `url`, `description` and `timezone`.
- A setting the framework does not know was ignored before. Correct its spelling, or remove it.
- A value of the wrong kind, such as text where a number belongs, has to be corrected.

`mise run new:writing` and `mise run new:journal` refuse such a file too.

## Writing can hold interactive examples

`::demo[Caption]{src="name" height="420px"}` shows an example from the `demos/` directory of the bundle. A
site that uses one with modules or `fetch` adds `public/_headers`, or the same setting of its host. See
[Interactive examples](doc/content-publishing.md#interactive-examples).
