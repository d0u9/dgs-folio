import { orderedSections, type MenuLink } from './sections';
import { sectionAddress } from './page-address.mjs';
import { textsFor, type Language } from './locale.mjs';

export async function navigationLinks(lang: Language): Promise<MenuLink[]> {
	const t = textsFor(lang);
	const sections = await orderedSections();
		return sections.flatMap((section) => {
		const links = section.links?.(lang) ?? [{ href: sectionAddress(section.id, lang), label: t(section.label) }];
		return links.map((link) => ({ ...link, current: section.id }));
	});
}
