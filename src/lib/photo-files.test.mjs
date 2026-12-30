import assert from 'node:assert/strict';
import test from 'node:test';
import { imagesIn, readCollectionGallery } from './photo-files.mjs';

test('lists the images of one directory, numbers in order', () => {
	const modules = { '/a/images/10.jpg': 'ten', '/a/images/2.jpg': 'two', '/ab/images/1.jpg': 'other' };
	assert.deepEqual(imagesIn(modules, '/a/images/'), [{ filename: '2.jpg', image: 'two' }, { filename: '10.jpg', image: 'ten' }]);
	assert.deepEqual(imagesIn(modules, '/none/'), []);
});

test('reads the gallery of a Collection, and lists nothing for an empty one', () => {
	const photo = { src: '1.jpg', hidden: true, en: { description: 'One' } };
	assert.deepEqual(readCollectionGallery(`{ // A comment.\n"cover": "1.jpg", "images": [${JSON.stringify(photo)}] }`, 'x'), { cover: '1.jpg', images: [photo] });
	for (const source of [undefined, '', ' \n', '{}', '{ "images": [] }']) assert.deepEqual(readCollectionGallery(source, 'x'), { cover: undefined, images: [] });
});

test('refuses the format a gallery had before, and names the file', () => {
	for (const source of ['{ "images": ["1.jpg"] }', '{ "images": [{ "src": "1.jpg" }], "captions": [] }', '{ "images": [null] }', '{ "images": [{ "filename": "1.jpg" }] }']) {
		assert.throws(() => readCollectionGallery(source, 'content/collection/example/gallery.jsonc'), /example\/gallery\.jsonc is not in the present format/, source);
	}
});
