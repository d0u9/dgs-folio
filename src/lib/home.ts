import type { Language } from './locale.mjs';
import type { Section } from './navigation.mjs';
import { orderedSections } from './sections';

/** One entry for each published section with something to show: those in `only`, in its order, or else all
 * of them in navigation order. */
export async function homeFeatures(lang: Language, { only }: { only?: readonly Section[] } = {}) {
	const published = await orderedSections();
	const sections = only ? only.flatMap((id) => published.filter((section) => section.id === id)) : published;
	const entries = await Promise.all(sections.map((section) => section.feature(lang)));
	return entries.filter((entry) => entry !== undefined);
}
