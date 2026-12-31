import rawSiteConfig from '/content/site.config.jsonc?raw';
import { resolveNavigation, type NavigationConfig } from './navigation.mjs';
import { resolveHomepage } from './homepage.mjs';
import { parseSiteConfig, type SectionKey } from './site-schema.mjs';
import { provenanceValues } from './provenance.mjs';
import type { Language } from './locale.mjs';

const siteConfig = parseSiteConfig(rawSiteConfig);

// What the server started with, set in index.mjs.
declare const __RUNNING_NAVIGATION__: NavigationConfig;
const running = resolveNavigation(__RUNNING_NAVIGATION__);

/** What the site shows. The development server rereads the configuration when it is saved, but a
 * section enabled since the start has no routes or inputs yet, so it waits for a restart. */
export const navigation = resolveNavigation(siteConfig).during(running);

/** How many articles a home page lists that is not the full list. The home page itself is `navigation.layout`,
 * which can differ from the saved one until a restart. */
export const { recentWriting } = resolveHomepage(siteConfig.homepage);

/** The contacts the site shows. One that is hidden or has no text yet is not ready to show. */
export const visibleContacts = (siteConfig.contact?.contacts ?? []).filter((contact) => !contact.hidden && contact.text);

/**
 * Whether a given provenance value earns its note on the article page. `original` never does, and
 * neither does a value the site does not recognise.
 */
export const showsWritingProvenance = (provenance: string) => {
	if (provenance === 'original' || !provenanceValues.includes(provenance)) return false;
	const switches: Record<string, boolean | undefined> | undefined = siteConfig.writing?.showProvenance;
	// No map at all is the unconfigured site, which shows every note. Once the map exists it is
	// the whole answer: a missing key is an unticked box.
	return switches === undefined ? true : switches[provenance] === true;
};

/** Meta description for a section landing page, falling back to the site description. */
export const sectionDescription = (key: SectionKey, lang: Language) =>
	siteConfig.sections?.[key]?.[lang] ?? siteConfig.sections?.[key]?.en ?? siteConfig.site.description;

export default siteConfig;
