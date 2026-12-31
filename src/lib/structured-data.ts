import { sectionAddress } from './page-address.mjs';
import siteConfig, { navigation, visibleContacts } from './site-config';
import { localeTag, textsFor, type Language } from './locale.mjs';

/**
 * What a page *is*, told to search engines as JSON-LD. Only pages that stand for something --
 * the site itself, an essay, a photograph, the photographer -- declare a schema. Listings and
 * tag indexes are navigation, and saying so in JSON-LD adds bytes without adding meaning.
 */
export type PageSchema =
	| { type: 'website' }
	| { type: 'profile' }
	| { type: 'article'; datePublished: Date | string; keywords?: string[] }
	| { type: 'photograph'; caption?: string; location?: string; capturedAt?: string };

/** Everything the builder needs that only the rendering page knows. */
export interface SchemaContext {
	/** Absolute URL of the page being rendered. */
	url: string;
	/** Absolute origin, with a trailing slash. */
	origin: string;
	/** The page's own title, without the site name appended. */
	title: string;
	description: string;
	/** Absolute URL of the share image, when the page has one. */
	imageUrl?: string;
	lang: Language;
}

type Node = Record<string, unknown>;

/**
 * The photographer, not the site. `site.author` names them explicitly; without it the wordmark's
 * first half is the closest thing the configuration already holds ("Alice Example" of "Alice Example
 * Photography"), and the site name is the last resort.
 */
const authorName = siteConfig.site.author ?? siteConfig.site.wordmark?.[0] ?? siteConfig.site.name;

// Only accounts the About page already shows. A hidden contact is hidden from search engines too.
const publicProfiles = visibleContacts
	.filter((contact) => /^https?:\/\//.test(contact.href ?? ''))
	.map((contact) => contact.href);

const withoutEmpty = (node: Node): Node =>
	Object.fromEntries(Object.entries(node).filter(([, value]) => value !== undefined && value !== ''));

const asDate = (value: Date | string) => (value instanceof Date ? value.toISOString() : value);

const personIdOf = ({ origin }: SchemaContext) => `${origin}#person`;
const websiteIdOf = ({ origin }: SchemaContext) => `${origin}#website`;
const languageOf = ({ lang }: SchemaContext) => localeTag(lang);

const personNode = (context: SchemaContext) => withoutEmpty({
	'@type': 'Person',
	'@id': personIdOf(context),
	name: authorName,
	url: navigation.includes('about') ? new URL(sectionAddress('about', 'en'), context.origin).href : context.origin,
	jobTitle: textsFor(context.lang)('person.jobTitle'),
	sameAs: navigation.includes('about') && publicProfiles.length > 0 ? publicProfiles : undefined,
});

const websiteNode = (context: SchemaContext) => withoutEmpty({
	'@type': 'WebSite',
	'@id': websiteIdOf(context),
	name: siteConfig.site.name,
	url: context.origin,
	description: siteConfig.site.description,
	inLanguage: languageOf(context),
	publisher: { '@id': personIdOf(context) },
});

const profileNode = (context: SchemaContext) => withoutEmpty({
	'@type': 'ProfilePage',
	'@id': `${context.url}#profile`,
	url: context.url,
	name: context.title,
	description: context.description,
	inLanguage: languageOf(context),
	mainEntity: { '@id': personIdOf(context) },
	isPartOf: { '@id': websiteIdOf(context) },
});

const articleNode = (schema: Extract<PageSchema, { type: 'article' }>, context: SchemaContext) => withoutEmpty({
	'@type': 'Article',
	'@id': `${context.url}#article`,
	mainEntityOfPage: context.url,
	headline: context.title,
	description: context.description,
	datePublished: asDate(schema.datePublished),
	inLanguage: languageOf(context),
	image: context.imageUrl,
	keywords: schema.keywords?.length ? schema.keywords.join(', ') : undefined,
	author: { '@id': personIdOf(context) },
	publisher: { '@id': personIdOf(context) },
	isPartOf: { '@id': websiteIdOf(context) },
});

const photographNode = (schema: Extract<PageSchema, { type: 'photograph' }>, context: SchemaContext) => withoutEmpty({
	'@type': 'ImageObject',
	'@id': `${context.url}#photograph`,
	url: context.url,
	contentUrl: context.imageUrl,
	name: context.title,
	caption: schema.caption || undefined,
	description: schema.caption || context.description,
	dateCreated: schema.capturedAt,
	inLanguage: languageOf(context),
	contentLocation: schema.location ? { '@type': 'Place', name: schema.location } : undefined,
	creator: { '@id': personIdOf(context) },
	copyrightHolder: { '@id': personIdOf(context) },
	isPartOf: { '@id': websiteIdOf(context) },
});

const pageNode = (schema: PageSchema, context: SchemaContext) => {
	switch (schema.type) {
		case 'website':
			return undefined; // The WebSite node is already the whole statement.
		case 'profile':
			return profileNode(context);
		case 'article':
			return articleNode(schema, context);
		case 'photograph':
			return photographNode(schema, context);
	}
};

/**
 * Builds the JSON-LD graph for one page, or `undefined` when the page declares no schema.
 *
 * Every graph carries the same Person under a stable `@id`, so the essays, the photographs, and
 * the About page all resolve to one author rather than to several people who share a name.
 */
export const buildStructuredData = (schema: PageSchema | undefined, context: SchemaContext) => {
	if (!schema) return undefined;
	const page = pageNode(schema, context);
	return { '@context': 'https://schema.org', '@graph': [personNode(context), websiteNode(context), ...(page ? [page] : [])] };
};
