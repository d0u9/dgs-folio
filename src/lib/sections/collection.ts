import { collectionHref, getCollectionGallery, getFeaturedCollection, getCollectionTranslation } from '../collection';
import type { Feature } from '../sections';
import { textsFor, type Language } from '../locale.mjs';
import siteConfig from '../site-config';
import { getCollection } from 'astro:content';

export async function feature(lang: Language): Promise<Feature | undefined> {
	const entry = getFeaturedCollection(await getCollection('collection'), siteConfig.sections?.collection?.featured);
	if (!entry) return;
	const gallery = getCollectionGallery(entry);
	const { title, description } = getCollectionTranslation(entry, lang);
	const index = gallery.images.findIndex((image) => image.src === gallery.cover.src);
	const t = textsFor(lang);
	return {
		href: collectionHref(entry, lang),
		label: t('home.featuredCollection'),
		title, description,
		image: gallery.cover,
		alt: gallery.captions[index]?.[lang]?.description ?? title,
		count: gallery.images.length,
		action: t('home.viewCollection'),
	};
}
