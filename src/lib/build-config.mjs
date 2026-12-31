import { readFileSync } from 'node:fs';
import { resolveNavigation } from './navigation.mjs';
import { parseSiteConfig, siteConfigFile } from './site-schema.mjs';

/** Astro reads the configuration before the site's raw imports are available. */
export function buildConfig() {
	const config = parseSiteConfig(readFileSync(siteConfigFile, 'utf8'));
	return { site: config.site.url, navigation: resolveNavigation(config) };
}
