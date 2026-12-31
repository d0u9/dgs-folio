import { getJournalTranslation, journalHref, recentJournal } from '../journal';
import type { Feature } from '../sections';
import { textsFor, type Language } from '../locale.mjs';

export async function feature(lang: Language): Promise<Feature | undefined> {
	const entry = (await recentJournal())[0];
	if (!entry) return;
	const { title, excerpt: description } = getJournalTranslation(entry, lang);
	const t = textsFor(lang);
	return { href: journalHref(entry, lang), label: t('home.latestJournal'), title: title ?? t('section.journal'), description, date: entry.data.date };
}
