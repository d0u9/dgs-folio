import type { Feature } from '../sections';
import { textsFor, type Language } from '../locale.mjs';
import { sectionAddress } from '../page-address.mjs';

export async function aboutContent(lang: Language) {
	const translations = import.meta.glob<{ heading: string; metaDescription: string }>('/content/about/about.*.json', { import: 'default' });
	return translations[`/content/about/about.${lang}.json`]();
}

export async function feature(lang: Language): Promise<Feature> {
	const content = await aboutContent(lang);
	return { href: sectionAddress('about', lang), label: textsFor(lang)('nav.about'), title: content.heading, description: content.metaDescription };
}
