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

/** @param {{ navigation?: Section[] }} config */
export function resolveNavigation({ navigation = sectionNames }) {
	if (!validNavigation(navigation)) throw new Error(`navigation must list each section at most once. Choose from ${sectionNames.join(', ')}.`);
	const enabled = new Set(navigation);
	const sections = Object.freeze([...enabled]);
	/** @param {Section} section */
	const includes = (section) => enabled.has(section);
	/** @param {Section} key @returns {key is TaggedSection} */
	const supportsTags = (key) => 'tags' in registry[key];
	const tagged = Object.freeze(sections.filter(supportsTags));
	/** @param {Section} section @param {boolean} on */
	const toggle = (section, on) => on === includes(section) ? sections
		: on ? [...sections, section] : sections.filter((id) => id !== section);
	const inactiveInputs = () => sectionNames.filter((key) => !includes(key)).flatMap((key) => {
		const item = registry[key];
		const feature = `./sections/${key}.ts`;
		return 'files' in item ? [feature, item.files] : [feature];
	});
	const ordered = () => sections.map((id) => ({ id, ...registry[id] }));
	const choices = () => [...sections, ...sectionNames.filter((key) => !includes(key))].map((section) => ({
		section, enabled: includes(section),
	}));
	/** @param {{ sections: readonly Section[], includes: typeof includes }} running */
	const needsRestart = (running) => sections.length !== running.sections.length || sections.some((id) => !running.includes(id));
	/** @param {{ sections: readonly Section[], includes: typeof includes }} [running] */
	const preview = (running) => ({
		visible: sections.filter((id) => !running || running.includes(id)),
		restart: Boolean(running && needsRestart(running)),
	});
	return { sections, inactiveInputs, ordered, choices, includes, tagged, toggle, preview };
}
