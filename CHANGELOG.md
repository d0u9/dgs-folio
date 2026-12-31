# Changelog

What a site has to change after an update, newest first. Updates that need nothing from a site are not
listed; the commit messages say what they changed.

## The site says what its author does

Search engines were told that the author of every site is a photographer. Now a site says so itself, and one that
does not says nothing. To keep what was there, add this to `site` in `content/site.config.jsonc`, or fill it in on
the settings page of the Editor:

```jsonc
"jobTitle": { "en": "Photographer", "zh": "摄影师" }
```

`site.logo` puts a picture into the header. Without it the header stays as it is. See
[Site-wide configuration](doc/configuration.md#site-wide-configuration).

## Interactive examples know the language of the essay

The frame of `::demo` opens `index.html?lang=en` or `index.html?lang=zh`. Only an example that reads
`location.search` itself has to expect the new value. See
[Interactive examples](doc/content-publishing.md#interactive-examples).

## Writing can hold interactive examples

`::demo[Caption]{src="name" height="420px"}` shows an example from the `demos/` directory of the bundle. A
site that uses one with modules or `fetch` adds `public/_headers`, or the same setting of its host. See
[Interactive examples](doc/content-publishing.md#interactive-examples).
