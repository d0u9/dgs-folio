import rawSiteConfig from '/content/site.config.jsonc?raw';
import { resolveNavigation, type Section } from './navigation.mjs';
import { parseJsonc } from './jsonc.mjs';
import { provenanceValues } from './provenance.mjs';
import type { Language } from './locale.mjs';

type Localized = { en: string; zh: string };

type SiteConfig = {
	schemaVersion: number;
	navigation?: Section[];
	homepage?: { featuredCollection?: string };
	site: {
		name: string;
		wordmark?: [string, string?];
		/** The photographer's own name, for structured data. Defaults to the wordmark's first half. */
		author?: string;
		url: string;
		description: string;
		timezone: string;
	};
	contact: {
		email: string;
		contacts: Array<{
			label: string;
			icon: string;
			hidden: boolean;
			text: string;
			href: string;
		}>;
	};
	journal: { recentEntries: number };
	writing?: {
		/** Which provenance values earn a note on the article page, one switch per value. A value
		 * that is absent from the map is not shown, so an unchecked box and a deleted field mean
		 * the same thing. Absent altogether means every non-original value is shown. */
		showProvenance?: Record<string, boolean>;
	};
	/** Third-party analytics. Without it -- or with an empty list -- the site loads no measurement
	 * script at all. Several services can be listed and they all load. */
	analytics?: {
		providers?: AnalyticsProvider[];
		/** Count local page views too, which is only ever useful for testing a tag itself. */
		enabledInDev?: boolean;
	};
	sections?: Partial<Record<SectionKey, Partial<Localized>>>;
};

export type AnalyticsProvider = {
	/** Off when false. Absent means on, so a hand-written entry works without the switch. */
	enabled?: boolean;
	provider: 'google' | 'baidu' | 'cnzz' | 'plausible' | 'umami' | 'cloudflare' | 'custom';
	/** The account identifier: GA4 measurement id, Baidu Tongji id, CNZZ id, Plausible domain, Umami
	 * website id, or Cloudflare beacon token. Unused by 'custom'. */
	siteId?: string;
	/** Replaces the script address: a self-hosted origin, the host a service assigns an account, or
	 * the whole URL for 'custom'. */
	scriptUrl?: string;
	/** Extra attributes for a 'custom' script tag, such as the service's own data-* fields. */
	attributes?: Record<string, string>;
};

export type SectionKey = 'home' | 'journal' | 'collection' | 'writing' | 'writingArchive';

const siteConfig = parseJsonc<SiteConfig>(rawSiteConfig, 'content/site.config.jsonc');
export const navigation = resolveNavigation(siteConfig);

/** The contacts the site shows. One that is hidden or has no text yet is not ready to show. */
export const visibleContacts = (siteConfig.contact?.contacts ?? []).filter((contact) => !contact.hidden && contact.text);

/**
 * Whether a given provenance value earns its note on the article page. `original` never does, and
 * neither does a value the site does not recognise.
 */
export const showsWritingProvenance = (provenance: string) => {
	if (provenance === 'original' || !provenanceValues.includes(provenance)) return false;
	const switches = siteConfig.writing?.showProvenance;
	// No map at all is the unconfigured site, which shows every note. Once the map exists it is
	// the whole answer: a missing key is an unticked box.
	return switches === undefined ? true : switches[provenance] === true;
};

/** Meta description for a section landing page, falling back to the site description. */
export const sectionDescription = (key: SectionKey, lang: Language) =>
	siteConfig.sections?.[key]?.[lang] ?? siteConfig.sections?.[key]?.en ?? siteConfig.site.description;

export default siteConfig;
