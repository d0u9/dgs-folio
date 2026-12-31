import { buildConfig } from './lib/build-config.mjs';
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { publishedTags } from './lib/published-tags.mjs';

// The word a field holds when it states no value of its own. The field itself must be present.
const placeholder = (word: string) => z.literal(word).transform(() => undefined);

const collection = defineCollection({
	loader: glob({ base: './content/collection', pattern: '**/index.md' }),
	schema: z.object({
		title: z.string(),
		zhTitle: z.string(),
		description: z.string(),
		zhDescription: z.string(),
		// Optional public URL segment. Without it the slug comes from the bundle directory name.
		urlSlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'urlSlug must use lowercase letters, numbers, and single hyphens').optional(),
		slug: z.optional(z.any().refine(() => false, {
			message: 'Use `urlSlug` instead: Astro reserves `slug` as the content entry id, which breaks bundle-relative lookups for gallery.jsonc and images/.',
		})),
	}),
});

const writing = defineCollection({
	loader: glob({ base: './content/writing', pattern: ['**/index.md', '!**/demos/**'] }),
	schema: ({ image }) => z.object({
		date: z.coerce.date(),
		// Public URL segment. `auto` takes the slug from the bundle directory name.
		urlSlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'urlSlug must use lowercase letters, numbers, and single hyphens')
			.transform((value) => value === 'auto' ? undefined : value),
		// Astro's glob loader turns a `slug` field into the entry id, which would break every
		// bundle-relative lookup for en.md, zh.md, and images/. Reject it with an explanation.
		slug: z.optional(z.any().refine(() => false, {
			message: 'Use `urlSlug` instead: Astro reserves `slug` as the content entry id, which breaks bundle-relative lookups for en.md, zh.md, and images/.',
		})),
		// Authored in the vault's own `tags:` list; only the `pub/` ones reach the site.
		// See publishedTags in src/lib/published-tags.mjs.
		tags: z.array(z.string()).default([]).transform(publishedTags),
		cover: placeholder('default').or(image()),
		// Show the cover at the top of the article page. When false the cover is still used for
		// listings and social previews, it just does not open the essay.
		showCover: z.boolean(),
		// Shared author used by language versions whose own author is `none`. The site never shows it;
		// it travels with a WeChat draft.
		author: z.preprocess((value) => value === 'none' ? undefined : value, z.string().min(1).optional()),
		link: placeholder('none').or(z.string().url()),
		createdAt: z.preprocess((value) => value === 'none' ? undefined : value, z.coerce.date().optional()),
		draft: z.boolean().default(false),
		// Keeps the page and its URL but takes the entry out of every listing except the archive.
		archived: z.boolean(),
		layout: z.enum(['classic', 'photoessay']),
	}),
});

const journal = defineCollection({
	loader: glob({ base: './content/journal', pattern: '**/index.md' }),
	schema: ({ image }) => z.object({
		date: z.coerce.date(),
		tags: z.array(z.string()).default([]),
		images: placeholder('auto').or(z.array(image())),
		link: placeholder('none').or(z.string().url()),
	}),
});

const { navigation } = buildConfig();
export const collections = {
	...(navigation.publishes('collection') && { collection }),
	...(navigation.publishes('writing') && { writing }),
	...(navigation.publishes('journal') && { journal }),
};
