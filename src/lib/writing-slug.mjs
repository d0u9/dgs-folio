/**
 * The public URL segment of a Writing bundle: `urlSlug` when it states one, otherwise the bundle
 * directory name without its date prefix. Setting `urlSlug` lets a bundle be renamed without
 * changing its URL; `auto` states none. The Editor loads this file in the browser too.
 */
export const writingSlug = (bundleName, urlSlug) =>
	(urlSlug && urlSlug !== 'auto' ? urlSlug : bundleName.replace(/^\d{6}-/, ''));
