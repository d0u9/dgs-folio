import type { CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { bundleDirectory } from './bundle-directory';
import { collectionAddress, slugOf } from './page-address.mjs';
import { type CollectionPhoto, imagesIn, readCollectionGallery } from './photo-files.mjs';
import type { Language } from './locale.mjs';

// The public URL segment: `urlSlug` from index.md when set, otherwise the directory name.
// Setting `urlSlug` lets a bundle be renamed without changing its URL.
export const getCollectionSlug = (entry: CollectionEntry<'collection'>) =>
	slugOf(entry.data.urlSlug, bundleDirectory(entry));

export const collectionHref = (entry: CollectionEntry<'collection'>, lang: Language) =>
	collectionAddress(getCollectionSlug(entry), lang);

/** The title and description in one language, which index.md holds side by side. */
export const getCollectionTranslation = ({ data }: CollectionEntry<'collection'>, lang: Language) => (lang === 'zh'
	? { title: data.zhTitle, description: data.zhDescription }
	: { title: data.title, description: data.description });

// A photograph's URL comes from its filename, not its position, so reordering a gallery cannot
// silently point a shared link at a different photograph.
export const getPhotoSlug = (filename: string) =>
	filename.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** The slugs of a gallery's photographs. `owner` names the gallery when two of them share one address. */
export const getPhotoSlugs = (filenames: string[], owner: string) => {
	const slugs = filenames.map(getPhotoSlug);
	const duplicate = slugs.find((slug, index) => slugs.indexOf(slug) !== index);
	if (duplicate) throw new Error(`Two photographs in ${owner} resolve to /${duplicate}/. Rename one of the files.`);
	return slugs;
};

// Two bundles resolving to one URL would silently drop a page, so fail the build instead.
export const getCollectionRoutes = (entries: CollectionEntry<'collection'>[]) => {
	const bySlug = new Map<string, CollectionEntry<'collection'>>();
	for (const entry of entries) {
		const slug = getCollectionSlug(entry);
		const claimed = bySlug.get(slug);
		if (claimed) {
			throw new Error(`Two Collections resolve to /collection/${slug}/: ${bundleDirectory(claimed)} and ${bundleDirectory(entry)}. Set a distinct \`urlSlug\` in one of their index.md files.`);
		}
		bySlug.set(slug, entry);
	}
	return [...bySlug].map(([slug, entry]) => ({ params: { id: slug }, props: { entry } }));
};

// One route per photograph, so a single frame can be linked to and shared.
export const getCollectionPhotoRoutes = (entries: CollectionEntry<'collection'>[]) =>
	getCollectionRoutes(entries).flatMap(({ params, props }) => {
		const { filenames } = getCollectionGallery(props.entry);
		return getPhotoSlugs(filenames, params.id).map((photo, index) => ({ params: { ...params, photo }, props: { ...props, photoIndex: index } }));
	});

const imageModules = import.meta.glob('/content/collection/**/images/*.{AVIF,avif,JPEG,jpeg,JPG,jpg,PNG,png,WEBP,webp}', {
	eager: true,
	import: 'default',
}) as Record<string, ImageMetadata>;

const configModules = import.meta.glob('/content/collection/**/gallery.jsonc', {
	eager: true,
	query: '?raw',
	import: 'default',
}) as Record<string, string>;

export const getCollectionGallery = (entry: CollectionEntry<'collection'>) => {
	const slug = bundleDirectory(entry);
	const availableImages = imagesIn(imageModules, `/content/collection/${slug}/images/`);

	if (availableImages.length === 0) throw new Error(`Collection has no supported images: ${slug}`);

	const byFilename = new Map(availableImages.map(({ filename, image }) => [filename, image]));
	const config = readCollectionGallery(configModules[`/content/collection/${slug}/gallery.jsonc`], `content/collection/${slug}/gallery.jsonc`);
	// Without a list every photograph is shown, by filename.
	const listed: CollectionPhoto[] = config.images.length ? config.images : availableImages.map(({ filename }) => ({ src: filename }));
	const configuredImages = listed.filter((image) => !image.hidden);
	if (configuredImages.length === 0) throw new Error(`Collection has no visible images: ${slug}`);
	const filenames = configuredImages.map(({ src }) => src);
	const images = filenames.map((filename) => {
		const image = byFilename.get(filename);
		if (!image) throw new Error(`Missing Collection image: ${slug}/images/${filename}`);
		return image;
	});
	const coverFilename = config.cover || filenames[0];
	const cover = byFilename.get(coverFilename);
	if (!cover) throw new Error(`Missing Collection cover: ${slug}/images/${coverFilename}`);

	return { cover, images, filenames, captions: configuredImages.map(({ en, zh, capturedAt }) => ({ en, zh, capturedAt })) };
};
