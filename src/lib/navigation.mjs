import { resolveHomepage } from './homepage.mjs';

// Registration order is the default publication order when the author omits navigation.
const registry = /** @type {const} */ ({
	projects: { label: 'section.project' },
	collection: { label: 'section.collection' },
	writing: { label: 'nav.writing', tags: true, files: './writing-files' },
	journal: { label: 'section.journal', tags: true, files: './journal-files' },
	about: { label: 'nav.about' },
});

/** @typedef {keyof typeof registry} Section */
/** @typedef {{ [Id in Section]: typeof registry[Id] extends { tags: true } ? Id : never }[Section]} TaggedSection */
const sectionNames = Object.freeze(/** @type {Section[]} */ (Object.keys(registry)));

/** @param {unknown} value */
export const validNavigation = (value = sectionNames) =>
	Array.isArray(value) && new Set(value).size === value.length && value.every((key) => typeof key === 'string' && Object.hasOwn(registry, key));

/** @param {readonly Section[]} one @param {readonly Section[]} other */
const sameSections = (one, other) => new Set(one).symmetricDifference(new Set(other)).size === 0;

/** @typedef {import('./homepage.mjs').HomeLayout} HomeLayout */
/** @typedef {{ navigation?: readonly Section[], homepage?: import('./homepage.mjs').HomepageConfig }} NavigationConfig */
/** @typedef {{ sections: readonly Section[], published: readonly Section[], layout: HomeLayout }} Running */

/**
 * Two questions about a section: `includes` tells whether it has a listing page and a place in the menu,
 * `publishes` whether its content has pages at all.
 * @param {NavigationConfig} config
 */
export function resolveNavigation({ navigation = sectionNames, homepage }) {
	if (!validNavigation(navigation)) throw new Error(`navigation must list each section at most once. Choose from ${sectionNames.join(', ')}.`);
	const { layout, index } = resolveHomepage(homepage);
	const enabled = new Set(navigation);
	const sections = Object.freeze([...enabled]);
	/** @param {Section} section */
	const includes = (section) => enabled.has(section);
	/** @type {readonly Section[]} */
	const published = Object.freeze(index && !includes(index) ? [...sections, index] : [...sections]);
	/** @param {Section} section */
	const publishes = (section) => published.includes(section);
	/** @param {Section} key @returns {key is TaggedSection} */
	const supportsTags = (key) => 'tags' in registry[key];
	const tagged = Object.freeze(published.filter(supportsTags));
	/** @param {Section} section @param {boolean} on */
	const toggle = (section, on) => on === includes(section) ? sections
		: on ? [...sections, section] : sections.filter((id) => id !== section);
	const inactiveInputs = () => sectionNames.filter((key) => !publishes(key)).flatMap((key) => {
		const item = registry[key];
		const feature = `./sections/${key}.ts`;
		return 'files' in item ? [feature, item.files] : [feature];
	});
	const ordered = () => sections.map((id) => ({ id, ...registry[id] }));
	const choices = () => [...sections, ...sectionNames.filter((key) => !includes(key))].map((section) => ({
		section, enabled: includes(section),
	}));
	/** @param {Running} running */
	const needsRestart = (running) => !sameSections(sections, running.sections) || !sameSections(published, running.published);
	/** Which sections have public pages. @param {Running} [running] */
	const preview = (running) => ({
		visible: published.filter((id) => !running || running.published.includes(id)),
		// Published since the server started: the pages exist only after a restart.
		pending: published.filter((id) => running && !running.published.includes(id)),
		restart: Boolean(running && needsRestart(running)),
	});
	/** What a server that started with `running` can show of this configuration. @param {Running} running */
	const during = (running) => resolveNavigation({
		navigation: sections.filter((id) => running.sections.includes(id)),
		homepage: { layout: !index || running.published.includes(index) ? layout : running.layout },
	});
	return { sections, published, layout, inactiveInputs, ordered, choices, includes, publishes, tagged, toggle, preview, during };
}
