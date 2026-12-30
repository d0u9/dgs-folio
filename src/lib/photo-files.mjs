import { parseJsonc } from './jsonc.mjs';

/**
 * What a gallery's configuration says about a photograph in one language.
 * @typedef {{ title?: string, description?: string, location?: string }} PhotoDetails
 */

/**
 * A photograph in the gallery.jsonc of a Collection. `hidden` keeps its entry and its position in the
 * file while leaving it off the site.
 * @typedef {{ src: string, hidden?: boolean, en?: PhotoDetails, zh?: PhotoDetails, capturedAt?: string }} CollectionPhoto
 */

/**
 * The images below `directory` among the modules a glob found, by filename, numbers in order.
 * @template Image
 * @param {Record<string, Image>} modules
 * @param {string} directory
 */
export const imagesIn = (modules, directory) => Object.entries(modules)
	.filter(([path]) => path.startsWith(directory))
	.map(([path, image]) => ({ filename: path.slice(directory.length), image }))
	.sort((a, b) => a.filename.localeCompare(b.filename, 'en', { numeric: true }));

/**
 * The cover and the photographs that the gallery.jsonc of a Collection lists. An empty file lists none.
 * @param {string | undefined} source
 * @param {string} file named in an error
 * @returns {{ cover?: string, images: CollectionPhoto[] }}
 */
export const readCollectionGallery = (source, file) => {
	const { cover, images = [], ...rest } = source?.trim() ? parseJsonc(source, file) : {};
	if ('captions' in rest || images.some((image) => typeof image?.src !== 'string')) {
		throw new Error(`${file} is not in the present format: \`images\` lists objects with a \`src\`, and each holds its own caption.`);
	}
	return { cover, images };
};
