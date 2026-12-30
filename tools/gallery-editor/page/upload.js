// Sending photographs to the server.
import { post, text } from './server.js';

/** The contents of a file, as a data URL. */
const readFile = (file) => new Promise((resolve, reject) => {
	const reader = new FileReader();
	reader.onload = () => resolve(reader.result);
	reader.onerror = reject;
	reader.readAsDataURL(file);
});

/** The images among the files that were chosen or dropped. */
export const imagesAmong = (files) => [...files].filter((file) => file.type.startsWith('image/'));

/**
 * Sends images one after another to `route`, with `target()` saying where each belongs. `say` gets what
 * is going on, and `added(filename, bytes)` the name each one was given.
 */
export const uploadImages = async (images, { route, target, say, added }) => {
	for (const file of images) {
		say(text('uploading', { filename: file.name }));
		const { filename } = await post(route, { ...target(), filename: file.name, data: await readFile(file) });
		added(filename, file.size);
	}
};
