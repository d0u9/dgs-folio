// The Collection and Project workspaces: which photographs a gallery shows, in which order.
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { unlessMissing, versionOf } from '../../src/lib/file-store.mjs';
import { frontmatterField } from '../../src/lib/frontmatter.mjs';
import { collectionAddress, slugOf } from '../../src/lib/page-address.mjs';
import { findGalleries } from './editable-files.mjs';
import { EditorError } from './errors.mjs';
import { readBody, sendJson } from './http.mjs';
import { decodeImage, imagePattern, imageSizes, sendImageFile, validImageName } from './images.mjs';
import { jsoncErrors, parseTyped } from './jsonc-source.mjs';

const cleanLanguage = (value = {}) => Object.fromEntries(
	['title', 'description', 'location']
		.map((key) => [key, typeof value[key] === 'string' ? value[key].trim() : ''])
		.filter(([, value]) => value),
);

const galleryComment = '// Edit with `pnpm content:edit`. Array order controls the public gallery sequence.';

const serializeGallery = (definition, payload) => {
	const images = payload.images.map((image) => {
		const en = cleanLanguage(image.en);
		const zh = cleanLanguage(image.zh);
		if (definition.kind === 'collection') return {
			src: image.filename,
			...(image.hidden ? { hidden: true } : {}),
			...(Object.keys(en).length ? { en } : {}),
			...(Object.keys(zh).length ? { zh } : {}),
			...(image.capturedAt?.trim() ? { capturedAt: image.capturedAt.trim() } : {}),
		};
		return {
			filename: image.filename,
			...(image.hidden ? { hidden: true } : {}),
			...(image.capturedAt?.trim() ? { capturedAt: image.capturedAt.trim() } : {}),
			...(Object.keys(en).length || Object.keys(zh).length ? { details: {
				...(Object.keys(en).length ? { en } : {}),
				...(Object.keys(zh).length ? { zh } : {}),
			} } : {}),
		};
	});
	const value = {
		cover: payload.cover || images[0]?.src || images[0]?.filename || '',
		images,
	};
	// `slice` drops the braces JSON.stringify adds, keeping the two-space indentation of the fields.
	const body = JSON.stringify(value, null, 2).slice(2, -2);
	return `{\n  ${galleryComment}\n${body}\n}\n`;
};

export class GalleryRoutes {
	#root;
	#store;

	constructor({ root, store }) {
		this.#root = root;
		this.#store = store;
	}

	/** Every endpoint of this concern, by method and path below the mount. */
	routes() {
		return [
			['GET /api/galleries', (exchange) => this.#sendGalleryList(exchange)],
			['GET /api/gallery', (exchange) => this.#openGallery(exchange)],
			['POST /api/gallery', (exchange) => this.#saveGallery(exchange)],
			['POST /api/gallery/delete', (exchange) => this.#deleteGalleryImage(exchange)],
			['POST /api/gallery/upload', (exchange) => this.#uploadGalleryImage(exchange)],
			['GET /image', (exchange) => this.#sendGalleryImage(exchange)],
		];
	}

	async #findDefinition(id) {
		return (await findGalleries(this.#root)).find((item) => item.id === id);
	}

	async #readGallery(definition) {
		const configPath = path.join(this.#root, definition.config);
		// A gallery without a file yet shows every image in filename order.
		const source = await unlessMissing(readFile(configPath, 'utf8'));
		const json = source?.trim() ? source : '{}';
		const config = parseTyped(json) ?? {};
		if (jsoncErrors(json).length > 0) throw new EditorError(409, 'invalid-gallery', `${definition.config} is not valid JSON`);
		const filenames = (await readdir(path.join(this.#root, definition.images)))
			.filter((filename) => imagePattern.test(filename));
		const available = new Set(filenames);
		const filenameOf = (entry) => typeof entry === 'string' ? entry : (entry.src ?? entry.filename);
		const configuredImages = config.images ?? [];
		// Reported, never repaired here: an image may be missing only for now, and opening a gallery
		// must not cost its caption. Saving is what drops the entry.
		const missingImages = [...new Set([...configuredImages.map(filenameOf), config.cover])].filter((filename) => filename && !available.has(filename));
		const configured = new Map((config.images ?? []).map((entry) => [
			filenameOf(entry), entry,
		]));
		const ordered = [
			...(config.images ?? []).map((entry) => typeof entry === 'string' ? entry : (entry.src ?? entry.filename)),
			...filenames.filter((filename) => !configured.has(filename)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
		].filter((filename, index, all) => filename && filenames.includes(filename) && all.indexOf(filename) === index);
		let publicPath = definition.publicPath;
		if (!publicPath && definition.bundle) {
			const index = await unlessMissing(readFile(path.join(this.#root, definition.bundle, 'index.md'), 'utf8')) ?? '';
			publicPath = collectionAddress(slugOf(frontmatterField(index, 'urlSlug'), path.basename(definition.bundle)), 'en');
		}
		return {
			id: definition.id,
			label: definition.label,
			kind: definition.kind,
			configPath: definition.config,
			publicPath,
			source: source ?? '',
			version: versionOf(source),
			missingImages,
			imageSizes: await imageSizes(path.join(this.#root, definition.images), ordered),
			cover: (available.has(config.cover) ? config.cover : ordered[0]) ?? '',
			images: ordered.map((filename) => {
				const entry = configured.get(filename) ?? {};
				const details = definition.kind === 'collection' ? entry : (entry.details ?? {});
				return {
					filename,
					hidden: entry.hidden === true,
					capturedAt: entry.capturedAt ?? '',
					en: { title: details.en?.title ?? '', description: details.en?.description ?? '', location: details.en?.location ?? '' },
					zh: { title: details.zh?.title ?? '', description: details.zh?.description ?? '', location: details.zh?.location ?? '' },
				};
			}),
		};
	}

	async #sendGalleryList({ response }) {
		return sendJson(response, 200, (await findGalleries(this.#root)).map(({ id, label, kind }) => ({ id, label, kind })));
	}

	async #openGallery({ response, url }) {
		const definition = await this.#findDefinition(url.searchParams.get('id'));
		if (!definition) throw new EditorError(404, 'unknown-gallery', 'Unknown gallery');
		return sendJson(response, 200, await this.#readGallery(definition));
	}

	async #saveGallery({ request, response }) {
		const payload = await readBody(request);
		const definition = await this.#findDefinition(payload.id);
		if (!definition || !Array.isArray(payload.images)) throw new EditorError(400, 'invalid-gallery-data', 'Invalid gallery data');
		const available = new Set((await readdir(path.join(this.#root, definition.images))).filter((name) => imagePattern.test(name)));
		if (payload.images.some((image) => !available.has(image.filename))) throw new EditorError(400, 'unknown-gallery-image', 'Gallery contains an unknown image');
		const written = serializeGallery(definition, payload);
		const version = await this.#store.replaceFiles([{ path: definition.config, data: written }], payload.version);
		return sendJson(response, 200, { ok: true, path: definition.config, source: written, version });
	}

	// Deleting takes the editor's current state so unsaved edits are not lost, and refuses
	// the two cases that would leave the site unbuildable.
	async #deleteGalleryImage({ request, response }) {
		const payload = await readBody(request);
		const definition = await this.#findDefinition(payload.id);
		if (!definition || !Array.isArray(payload.images) || typeof payload.filename !== 'string') throw new EditorError(400, 'invalid-gallery-data', 'Invalid gallery data');
		if (!validImageName(payload.filename)) throw new EditorError(400, 'invalid-image', 'Invalid image');
		const remaining = payload.images.filter((image) => image.filename !== payload.filename);
		if (remaining.length === payload.images.length) throw new EditorError(400, 'not-in-gallery', `Not in this gallery: ${payload.filename}`, { filename: payload.filename });
		if (payload.cover === payload.filename) throw new EditorError(400, 'image-is-cover', 'The image is the cover');
		if (!remaining.some((image) => !image.hidden)) throw new EditorError(400, 'last-visible-image', 'No visible image would be left');
		const file = path.join(this.#root, definition.images, payload.filename);
		await stat(file);
		await this.#store.removeListedFile(file, { path: definition.config, data: serializeGallery(definition, { ...payload, images: remaining }) }, payload.version);
		return sendJson(response, 200, { ok: true, path: definition.config, deleted: payload.filename });
	}

	async #uploadGalleryImage({ request, response }) {
		const payload = await readBody(request, 80_000_000);
		const definition = await this.#findDefinition(payload.id);
		if (!definition || !validImageName(payload.filename)) throw new EditorError(400, 'invalid-image-upload', 'Invalid image upload');
		// The website reads no GIF in a gallery, and one that is listed there stops the build.
		if (/\.gif$/i.test(payload.filename)) throw new EditorError(400, 'gif-in-gallery', 'A gallery holds no GIF');
		const data = decodeImage(payload.data);
		if (!data) throw new EditorError(400, 'invalid-image-data', 'Invalid image data');
		const directory = path.join(this.#root, definition.images);
		const filename = await this.#store.addFile(directory, payload.filename, data);
		return sendJson(response, 201, { filename });
	}

	async #sendGalleryImage({ response, url }) {
		const definition = await this.#findDefinition(url.searchParams.get('id'));
		const filename = url.searchParams.get('filename') ?? '';
		if (!definition || !validImageName(filename)) throw new EditorError(400, 'invalid-image', 'Invalid image');
		return sendImageFile(response, path.join(this.#root, definition.images, filename));
	}
}
