// The address of each kind of page. The website links with these, and the Editor, which has no
// content entries but knows the same slugs, points at the website with them too.
import { languagePrefix } from './language-path.mjs';

export const writingAddress = (slug, lang) => `${languagePrefix(lang)}/writing/${slug}/`;

/** Where a draft is shown while the development server runs. */
export const writingPreviewAddress = (slug, lang) => `${languagePrefix(lang)}/writing/preview/${slug}/`;

/** Every Journal entry stays on the page of its year; the section page holds only recent ones. */
export const journalYearAddress = (year, lang) => `${languagePrefix(lang)}/journal/${year}/`;
export const journalAddress = (id, year, lang) => `${journalYearAddress(year, lang)}#${id}`;

/** The slug a Collection or a project gets: the one it states, or else the name of its directory. */
export const slugOf = (urlSlug, directory) => urlSlug || directory;
export const collectionAddress = (slug, lang) => `${languagePrefix(lang)}/collection/${slug}/`;
export const projectAddress = (slug, lang) => `${languagePrefix(lang)}/projects/${slug}/`;
