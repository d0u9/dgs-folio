// The settings of the site that the form shows before the file has them. They are groups, which the button that
// adds a setting cannot make, so a site would find no place to write them.
import { logoPositions, resolveLogo } from '../lib/site-logo.mjs';
import { isGroup } from './config-names.js';
import { el, optionsOf } from './elements.js';
import { text } from './server.js';

const logoDefaults = resolveLogo();
const positionNames = { before: text('logo.before'), after: text('logo.after') };

// Each control hands its new value to `change`, or nothing when it was emptied.
const textBox = (value, change) => {
	const input = el('input', { type: 'text', value: value ?? '', placeholder: text('field.unset') });
	input.addEventListener('change', () => change(input.value.trim() || undefined));
	return input;
};
const positionChoice = (value, change) => {
	const select = el('select', {}, optionsOf(logoPositions.map((id) => ({ id, label: positionNames[id] }))));
	select.value = value ?? logoDefaults.position;
	select.addEventListener('change', () => change(select.value));
	return select;
};

// `control` builds the control of a setting; one without it gets that of its `initial` value.
const offered = {
	jobTitle: { en: { control: textBox }, zh: { control: textBox } },
	logo: { src: { control: textBox }, position: { control: positionChoice }, showName: { initial: logoDefaults.showName } },
};

/** What is offered at `path` of the site's configuration, if anything. */
export const offeredAt = ([root, group, name, ...deeper]) => (root === 'site' && deeper.length === 0 ? offered[group]?.[name] : undefined);
export const isOfferedGroup = ([root, group, ...deeper]) => root === 'site' && deeper.length === 0 && Object.hasOwn(offered, group ?? '');

/** The configuration with a place for every offered setting; `undefined` stands for one the file does not have. */
export const withOffered = (value) => {
	if (!isGroup(value.site)) return value;
	const site = { ...value.site };
	for (const [name, settings] of Object.entries(offered)) {
		if (site[name] !== undefined && !isGroup(site[name])) continue;
		site[name] = { ...Object.fromEntries(Object.keys(settings).map((key) => [key, undefined])), ...site[name] };
	}
	return { ...value, site };
};

/** Whether the file holds nothing of `value`, so there is nothing to delete. */
export const isUnset = (value) => value === undefined
	|| (isGroup(value) && Object.keys(value).length > 0 && Object.values(value).every((item) => item === undefined));
