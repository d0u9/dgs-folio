// The address of each kind of page. The website links with these, and the Editor, which has no
// content entries but knows the same slugs, points at the website with them too.
import { languagePrefix } from './language-path.mjs';

export const homeAddress = (lang) => `${languagePrefix(lang)}/`;

/** The landing page of a section with a single menu link. */
export const sectionAddress = (section, lang) => `${languagePrefix(lang)}/${section}/`;

export const writingAddress = (slug, lang) => `${languagePrefix(lang)}/writing/${slug}/`;

export const writingArchiveAddress = (lang) => `${sectionAddress('writing', lang)}archive/`;

/** Everything below this address belongs to the examples of Writing, not to the site. */
export const demosAddress = '/demos/';

/** The page of an example. Both translations of an essay show the same one, which can read from the query
 * whose text it stands in. */
export const demoAddress = (slug, name, lang) => `${demosAddress}${encodeURIComponent(slug)}/${name}/index.html?lang=${lang}`;

/** Where a draft is shown while the development server runs. */
export const writingPreviewAddress = (slug, lang) => `${languagePrefix(lang)}/writing/preview/${slug}/`;

/** Every Journal entry stays on the page of its year; the section page holds only recent ones. */
export const journalYearAddress = (year, lang) => `${languagePrefix(lang)}/journal/${year}/`;
export const journalAddress = (id, year, lang) => `${journalYearAddress(year, lang)}#${id}`;

/** The slug a Collection or a project gets: the one it states, or else the name of its directory. */
export const slugOf = (urlSlug, directory) => urlSlug || directory;
export const collectionAddress = (slug, lang) => `${languagePrefix(lang)}/collection/${slug}/`;
export const projectAddress = (slug, lang) => `${languagePrefix(lang)}/projects/${slug}/`;

// A photograph's URL comes from its filename, not its position, so reordering a gallery cannot
// silently point a shared link at a different photograph.
/** @param {string} filename */
export const getPhotoSlug = (filename) =>
	filename.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** The slugs of a gallery's photographs. `owner` names the gallery when two of them share one address. */
/** @param {string[]} filenames @param {string} owner */
export const getPhotoSlugs = (filenames, owner) => {
	const slugs = filenames.map(getPhotoSlug);
	const duplicate = slugs.find((slug, index) => slugs.indexOf(slug) !== index);
	if (duplicate) throw new Error(`Two photographs in ${owner} resolve to /${duplicate}/. Rename one of the files.`);
	return slugs;
};
