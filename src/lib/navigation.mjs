import { homeLayoutNames, resolveHomepage } from './homepage.mjs';

// Registration order is the default publication order when the author omits `publish`.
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
export const validPublish = (value = sectionNames) =>
	Array.isArray(value) && new Set(value).size === value.length && value.every((key) => typeof key === 'string' && Object.hasOwn(registry, key));

/** @param {readonly Section[]} one @param {readonly Section[]} other */
const sameSections = (one, other) => new Set(one).symmetricDifference(new Set(other)).size === 0;

/** @typedef {import('./homepage.mjs').HomeLayout} HomeLayout */
/** @typedef {{ publish?: readonly Section[], homepage?: import('./homepage.mjs').HomepageConfig }} NavigationConfig */
/**
 * `published` are the sections whose content has pages, `listed` those with a listing page of their own, and
 * `sections` those in the menu.
 * @typedef {{ sections: readonly Section[], listed: readonly Section[], published: readonly Section[], layout: HomeLayout }} Menu
 */

/** @param {Menu} menu */
function describeMenu({ sections, listed, published, layout }) {
	/** @param {Section} section */
	const lists = (section) => listed.includes(section);
	/** @param {Section} section */
	const publishes = (section) => published.includes(section);
	/** @param {Section} key @returns {key is TaggedSection} */
	const supportsTags = (key) => 'tags' in registry[key];
	const tagged = Object.freeze(published.filter(supportsTags));
	/** What `publish` becomes. @param {Section} section @param {boolean} on */
	const toggle = (section, on) => on === publishes(section) ? published
		: on ? [...published, section] : published.filter((id) => id !== section);
	const inactiveInputs = () => sectionNames.filter((key) => !publishes(key)).flatMap((key) => {
		const item = registry[key];
		const feature = `./sections/${key}.ts`;
		return 'files' in item ? [feature, item.files] : [feature];
	});
	const ordered = () => sections.map((id) => ({ id, ...registry[id] }));
	const choices = () => [...published, ...sectionNames.filter((key) => !publishes(key))].map((section) => ({
		section, enabled: publishes(section),
	}));
	/** Which sections have public pages. @param {Menu} [running] */
	const preview = (running) => ({
		visible: published.filter((id) => !running || running.published.includes(id)),
		// Published since the server started: the pages exist only after a restart.
		pending: published.filter((id) => running && !running.published.includes(id)),
		restart: Boolean(running && !(sameSections(listed, running.listed) && sameSections(published, running.published))),
	});
	return { sections, listed, published, layout, inactiveInputs, ordered, choices, lists, publishes, tagged, toggle, preview };
}

/** What the site publishes and what its menu shows. `needed` is the section the home page lists. The configuration has passed src/lib/site-schema.mjs.
 * @param {NavigationConfig} config */
export function resolveNavigation({ publish = sectionNames, homepage }) {
	const { layout, index, complete } = resolveHomepage(homepage);
	const published = Object.freeze([...publish]);
	const listed = Object.freeze(published.filter((section) => section !== complete));
	// The home page is the way to the section it lists, so the menu does not name it again.
	const sections = Object.freeze(published.filter((section) => section !== index));
	/** What a server that started with `running` can show of this configuration. @param {Menu} running */
	const during = (running) => describeMenu({
		published: published.filter((id) => running.published.includes(id)),
		listed: listed.filter((id) => running.listed.includes(id)),
		sections: sections.filter((id) => running.listed.includes(id)),
		layout: !index || running.published.includes(index) ? layout : running.layout,
	});
	const menu = describeMenu({ sections, listed, published, layout });
	/** Whether the setting at this path has an effect: another home page and a closed section wait unused.
	 * @param {readonly (string | number)[]} path */
	const uses = ([group, name]) => {
		if (group === 'homepage') return name === layout || !homeLayoutNames.some((other) => other === name);
		return group !== 'sections' || !sectionNames.some((key) => key === name) || menu.publishes(/** @type {Section} */ (name));
	};
	return { ...menu, during, uses, needed: index };
}
