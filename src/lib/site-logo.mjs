// The picture in the header, beside the name of the site or in its place. src/lib/site-schema.mjs says what the
// setting may hold; what comes here has passed it. The form of the Editor runs this file in the browser.

/** Where the picture can stand, seen from the name; the first is the default. */
export const logoPositions = Object.freeze(/** @type {const} */ (['before', 'after']));

/** @typedef {{ src?: string, position?: typeof logoPositions[number], showName?: boolean }} LogoConfig */

/** What the header shows. Without a picture there is only the name, whatever else is set.
 * @param {LogoConfig} [logo] */
export function resolveLogo({ src, position = logoPositions[0], showName = true } = {}) {
	return src ? { src: encodeURI(src), position, showName } : { src: undefined, position, showName: true };
}
