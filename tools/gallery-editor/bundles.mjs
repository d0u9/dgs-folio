// Where a Writing or Journal bundle is, and which ids can name one.
import path from 'node:path';

export const contentTypes = new Set(['writing', 'journal']);

export const contentRoot = (root, type) => path.join(root, 'content', type);

export const validContentId = (id) => typeof id === 'string' && id && !id.includes('..') && !path.isAbsolute(id);

export const bundleDirectory = (root, type, id) => path.join(contentRoot(root, type), id);
