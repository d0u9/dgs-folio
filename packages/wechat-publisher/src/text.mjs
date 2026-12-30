// What the command line says. Short texts are in locales/en/messages.json, the help in help.txt.
// The errors of the library are not here: they are for whoever calls it, not for a reader.
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`./locales/en/${file}`, import.meta.url), 'utf8');

export const messages = { ...JSON.parse(read('messages.json')), help: read('help.txt').replace(/\n$/, '') };

/** The text of `key`, with `values` in its `{placeholders}`. A missing key or value is an error. */
export const text = (key, values = {}) => {
	if (!Object.hasOwn(messages, key)) throw new Error(`No text "${key}"`);
	return messages[key].replace(/\{(\w+)\}/g, (_, name) => {
		if (!Object.hasOwn(values, name)) throw new Error(`The text "${key}" needs a value for {${name}}`);
		return String(values[name]);
	});
};
