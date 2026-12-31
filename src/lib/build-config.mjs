import { readFileSync } from 'node:fs';
import { parseJsonc } from './jsonc.mjs';
import { resolveNavigation } from './navigation.mjs';

/** Astro reads the configuration before the site's raw imports are available. */
export function buildConfig() {
	const file = 'content/site.config.jsonc';
	const config = parseJsonc(readFileSync(file, 'utf8'), file);
	return { site: config.site.url, navigation: resolveNavigation(config) };
}
