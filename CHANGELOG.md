# Changelog

What a site has to change after an update, newest first. Updates that need nothing from a site are not
listed; the commit messages say what they changed.

## The site configuration is checked as a whole

`content/site.config.jsonc` is refused when it holds a setting the framework does not know, or a value of the
wrong kind. Such a setting had no effect before. The error names each one: correct the spelling, or remove it.

## Writing can hold interactive examples

`::demo[Caption]{src="name" height="420px"}` shows an example from the `demos/` directory of the bundle. A
site that uses one with modules or `fetch` adds `public/_headers`, or the same setting of its host. See
[Interactive examples](doc/content-publishing.md#interactive-examples).
