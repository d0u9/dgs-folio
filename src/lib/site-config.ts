import rawSiteConfig from '/content/site.config.jsonc?raw';
import { resolveNavigation, type NavigationConfig } from './navigation.mjs';
import { resolveHomepage } from './homepage.mjs';
import { resolveLogo } from './site-logo.mjs';
import { parseSiteConfig } from './site-schema.mjs';
import { notedProvenances } from './provenance.mjs';
import type { Language } from './locale.mjs';

const siteConfig = parseSiteConfig(rawSiteConfig);

// What the server started with, set in index.mjs.
declare const __RUNNING_NAVIGATION__: NavigationConfig;
const running = resolveNavigation(__RUNNING_NAVIGATION__);

/** What the site shows. The development server rereads the configuration when it is saved, but a
 * section enabled since the start has no routes or inputs yet, so it waits for a restart. */
export const navigation = resolveNavigation(siteConfig).during(running);

/** How many entries the home page lists of the section it leads with, or undefined for all. The home page itself is
 * `navigation.layout`, which can differ from the saved one until a restart. */
export const { limit: homeLimit } = resolveHomepage(siteConfig.homepage);

/** The picture in the header, and whether the name stands beside it. */
export const logo = resolveLogo(siteConfig.site.logo);

/** The contacts the site shows. One that is hidden or has no text yet is not ready to show. */
export const visibleContacts = (siteConfig.contact?.contacts ?? []).filter((contact) => !contact.hidden && contact.text);

/**
 * Whether a given provenance value earns its note on the article page. `original` never does, and
 * neither does a value the site does not recognise.
 */
export const showsWritingProvenance = (provenance: string) => {
	if (!notedProvenances.includes(provenance)) return false;
	const switches: Record<string, boolean | undefined> | undefined = siteConfig.sections?.writing?.showProvenance;
	// No map at all is the unconfigured site, which shows every note. Once the map exists it is
	// the whole answer: a missing key is an unticked box.
	return switches === undefined ? true : switches[provenance] === true;
};

const { homepage, sections } = siteConfig;
const descriptions = {
	home: homepage?.description,
	collection: sections?.collection?.description,
	writing: sections?.writing?.description,
	writingArchive: sections?.writing?.archiveDescription,
	journal: sections?.journal?.description,
};

/** Meta description of a landing page, falling back to the site description. */
export const pageDescription = (page: keyof typeof descriptions, lang: Language) =>
	descriptions[page]?.[lang] ?? descriptions[page]?.en ?? siteConfig.site.description;

export default siteConfig;
