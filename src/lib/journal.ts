import { translations, images } from './journal-files';
import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { bundleDirectory } from './bundle-directory';
import { getContentYear } from './date';
import { journalAddress } from './page-address.mjs';
import { imagesIn } from './photo-files.mjs';
import type { Language } from './locale.mjs';

type JournalEntry = CollectionEntry<'journal'>;

/** The images an entry lists, or every file in its `images/` directory by name, numbers in order, when it lists none. */
export const getJournalImages = (entry: JournalEntry): ImageMetadata[] => {
	if (entry.data.images !== undefined) return entry.data.images;
	return imagesIn(images, `/content/journal/${bundleDirectory(entry)}/images/`).map(({ image }) => image);
};

type JournalBody = { Content: any; frontmatter?: { title?: unknown; journalExcerpt?: string } };

/** The body of an entry in one language, and its title when it has one. Fails clearly when the file is missing. */
export const getJournalTranslation = (entry: JournalEntry, lang: Language) => {
	const bundleId = bundleDirectory(entry);
	const filename = `${lang}.md`;
	const translation = translations[`/content/journal/${bundleId}/${filename}`] as JournalBody | undefined;
	if (!translation) throw new Error(`Missing Journal body: ${bundleId}/${filename}`);
	const { Content, frontmatter } = translation;
	const title = typeof frontmatter?.title === 'string' ? frontmatter.title.trim() : '';
	return { Content, title: title || undefined, excerpt: frontmatter?.journalExcerpt };
};

export const journalHref = (entry: JournalEntry, lang: Language = 'en') =>
	journalAddress(entry.id, getContentYear(entry.data.date), lang);

export const sortJournalEntries = (a: JournalEntry, b: JournalEntry) =>
	b.data.date.valueOf() - a.data.date.valueOf() || b.id.localeCompare(a.id, 'en');

/** The years that have entries, the latest first. */
export const getJournalYears = (entries: JournalEntry[]) =>
	[...new Set(entries.map((entry) => getContentYear(entry.data.date)))].sort((a, b) => b - a);

/** One page per year, with its entries. */
export const getJournalYearRoutes = (entries: JournalEntry[]) => getJournalYears(entries).map((year) => ({
	params: { year: String(year) },
	props: { year, entries: entries.filter((entry) => getContentYear(entry.data.date) === year).sort(sortJournalEntries) },
}));

export const recentJournal = async () => (await getCollection('journal')).sort(sortJournalEntries);
