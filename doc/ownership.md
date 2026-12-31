# Who owns what

The ownership table of [AGENTS.md](../AGENTS.md): look here before writing a helper, a loop or a type.
When a second caller needs something with no row, add the row and its owner in the same change, before
the code. A caller that needs a variant gives the owner a parameter; it does not work the fact out again.

Each "Use" cell names a file and, where it helps, what it exports. `scripts/source-rules.test.mjs` fails
when one of them no longer exists, so a row moves in the change that moves its owner.

## Reading content

| To | Use | Not |
| --- | --- | --- |
| say what the site's configuration may hold, or refuse one | `src/lib/site-schema.mjs` `parseSiteConfig` `siteProblems` `siteConfigFile` | a check, a type or the path of the file at the caller |
| read the site's configuration in `src/` | `src/lib/site-config.ts` | a second import of `content/site.config.jsonc` in `src/` |
| read the configuration before Astro loads pages and collections | `src/lib/build-config.mjs` `buildConfig` | independent configuration reads in the two entry points |
| decide which sections to publish, which have a listing page, which are in the menu, and in what order | `src/lib/navigation.mjs` `resolveNavigation` | separate switches for routes and links |
| read a JSONC file | `src/lib/jsonc.mjs` `parseJsonc` | removing the comments by hand |
| read or replace a field of frontmatter outside the collection schema | `src/lib/frontmatter.mjs` `frontmatterField` `frontmatterList` `replaceField` | a regular expression at the caller |
| list Collections, their photographs and routes | `src/lib/collection.ts` `getCollectionGallery` `getCollectionRoutes` | a glob in a page |
| list projects, their galleries and volumes | `src/lib/projects.ts` `projects` | a glob in a page |
| read, sort and route Journal entries | `src/lib/journal.ts` `getJournalImages` `sortJournalEntries` | sorting in a page |
| tell which essays are published, listed or archived, sort and route them | `src/lib/writing.ts` `isPublished` `isListed` `isArchived` `sortWriting` `getWritingRoutes` | combining `draft` and `archived` in a page |
| find the files beside a bundle's `index.md` in `src/` | `src/lib/bundle-directory.ts` `bundleDirectory` | the public address, which can differ |
| list the images of a directory in order | `src/lib/photo-files.mjs` `imagesIn` | filtering and sorting a glob |
| read the gallery.jsonc of a Collection, or refuse it | `src/lib/photo-files.mjs` `readCollectionGallery` | parsing it at the caller |
| type a language | `src/lib/locale.mjs` and the type it declares | the two codes written out |
| choose the translation of an essay and its cover | `src/lib/writing-translation.mjs` `resolveTranslation` | falling back in a page |

## Derived facts

| To | Use | Not |
| --- | --- | --- |
| get the entry of a section for a home page | `src/lib/home.ts` `homeFeatures` | a query of the section in a home page |
| link to the list of articles | `src/lib/writing.ts` `writingIndexHref` | `/writing/`, which a site with the blog home page can lack |
| choose the home page of a site | `src/components/home-layouts.ts` `HomePage` | a test of `homepage.layout` in a page |
| tell which kinds of text can carry a note on their origin | `src/lib/provenance.mjs` `notedProvenances` | a test for `original` |
| list the home pages a site can choose, with the settings of each and the section it needs | `src/lib/homepage.mjs` `homeLayouts` `homeLayoutNames` | the name of a home page in shared code |
| tell whether a setting has an effect with the chosen home page and the published sections | `src/lib/navigation.mjs` `resolveNavigation`, with uses(path) | comparing the home page or a section in the form |
| fill in the home page settings a site leaves out | `src/lib/homepage.mjs` `resolveHomepage` | a default at the caller |
| describe a landing page for search results | `src/lib/site-config.ts` `pageDescription` | reading a `description` in a page |
| say what the header shows as the logo, and where one can stand | `src/lib/site-logo.mjs` `resolveLogo` `logoPositions` | a default in the layout or the form |
| list the links in the main menu | `src/lib/navigation-links.ts` `navigationLinks` | a separate menu on a page |
| build the address of a page | `src/lib/page-address.mjs` | a path joined in a page or in the Editor |
| find the public name of an essay | `src/lib/writing-slug.mjs` `writingSlug` | the directory name |
| list the files of an example in Writing, or read what one is | `src/lib/writing-demos.mjs` `demoFiles` `readDemo` | reading `demos/` in a page |
| say what an example may do, or let its frame reach the development server | `src/lib/demo-server.mjs` `demoSandbox` `demoHeaders` `demosOnDevelopmentServer` | a `sandbox` or a header of its own |
| tell in a remark plugin whether a file is in Writing, its language, and the public name of its bundle | `src/lib/writing-bundle.mjs` `isInWriting` `textLanguage` `bundleSlug` | resolving `content/writing` again |
| make a page in both languages | `src/lib/language-routes.mjs` `inBothLanguages` | a second file below `src/pages/zh/` |
| find the address of the other language | `src/lib/language-path.mjs` `languagePaths` | adding or cutting `/zh` |
| decide which tags of an essay are public | `src/lib/published-tags.mjs` `publishedTags` | testing the prefix |
| count, sort, route and link tags | `src/lib/tags.ts` `getTagSummaries` `getTagRoutes` `tagHref` `tagSlug` | a query or a count in a page |
| show a date in a page | `src/components/LocalizedDate.astro` | a formatted string |
| write a date, or find the year it belongs to | `src/lib/date-format.mjs` `formatDate`; `src/lib/date.ts` `formatContentDate` `getContentYear` | `Intl` or `toLocaleDateString` in a page |
| work with a clock or an offset in a time zone | `src/lib/zoned-time.mjs` `timeAt` `timeFromClock` `isTimeZone` | the zone of the machine |
| list where a text can come from | `src/lib/provenance.mjs` `provenanceValues` | a second list |
| show a photograph | `src/components/Photo.astro` | `Image` with widths of its own |
| size a photograph, or name its `srcset` and `sizes` | `src/lib/images.ts` | `getImage` or `Math.min(image.width, ...)` at a call site |
| warm the photographs a reader opens next | `src/components/PhotoWarmup.astro` | `<link rel="prefetch">` |
| move through photographs by key or touch | `src/lib/gallery-navigation.mjs` `bindGalleryLinks` for photographs with pages of their own, `bindGalleryNavigation` within one page | listeners in a component |
| keep a page out of search engines and the sitemap | `src/components/SiteMeta.astro`, with noindex on the page | a list of addresses in the sitemap filter |
| describe a page to search engines | `src/lib/structured-data.ts` `buildStructuredData` | JSON-LD in a page |

## Interface

| To | Use | Not |
| --- | --- | --- |
| open a page with a heading | `src/layouts/EditorialPage.astro` | `SiteLayout`, a section and `PageHeading` put together again |
| lead back to the section above, under the header | `src/components/Toolbar.astro` | a navigation of its own |
| stand above a gallery | `src/components/GalleryToolbar.astro` | a toolbar with its own count and switch |
| set the text of an essay | `src/components/EssayBody.astro` | a second set of body styles |
| colour a text, a line or a surface | `src/styles/tokens.css` and its colour variables | a hexadecimal value in a page |
| describe a photograph | `src/components/PhotoCaption.astro` | the same parts made by a script |
| lead to the photograph before and after | `src/components/PhotoZones.astro` | two links in a gallery |
| say which photograph of how many is shown | `src/components/PhotoCounter.astro` | padding numbers in a gallery |
| switch the language of a page | `src/components/LanguageSwitch.astro` | a second pair of links |
| lead on from a list of articles, to the full list or the archive | `src/components/WritingListLink.astro` | a styled link below the list |
| head a section of a listing | `src/components/SectionHeading.astro` | a styled `h2` in a page |
| show a page of a book | `src/components/BookPage.astro` | the same markup per reader |
| send JSON from the Editor's page | `tools/gallery-editor/page/server.js` `post` | `fetch`, or the headers at the caller |
| upload photographs from the Editor's page | `tools/gallery-editor/page/upload.js` `imagesAmong` `uploadImages` | a loop in a workspace |
| hold what the Editor's page edits, with undo and its version | `tools/gallery-editor/page/draft.js` `Draft` | a history beside the content |
| drop an answer that something asked for later has overtaken | `tools/gallery-editor/page/latest.js` `Latest` | a counter in a workspace |
| offer a group of settings that a site does not have yet | `tools/gallery-editor/page/offered-settings.js` `offeredAt` `withOffered` | a form of its own |
| show what is wrong with a configuration beside its setting | `tools/gallery-editor/page/config-problems.js` `showProblems` `hasProblem` | a check of a value in the form |
| choose a file from a grouped list | `tools/gallery-editor/page/file-list.js` `FileChooser` | a select and a list per workspace |
| drag a handle, or a column to a remembered width | `tools/gallery-editor/page/resizer.js` `bindDrag` `bindResizer` | pointer listeners in a workspace |

## Texts

| To | Use | Not |
| --- | --- | --- |
| look up a text of the website | `src/lib/locale.mjs` `textsFor` | copy in a page |
| fill in the values of a catalog's text | `src/lib/texts.mjs` `textsFrom` | joining strings |
| look up a text of a command | `scripts/locale.mjs` `messages` `text` | copy in a script |

## Side effects

| To | Use | Not |
| --- | --- | --- |
| write, move or delete a file from the Editor or a script | `src/lib/file-store.mjs` `FileStore` | `node:fs` |
| tell whether a file changed since it was read | `src/lib/file-store.mjs` `versionOf` | comparing times |
| name and fill a new Writing or Journal bundle | `src/lib/new-bundle.mjs` `newBundle` | a template of its own |
| remove unused and repeated images from `dist/` | `scripts/optimize-dist.mjs` | another pass over the build |
| run git | `tools/gallery-editor/git.mjs` `createGit` | `child_process` |
| update from the remote or push to it from the Editor | `tools/gallery-editor/remote.mjs` `Remote` | a fetch, rebase or push without its refusals |
| refuse a request of the Editor | `tools/gallery-editor/errors.mjs` `EditorError` | a status and a sentence at the call site |
| print a command's result or final error | `scripts/output.mjs` `print` `printFailure` | `console` |
| write a diagnostic of the Editor | `tools/gallery-editor/log.mjs` `createLog` | `console` |
| turn an essay into a WeChat draft | `scripts/wechat-draft.mjs` `checkWechatDraft` `saveWechatDraft` | calling the package from elsewhere |
