import { translations, images } from './writing-files';
import type { ImageMetadata } from 'astro';
import { type CollectionEntry, getCollection } from 'astro:content';
import { bundleDirectory } from './bundle-directory';
import { homeAddress, sectionAddress, writingAddress } from './page-address.mjs';
import { navigation } from './site-config';
import { imagesIn } from './photo-files.mjs';
import { demoFiles } from './writing-demos.mjs';
import { writingSlug } from './writing-slug.mjs';
import { resolveTranslation } from './writing-translation.mjs';
import type { Language } from './locale.mjs';

type WritingTranslationModule = {
	Content: unknown;
	frontmatter: {
		title: string;
		description: string;
		date: Date | string;
		link: string;
		createdAt: Date | string;
		// A cover for this language only, as a bundle-relative path. `none` inherits the shared one.
		cover?: string;
		// Who to credit for this language version. `none` inherits the shared one. The site does not
		// display it; it reaches the reader through a WeChat draft.
		author?: string;
		// How this language version came to be. Anything other than `original` is shown to the
		// reader as a one-line note, unless writing.showProvenance is off in site.config.jsonc.
		provenance?: string;
	};
};

export const getWritingSlug = (writing: CollectionEntry<'writing'>) =>
	writingSlug(bundleDirectory(writing), writing.data.urlSlug);

export const writingHref = (writing: CollectionEntry<'writing'>, lang: Language) =>
	writingAddress(getWritingSlug(writing), lang);

/** The page that lists the articles: that of the section, or the home page that stands in for it. */
export const writingIndexHref = (lang: Language) =>
	navigation.includes('writing') ? sectionAddress('writing', lang) : homeAddress(lang);

// A draft has no page at all. An archived entry keeps its page, so old links still work, but is
// left out of every automatic listing; /writing/archive/ is the one place it appears.
export const isPublished = ({ data }: CollectionEntry<'writing'>) => !data.draft;
export const isListed = (entry: CollectionEntry<'writing'>) => isPublished(entry) && !entry.data.archived;
export const isArchived = (entry: CollectionEntry<'writing'>) => isPublished(entry) && entry.data.archived;
// Tag pages are built from listed entries only, so a tag carried by nothing but archived or draft
// entries has no page. Anything linking a Writing tag checks it against this set first.
export const getListedWritingTags = (entries: CollectionEntry<'writing'>[]) =>
	new Set(entries.filter(isListed).flatMap((entry) => entry.data.tags));

// These are real Writing routes, so no content bundle may claim their slugs.
const reservedWritingSlugs = new Set(['archive', 'style-guide', 'tag', 'tags']);

// Two bundles resolving to one URL would silently drop a page, so fail the build instead.
export const getWritingRoutes = (entries: CollectionEntry<'writing'>[]) => {
	const bySlug = new Map<string, CollectionEntry<'writing'>>();
	for (const entry of entries) {
		const slug = getWritingSlug(entry);
		if (reservedWritingSlugs.has(slug)) {
			throw new Error(`${entry.id} resolves to /writing/${slug}/, which is a built-in page. Give it a different \`urlSlug\` in index.md.`);
		}
		const claimed = bySlug.get(slug);
		if (claimed) {
			throw new Error(`Two Writing bundles resolve to /writing/${slug}/: ${claimed.id} and ${entry.id}. Set a distinct \`urlSlug\` in one of their index.md files.`);
		}
		bySlug.set(slug, entry);
	}
	return [...bySlug].map(([slug, entry]) => ({ params: { id: slug }, props: { writing: entry } }));
};

// Drafts build no page of their own. These routes render one anyway so the editor can preview a
// draft in its real layout — but only while `astro dev` is running: a build returns no paths, so
// nothing about drafts reaches dist/.
export const getDraftPreviewRoutes = async () => (import.meta.env.DEV
	? getWritingRoutes(await getCollection('writing', ({ data }) => data.draft))
	: []);

/** Every file of every example. Those of a draft are there for its preview, on the development server only. */
export const getDemoRoutes = async () => {
	const entries = await getCollection('writing', (entry) => import.meta.env.DEV || isPublished(entry));
	return getWritingRoutes(entries).flatMap(({ params, props }) =>
		demoFiles(`content/writing/${bundleDirectory(props.writing)}`)
			.map(({ path, name }) => ({ params: { file: `${params.id}/${name}` }, props: { path } })));
};

export const sortWriting = (a: CollectionEntry<'writing'>, b: CollectionEntry<'writing'>) =>
	b.data.date.valueOf() - a.data.date.valueOf() || getWritingSlug(b).localeCompare(getWritingSlug(a), 'en');

export const getWritingTranslation = (writing: CollectionEntry<'writing'>, lang: Language) => {
	const bundleId = bundleDirectory(writing);
	return resolveTranslation({
		file: `${bundleId}/${lang}.md`,
		module: translations[`/content/writing/${bundleId}/${lang}.md`] as WritingTranslationModule | undefined,
		shared: writing.data,
		findImage: (path: string) => images[`/content/writing/${bundleId}/${path}`],
	});
};

const bundleImages = (writing: CollectionEntry<'writing'>) => imagesIn(images, `/content/writing/${bundleDirectory(writing)}/images/`);
const isCoverFile = ({ filename }: { filename: string }) => /^cover(?:\.[^.]+)?$/i.test(filename);

// Gallery for the photoessay layout: an optional cover image first, then the remaining images sorted by filename.
export const getWritingGallery = (writing: CollectionEntry<'writing'>) => {
	const entries = bundleImages(writing);
	if (entries.length === 0) return writing.data.cover ? [writing.data.cover] : [];
	const coverIndex = entries.findIndex(isCoverFile);
	if (coverIndex > 0) entries.unshift(...entries.splice(coverIndex, 1));
	return entries.map((entry) => entry.image);
};

/**
 * The cover for a page: the one this language declares, then the bundle's shared one, then a file
 * conventionally named `cover` in the bundle. Pass the translation to get the language-specific
 * answer; omit it for listings and previews, which are language-independent.
 */
export const getWritingCover = (
	writing: CollectionEntry<'writing'>,
	translation?: { frontmatter: { cover?: ImageMetadata } },
) => {
	if (translation?.frontmatter.cover) return translation.frontmatter.cover;
	if (writing.data.cover) return writing.data.cover;
	return bundleImages(writing).find(isCoverFile)?.image;
};

export const listedWriting = async () => (await getCollection('writing', isListed)).sort(sortWriting);
