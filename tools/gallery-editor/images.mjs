// The photographs the Editor takes, measures and sends.
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { unlessMissing } from '../../src/lib/file-store.mjs';
import { EditorError } from './errors.mjs';

export const imagePattern = /\.(?:avif|gif|jpe?g|png|webp)$/i;

export const imageTypes = { '.avif': 'image/avif', '.gif': 'image/gif', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

export const validImageName = (filename) => typeof filename === 'string' && path.basename(filename) === filename && imagePattern.test(filename);

export const decodeImage = (dataUrl) => {
	const match = String(dataUrl ?? '').match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/s);
	return match ? Buffer.from(match[1], 'base64') : undefined;
};

// Byte sizes for the editor's photo lists. A file that vanishes between the listing and the stat
// is simply left out rather than failing the whole request.
export const imageSizes = async (directory, filenames) => Object.fromEntries(
	(await Promise.all(filenames.map(async (filename) => {
		const info = await unlessMissing(stat(path.join(directory, filename)));
		return info ? [filename, info.size] : undefined;
	}))).filter(Boolean));

// Read before the headers go out: once they have, a missing file can no longer be answered as an error.
export const sendImageFile = async (response, file) => {
	const source = await unlessMissing(readFile(file));
	if (!source) throw new EditorError(404, 'missing-image', 'The image is not on disk');
	response.writeHead(200, { 'content-type': imageTypes[path.extname(file).toLowerCase()], 'cache-control': 'private, max-age=3600' });
	return response.end(source);
};
