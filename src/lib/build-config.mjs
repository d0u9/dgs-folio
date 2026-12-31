import { readFileSync } from 'node:fs';
import { resolveNavigation } from './navigation.mjs';
import { parseSiteConfig, siteConfigFile } from './site-schema.mjs';

/** Astro reads the configuration before the site's raw imports are available. */
export function buildConfig() {
	const config = parseSiteConfig(readFileSync(siteConfigFile, 'utf8'), process.cwd());
	const { publish, homepage } = config;
	// `source` is what the menu was made of, for a page that has to make it again.
	return { site: config.site.url, navigation: resolveNavigation(config), source: { publish, homepage } };
}
