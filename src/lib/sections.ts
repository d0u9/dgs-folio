import type { ImageMetadata } from 'astro';
import { z } from 'astro/zod';
import type { Language } from './locale.mjs';
import { navigation } from './site-config';
import type { Section } from './navigation.mjs';

const link = z.strictObject({
	href: z.string().startsWith('/'),
	label: z.string().min(1),
});
const menu = link.extend({ prefix: z.string().optional() }).array();
const image = z.looseObject({
	src: z.string().min(1),
	width: z.number().positive(),
	height: z.number().positive(),
	format: z.string().min(1),
});
const feature = link.extend({
	title: z.string().min(1),
	description: z.string().optional(),
	date: z.date().optional(),
	image: z.custom<ImageMetadata>((value) => image.safeParse(value).success).optional(),
	alt: z.string().optional(),
	count: z.int().nonnegative().optional(),
	action: z.string().optional(),
}).optional();

export type Feature = Exclude<z.infer<typeof feature>, undefined>;
export type SectionLink = z.infer<typeof menu>[number];
export type MenuLink = SectionLink & { current: Section };

type SectionModule = {
	feature: (lang: Language) => Promise<Feature | undefined>;
	links?: (lang: Language) => SectionLink[];
};

const implementations = import.meta.glob<SectionModule>('./sections/*.ts');

// The registry also runs under Node and in the Editor. Only the Astro adapter loads modules.
async function implementation(id: Section): Promise<SectionModule> {
	const load = implementations[`./sections/${id}.ts`];
	if (!load) throw new Error(`Missing section implementation for ${id}`);
	const module = await load();
	if (typeof module.feature !== 'function' || (module.links !== undefined && typeof module.links !== 'function')) {
		throw new Error(`Invalid section implementation for ${id}: expected feature() and optional links()`);
	}
	const { links } = module;
	return {
		async feature(lang) {
			const result = feature.safeParse(await module.feature(lang));
			if (!result.success) throw new Error(`Invalid ${id}.feature(): ${result.error.message}`);
			return result.data;
		},
		links: links && ((lang) => {
			const result = menu.safeParse(links(lang));
			if (!result.success) throw new Error(`Invalid ${id}.links(): ${result.error.message}`);
			return result.data;
		}),
	};
}

export async function orderedSections() {
	return Promise.all(navigation.ordered().map(async (section) => ({
		...section,
		...await implementation(section.id),
	})));
}
