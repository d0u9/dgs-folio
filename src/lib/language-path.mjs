/** What a page's address starts with in `lang`. English pages carry no prefix. */
export const languagePrefix = (lang) => (lang === 'zh' ? '/zh' : '');

/** The address of both versions of a page, from the address of either. */
export const languagePaths = (path) => {
	const en = path.replace(/^\/zh(?=\/|$)/, '') || '/';
	return { en, zh: `${languagePrefix('zh')}${en}` };
};
