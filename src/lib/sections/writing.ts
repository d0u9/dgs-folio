import { getWritingTranslation, listedWriting, writingHref } from '../writing';
import type { Feature } from '../sections';
import { textsFor, type Language } from '../locale.mjs';

export async function feature(lang: Language): Promise<Feature | undefined> {
	const entry = (await listedWriting())[0];
	if (!entry) return;
	const { title, description } = getWritingTranslation(entry, lang).frontmatter;
	return { href: writingHref(entry, lang), label: textsFor(lang)('nav.writing'), title, description, date: entry.data.date };
}
