import { navigation } from './site-config';
import { pinyin } from 'pinyin-pro';
import { recentJournal } from './journal';
import { languagePrefix } from './language-path.mjs';
import { listedWriting } from './writing';
import type { Language } from './locale.mjs';

/**
 * URL slug for a tag. Chinese is transliterated to toneless pinyin, so the tag
 * for the city of Yangzhou, written in Han characters, routes as
 * `/tags/yangzhou/` rather than as a percent-encoded string; the
 * syllables of one run of Han characters run together, and everything else is
 * lowercased and hyphenated. Tags stay in their own language on the page — only
 * the address changes.
 */
export function tagSlug(tag: string): string {
	const romanised = tag.replace(/\p{Script=Han}+/gu, (run) => ` ${pinyin(run, { toneType: 'none', type: 'array' }).join('')} `);

	const slug = romanised
		.normalize('NFD')
		.replace(/\p{M}+/gu, '')
		.toLowerCase()
		.replace(/['’]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');

	// A tag of nothing but punctuation or an unromanisable script still needs an address.
	return slug || encodeURIComponent(tag);
}

/** Which entries a tag page lists: those of one section, or of `all`. */
export type TagScope = 'all' | import('./navigation.mjs').TaggedSection;

/** The index of the tags of a scope. */
export const tagIndexHref = (scope: TagScope, lang: Language) => `${languagePrefix(lang)}${scope === 'all' ? '' : `/${scope}`}/tags/`;
export const tagHref = (scope: TagScope, tag: string, lang: Language) => `${tagIndexHref(scope, lang)}${tagSlug(tag)}/`;

type Tagged = { data: { tags: string[] } };

export function tagSections(scope: TagScope) {
	const sections = navigation.tagged.filter((name) => scope === 'all' || name === scope);
	const summary: TagScope = sections.length === 1 ? sections[0] : 'all';
	return { sections, summary };
}

export async function entriesForTags(scope: TagScope) {
	const { sections } = tagSections(scope);
	return {
		writing: sections.includes('writing') ? await listedWriting() : [],
		journal: sections.includes('journal') ? await recentJournal() : [],
	};
}

const tagsOf = (entries: Tagged[]) => [...new Set(entries.flatMap(({ data }) => data.tags))];
const withTag = <Entry extends Tagged>(entries: Entry[], tag: string) => entries.filter(({ data }) => data.tags.includes(tag));

export type TagSummary = { tag: string; writings: number; journal: number };

/** Every tag of a scope with how often each kind carries it, the most used first, and how many entries there are. */
export const getTagSummaries = async (scope: TagScope, lang: Language) => {
	const { writing, journal } = await entriesForTags(scope);
	const tags: TagSummary[] = tagsOf([...writing, ...journal])
		.map((tag) => ({ tag, writings: withTag(writing, tag).length, journal: withTag(journal, tag).length }))
		.sort((a, b) => b.writings + b.journal - (a.writings + a.journal) || a.tag.localeCompare(b.tag, lang));
	return { tags, itemCount: writing.length + journal.length };
};

/** One route per tag of a scope, with the entries that carry it. */
export const getTagRoutes = async (scope: TagScope) => {
	const { writing, journal } = await entriesForTags(scope);
	return tagsOf([...writing, ...journal]).map((tag) => ({
		params: { tag: tagSlug(tag) },
		props: { tag, writingEntries: withTag(writing, tag), journalEntries: withTag(journal, tag) },
	}));
};
