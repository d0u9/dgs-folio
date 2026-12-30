// The site's own words. Each language has one catalog in src/locales/; pages and components look a
// text up by its key and never choose between two strings themselves.
import en from '../locales/en.json' with { type: 'json' };
import zh from '../locales/zh.json' with { type: 'json' };
import { textsFrom } from './texts.mjs';

// Offered here too, so that a page has one import for its language. Astro orders a page's inline
// styles by the position of its imports, and a further import would move them.
export { languagePaths, languagePrefix } from './language-path.mjs';

/** @typedef {'en' | 'zh'} Language */
/** @typedef {import('./texts.mjs').Texts} Texts */

/** @type {Record<Language, { tag: string, messages: Record<string, string | Record<string, string>> }>} */
const locales = {
	en: { tag: 'en-AU', messages: en },
	zh: { tag: 'zh-CN', messages: zh },
};

/** The full language tag, for dates and metadata. @param {Language} lang */
export const localeTag = (lang) => locales[lang].tag;

/** The texts of one language. @param {Language} lang @returns {Texts} */
export const textsFor = (lang) => textsFrom(locales[lang].messages, { tag: locales[lang].tag, name: `the ${lang} catalog` });
