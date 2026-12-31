import type { Feature, SectionLink } from '../sections';
import { textsFor, type Language } from '../locale.mjs';
import { navigationProjects, projectHref } from '../projects';

export function links(lang: Language): SectionLink[] {
	const prefix = textsFor(lang)('section.project');
	return navigationProjects.map((project) => ({
		prefix,
		href: projectHref(project, lang),
		label: project.navLabel[lang],
	}));
}

export async function feature(lang: Language): Promise<Feature | undefined> {
	const project = navigationProjects[0];
	if (!project) return;
	const t = textsFor(lang);
	return {
		href: projectHref(project, lang),
		label: t('home.ongoingProject'),
		title: project.navLabel[lang],
		description: project.description[lang],
		image: project.galleryCover,
		alt: project.galleryCover.details?.[lang]?.description,
		count: project.gallery.length,
		action: t('home.viewProject'),
	};
}
