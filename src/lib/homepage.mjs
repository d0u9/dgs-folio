// The home pages a site can choose from, and what `homepage` means when it leaves something out.
// src/lib/site-schema.mjs says what the setting may hold; what comes here has passed it.
import { blog } from './home-blog.mjs';
import { photography } from './home-photography.mjs';

/**
 * Every home page, by the name the configuration has for it; the first is the default. Its settings stand
 * below that name. Each one declares:
 * - `settings`: the kind of each of its settings, as src/lib/site-schema.mjs names kinds;
 * - `index`: the section it lists, which the site therefore has to publish, if there is one;
 * - `limit(settings)`: how many entries of that section it lists, or undefined for all.
 */
export const homeLayouts = Object.freeze({ photography, blog });

/** @typedef {keyof typeof homeLayouts} HomeLayout */
/** @typedef {{ layout?: HomeLayout } & { [Name in HomeLayout]?: object }} HomepageConfig */

export const homeLayoutNames = Object.freeze(/** @type {HomeLayout[]} */ (Object.keys(homeLayouts)));

/** `complete` names the section that the home page lists in full, and that needs no other listing page.
 * @param {HomepageConfig} [homepage] */
export function resolveHomepage(homepage = {}) {
	const { layout = homeLayoutNames[0] } = homepage;
	const { index, limit } = { index: undefined, limit: () => undefined, ...homeLayouts[layout] };
	const listed = limit(homepage[layout] ?? {});
	return { layout, index, limit: listed, complete: listed === undefined ? index : undefined };
}
