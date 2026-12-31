// What `homepage` in content/site.config.jsonc may say. The website, the build and the Editor ask here.

// The home pages a site can choose from; the first is the default. `index` names the section whose articles
// the home page lists: that section is published even when it has no listing page and no place in the menu.
const layouts = /** @type {const} */ ({
	photography: {},
	blog: { index: 'writing' },
});

/** @typedef {keyof typeof layouts} HomeLayout */
/** @typedef {{ layout?: HomeLayout, recentWriting?: number, featuredCollection?: string }} HomepageConfig */

export const homeLayoutNames = Object.freeze(/** @type {HomeLayout[]} */ (Object.keys(layouts)));
const defaults = { layout: homeLayoutNames[0], recentWriting: 10 };

/** @param {unknown} homepage */
const withDefaults = (homepage) => ({ ...defaults, .../** @type {object} */ (homepage) });

// Everything that can be wrong, by the part it is found in. The first that applies is reported.
const problems = {
	/** @param {unknown} homepage */
	homepage: (homepage) => homepage === null || typeof homepage !== 'object' || Array.isArray(homepage),
	/** @param {unknown} homepage */
	layout: (homepage) => !homeLayoutNames.includes(withDefaults(homepage).layout),
	/** @param {unknown} homepage */
	recentWriting: (homepage) => {
		const { recentWriting } = withDefaults(homepage);
		return !Number.isInteger(recentWriting) || recentWriting < 1;
	},
};

/** @typedef {keyof typeof problems} HomepageProblem */
export const homepageProblems = Object.freeze(/** @type {HomepageProblem[]} */ (Object.keys(problems)));

/** The part of the setting that is wrong, or undefined when nothing is. @param {unknown} [homepage] */
export const homepageProblem = (homepage = {}) => homepageProblems.find((name) => problems[name](homepage));

/** The setting with its defaults filled in. @param {HomepageConfig} [homepage] */
export function resolveHomepage(homepage) {
	const problem = homepageProblem(homepage);
	const file = 'content/site.config.jsonc';
	if (problem === 'homepage') throw new Error(`homepage in ${file} must be an object.`);
	if (problem === 'layout') throw new Error(`Unknown homepage.layout "${homepage?.layout}" in ${file}. Choose from ${homeLayoutNames.join(', ')}.`);
	if (problem === 'recentWriting') throw new Error(`homepage.recentWriting in ${file} must be a whole number of at least 1.`);
	const { layout, recentWriting } = withDefaults(homepage);
	const chosen = layouts[layout];
	return { layout, recentWriting, index: 'index' in chosen ? chosen.index : undefined };
}
