// Whether search engines may list a page. The page says so itself, with `noindex`, and src/components/SiteMeta.astro
// writes that into its head. The sitemap reads it from there, so it is not said a second time.
import { readFileSync } from 'node:fs';

/** Whether the finished page at `address` lets search engines list it. A page that is not there is an error.
 * @param {URL} dist the directory of the finished site @param {string} address */
export const isIndexed = (dist, address) => {
	const html = readFileSync(new URL(`.${new URL(address).pathname}index.html`, dist), 'utf8');
	return !/<meta name="robots" content="[^"]*\bnoindex\b/.test(html);
};
