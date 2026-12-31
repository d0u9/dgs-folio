// The home pages a site can choose from, and what `homepage` means when it leaves something out.
// src/lib/site-schema.mjs says what the setting may hold; what comes here has passed it.

// The first is the default. `index` names the section whose articles the home page lists: that section is
// published even when it has no listing page and no place in the menu.
const layouts = /** @type {const} */ ({
	photography: {},
	blog: { index: 'writing' },
});

/** @typedef {keyof typeof layouts} HomeLayout */
/** @typedef {{ layout?: HomeLayout, recentWriting?: number, featuredCollection?: string }} HomepageConfig */

export const homeLayoutNames = Object.freeze(/** @type {HomeLayout[]} */ (Object.keys(layouts)));

/** The setting with its defaults filled in. @param {HomepageConfig} [homepage] */
export function resolveHomepage({ layout = homeLayoutNames[0], recentWriting = 10 } = {}) {
	const chosen = layouts[layout];
	return { layout, recentWriting, index: 'index' in chosen ? chosen.index : undefined };
}
