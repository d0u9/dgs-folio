// What a setting of a configuration file is called, how its value reads, and whether a search finds it.
// A setting is named by its path: the keys and positions that lead to it.
import { messages, text } from './server.js';

export const isGroup = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// The name and the explanation of a setting, by its path or by its own name.
const settingTexts = (name) => (Object.hasOwn(messages, `setting.${name}`) ? [text(`setting.${name}`), text(`setting.${name}.help`)] : undefined);
const providerNames = { google: 'Google Analytics', baidu: text('provider.baidu'), cnzz: text('provider.cnzz'), plausible: 'Plausible', umami: 'Umami', cloudflare: 'Cloudflare Web Analytics', custom: text('provider.custom') };
export const rawNameOf = (path) => String(path[path.length - 1] ?? text('config.root'));
const itemNameOf = (path, value) => {
	const index = Number(path[path.length - 1]);
	if (!Number.isInteger(index)) return null;
	if (value && typeof value === 'object' && !Array.isArray(value)) {
		if (value.provider) return providerNames[value.provider] ?? String(value.provider);
		for (const key of ['label', 'title', 'name', 'key', 'src', 'slug', 'text']) if (value[key]) return String(value[key]);
	}
	return text('config.item', { number: index + 1 });
};
export const describe = (path, value) => {
	const raw = rawNameOf(path);
	const itemName = itemNameOf(path, value);
	const [title, description = ''] = settingTexts(path.join('.')) ?? settingTexts(raw) ?? [raw, ''];
	return { raw, title: itemName ?? title, description: itemName ? '' : description, isItem: Boolean(itemName) };
};
export const countOf = (value) => (Array.isArray(value)
	? text('config.items', { count: value.length })
	: text('config.settings', { count: Object.keys(value).length }));
export const stateOf = (path, value) => {
	const name = rawNameOf(path);
	if (name === 'hidden') return value ? text('state.hidden') : text('state.shown');
	if (name === 'enabled' || name === 'enabledInDev') return value ? text('state.enabled') : text('state.disabled');
	return value ? text('state.on') : text('state.off');
};
export const searchTextOf = (path, value) => {
	const meta = describe(path, value);
	const identity = value && typeof value === 'object' && !Array.isArray(value)
		? ['provider', 'label', 'title', 'name', 'key', 'src', 'slug'].map((key) => value[key]).filter(Boolean).join(' ')
		: '';
	const scalar = value === null || typeof value !== 'object' ? String(value ?? '') : '';
	return `${path.join(' ')} ${meta.raw} ${meta.title} ${meta.description} ${identity} ${scalar}`.toLocaleLowerCase();
};
export const treeMatches = (path, value, query) => {
	if (!query || searchTextOf(path, value).includes(query)) return true;
	if (!value || typeof value !== 'object') return false;
	return (Array.isArray(value) ? value.map((item, index) => [index, item]) : Object.entries(value))
		.some(([name, item]) => treeMatches([...path, name], item, query));
};
