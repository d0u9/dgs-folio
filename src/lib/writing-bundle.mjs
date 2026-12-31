// What a remark plugin knows of a Writing bundle: Markdown is compiled without the content collection, so
// it goes by the files.
import { basename, resolve } from 'node:path';
import { frontmatterField } from './frontmatter.mjs';
import { writingSlug } from './writing-slug.mjs';

const writingRoot = `${resolve('content/writing')}/`;

/** @param {string} path */
export const isInWriting = (path) => resolve(path).startsWith(writingRoot);

/** The public name of the bundle in `directory`, whose index.md holds `index`.
 * @param {string} directory @param {string} index */
export const bundleSlug = (directory, index) => writingSlug(basename(directory), frontmatterField(index, 'urlSlug'));
