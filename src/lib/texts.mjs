/** @typedef {(key: string, values?: Record<string, string | number>) => string} Texts */

/**
 * Looks texts up in one catalog: a function from a key, and the values its `{placeholders}` take,
 * to the text. A message with several plural forms picks one by `count`. A missing key or value is
 * an error rather than something a reader sees.
 * @param {Record<string, string | Record<string, string>>} messages
 * @param {{ tag: string, name: string }} catalog the language tag, and what to call the catalog in an error
 * @returns {Texts}
 */
export const textsFrom = (messages, { tag, name }) => {
	const plural = new Intl.PluralRules(tag);
	return (key, values = {}) => {
		if (!Object.hasOwn(messages, key)) throw new Error(`No text "${key}" in ${name}`);
		const message = messages[key];
		const form = typeof message === 'string' ? message : message[plural.select(Number(values.count))] ?? message.other;
		return form.replace(/\{(\w+)\}/g, (_, placeholder) => {
			if (!Object.hasOwn(values, placeholder)) throw new Error(`The text "${key}" needs a value for {${placeholder}}`);
			return String(values[placeholder]);
		});
	};
};
