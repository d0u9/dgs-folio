import { languagePrefix } from './language-path.mjs';

/** @type {import('./locale.mjs').Language[]} */
const languages = ['en', 'zh'];

/**
 * `getStaticPaths` for a page below `src/pages/[...lang]/`, which is how every page of the site exists
 * in both languages: each route once per language, below the prefix of that language. The page gets its
 * language as the prop `lang`. `routes` gives the routes of a page that has more than one.
 *
 * @param {() => Array<{ params?: object, props?: object }> | Promise<Array<{ params?: object, props?: object }>>} [routes]
 */
export const inBothLanguages = (routes = () => [{}]) => async () => {
	const all = await routes();
	return languages.flatMap((lang) => all.map(({ params, props }) => ({
		// Without a value the parameter leaves no segment in the address.
		params: { ...params, lang: languagePrefix(lang).slice(1) || undefined },
		props: { ...props, lang },
	})));
};
