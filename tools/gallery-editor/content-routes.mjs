// The Writing and Journal workspaces: their bundles, the images in them and the tags on offer.
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { unlessMissing, versionOf } from '../../src/lib/file-store.mjs';
import { frontmatterField } from '../../src/lib/frontmatter.mjs';
import { newBundle } from '../../src/lib/new-bundle.mjs';
import { isTimeZone, timeAt } from '../../src/lib/zoned-time.mjs';
import { bundleDirectory, contentRoot, contentTypes, validContentId } from './bundles.mjs';
import { EditorError } from './errors.mjs';
import { readBody, sendJson } from './http.mjs';
import { decodeImage, imagePattern, imageSizes, sendImageFile, validImageName } from './images.mjs';
import { readJsonc } from './jsonc-source.mjs';
import { listTags } from './tags.mjs';

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// True when a bundle source still points at images/<filename> -- a Markdown link, a `cover:`, or an
// entry in a journal's `images:` list. Anchored on the directory so that merely naming the file in
// prose does not count: only a path Astro will try to resolve can break the build.
const referencesImage = (markdown, filename) =>
	new RegExp(`images/${escapeRegExp(filename)}(?![\\w.-])`).test(markdown);

// The Markdown files of a bundle, in the order its version covers them.
const bundleFiles = ['index', 'en', 'zh'];

const contentIdPatterns = {
	writing: /^\d{6}-[^/\\\u0000-\u001f\u007f]+$/u,
	journal: /^\d{4}\/\d{6}-\d{4}$/,
};

const contentIdHints = {
	writing: 'A Writing directory is named YYMMDD-name',
	journal: 'A Journal directory is named YYYY/YYMMDD-HHMM',
};

export class ContentRoutes {
	#root;
	#store;

	constructor({ root, store }) {
		this.#root = root;
		this.#store = store;
	}

	/** Every endpoint of this concern, by method and path below the mount. */
	routes() {
		return [
			['GET /api/tags', (exchange) => this.#sendTags(exchange)],
			['GET /api/content', (exchange) => this.#sendContentList(exchange)],
			['GET /api/content/item', (exchange) => this.#openContent(exchange)],
			['POST /api/content/item', (exchange) => this.#saveContent(exchange)],
			['POST /api/content/rename', (exchange) => this.#renameContent(exchange)],
			['POST /api/content/delete', (exchange) => this.#deleteContent(exchange)],
			['POST /api/content/create', (exchange) => this.#createContent(exchange)],
			['POST /api/content/upload', (exchange) => this.#uploadContentImage(exchange)],
			['POST /api/content/delete-image', (exchange) => this.#deleteContentImage(exchange)],
			['GET /content-image', (exchange) => this.#sendContentImage(exchange)],
		];
	}

	async #listContent(type) {
		if (!contentTypes.has(type)) throw new EditorError(400, 'unknown-content-type', 'Unknown content type');
		if (type === 'writing') {
			// The editor groups Writing into published / draft / archived boxes, so each entry carries
			// the two flags from its index.md. A bundle without index.md counts as published, matching
			// the schema defaults.
			const directories = (await readdir(contentRoot(this.#root, type), { withFileTypes: true })).filter((entry) => entry.isDirectory());
			const entries = await Promise.all(directories.map(async ({ name }) => {
				const index = await unlessMissing(readFile(path.join(contentRoot(this.#root, type), name, 'index.md'), 'utf8')) ?? '';
				return {
					id: name,
					label: name,
					draft: frontmatterField(index, 'draft') === 'true',
					archived: frontmatterField(index, 'archived') === 'true',
				};
			}));
			return entries.sort((a, b) => b.id.localeCompare(a.id, 'en', { numeric: true }));
		}
		const results = [];
		for (const year of await readdir(contentRoot(this.#root, type), { withFileTypes: true })) {
			if (!year.isDirectory()) continue;
			for (const entry of await readdir(path.join(contentRoot(this.#root, type), year.name), { withFileTypes: true })) {
				if (entry.isDirectory()) results.push({ id: `${year.name}/${entry.name}`, label: `${year.name} / ${entry.name}` });
			}
		}
		return results.sort((a, b) => b.id.localeCompare(a.id, 'en', { numeric: true }));
	}

	async #readContentBundle(type, id) {
		if (!contentTypes.has(type) || !validContentId(id)) throw new EditorError(400, 'invalid-bundle', 'Invalid content bundle');
		const directory = bundleDirectory(this.#root, type, id);
		const imagesDirectory = path.join(directory, 'images');
		const images = (await unlessMissing(readdir(imagesDirectory)) ?? [])
			.filter((filename) => imagePattern.test(filename))
			.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
		const [index, en, zh] = await Promise.all(bundleFiles.map((key) => readFile(path.join(directory, `${key}.md`), 'utf8')));
		const timeZone = await this.#readTimeZone();
		return {
			type, id, images, imageSizes: await imageSizes(imagesDirectory, images),
			// Dates typed without an offset are read in this zone. Without one the form asks for the offset.
			timeZone: isTimeZone(timeZone) ? timeZone : '',
			index, en, zh, version: versionOf(index, en, zh),
		};
	}

	async #readTimeZone() {
		return (await readJsonc(path.join(this.#root, 'content/site.config.jsonc'))).site?.timezone;
	}

	async #renameContentBundle(type, id, newId) {
		if (!contentTypes.has(type) || !validContentId(id) || !validContentId(newId)) throw new EditorError(400, 'invalid-bundle', 'Invalid content bundle');
		if (!contentIdPatterns[type].test(newId)) throw new EditorError(400, `invalid-${type}-id`, contentIdHints[type]);
		const from = bundleDirectory(this.#root, type, id);
		const to = bundleDirectory(this.#root, type, newId);
		if (from === to) return this.#readContentBundle(type, newId);
		if (!await unlessMissing(stat(from))) throw new EditorError(404, 'bundle-not-found', `Content bundle not found: ${id}`);
		await this.#store.moveDirectory(from, to);
		return this.#readContentBundle(type, newId);
	}

	async #createContentBundle(type, slug) {
		if (!contentTypes.has(type)) throw new EditorError(400, 'unknown-content-type', 'Unknown content type');
		if (type === 'writing' && !/^[^/\\\u0000-\u001f\u007f]+$/u.test(slug ?? '')) throw new EditorError(400, 'invalid-writing-name', 'A Writing name is not empty and holds no path separator or control character');
		const timeZone = await this.#readTimeZone();
		if (!timeZone) throw new EditorError(409, 'missing-timezone', 'site.timezone is missing from content/site.config.jsonc');
		if (!isTimeZone(timeZone)) throw new EditorError(409, 'invalid-timezone', `Unknown site.timezone in content/site.config.jsonc: ${timeZone}`);
		const { id, files } = await newBundle(this.#root, type, { time: timeAt(timeZone), name: slug });
		await this.#store.createBundle(bundleDirectory(this.#root, type, id), files);
		return this.#readContentBundle(type, id);
	}

	async #sendTags({ response }) {
		return sendJson(response, 200, await listTags(this.#root));
	}

	async #sendContentList({ response, url }) {
		return sendJson(response, 200, await this.#listContent(url.searchParams.get('type')));
	}

	async #openContent({ response, url }) {
		return sendJson(response, 200, await this.#readContentBundle(url.searchParams.get('type'), url.searchParams.get('id')));
	}

	async #saveContent({ request, response }) {
		const payload = await readBody(request, 10_000_000);
		if (!contentTypes.has(payload.type) || !validContentId(payload.id)) throw new EditorError(400, 'invalid-bundle', 'Invalid content bundle');
		const directory = bundleDirectory(this.#root, payload.type, payload.id);
		if (bundleFiles.some((key) => typeof payload[key] !== 'string')) throw new EditorError(400, 'incomplete-bundle', 'A bundle is saved with all three of its Markdown files');
		const version = await this.#store.replaceFiles(bundleFiles.map((key) => ({ path: path.join(directory, `${key}.md`), data: payload[key] })), payload.version);
		return sendJson(response, 200, { ok: true, path: path.relative(this.#root, directory), version });
	}

	async #renameContent({ request, response }) {
		const payload = await readBody(request);
		return sendJson(response, 200, await this.#renameContentBundle(payload.type, payload.id, payload.newId));
	}

	// Removes the whole bundle: the three Markdown files, images/, and the directory itself.
	// The editor asks for confirmation first; git is the only way back for tracked files.
	async #deleteContent({ request, response }) {
		const payload = await readBody(request);
		if (!contentTypes.has(payload.type) || !validContentId(payload.id)) throw new EditorError(400, 'invalid-bundle', 'Invalid content bundle');
		const directory = bundleDirectory(this.#root, payload.type, payload.id);
		// `validContentId` already rejects `..`, but the delete is destructive enough to
		// double-check that the resolved path is really inside this collection.
		if (!path.resolve(directory).startsWith(path.resolve(contentRoot(this.#root, payload.type)) + path.sep)) throw new EditorError(400, 'invalid-bundle', 'Invalid content bundle');
		if (!(await unlessMissing(stat(directory)))?.isDirectory()) throw new EditorError(404, 'directory-not-found', `Directory not found: ${payload.id}`, { id: payload.id });
		await this.#store.removeDirectory(directory);
		return sendJson(response, 200, { deleted: path.relative(this.#root, directory) });
	}

	async #createContent({ request, response }) {
		const payload = await readBody(request);
		return sendJson(response, 201, await this.#createContentBundle(payload.type, payload.slug));
	}

	async #uploadContentImage({ request, response }) {
		const payload = await readBody(request, 80_000_000);
		if (!contentTypes.has(payload.type) || !validContentId(payload.id) || !validImageName(payload.filename)) throw new EditorError(400, 'invalid-image-upload', 'Invalid image upload');
		const data = decodeImage(payload.data);
		if (!data) throw new EditorError(400, 'invalid-image-data', 'Invalid image data');
		const directory = path.join(bundleDirectory(this.#root, payload.type, payload.id), 'images');
		const filename = await this.#store.addFile(directory, payload.filename, data);
		return sendJson(response, 201, { filename });
	}

	// Refuses while anything still points at the file. Astro resolves `cover:`, the journal
	// `images:` list, and Markdown image links against the bundle, so a reference left
	// behind is not a stale mention -- it fails the build.
	async #deleteContentImage({ request, response }) {
		const payload = await readBody(request);
		if (!contentTypes.has(payload.type) || !validContentId(payload.id) || !validImageName(payload.filename)) throw new EditorError(400, 'invalid-image', 'Invalid image');
		const directory = bundleDirectory(this.#root, payload.type, payload.id);
		const file = path.join(directory, 'images', payload.filename);
		if (!await unlessMissing(stat(file))) throw new EditorError(404, 'image-not-found', `Not in images/: ${payload.filename}`, { filename: payload.filename });
		const sources = await Promise.all(['index', 'en', 'zh'].map(async (key) => [`${key}.md`, await readFile(path.join(directory, `${key}.md`), 'utf8')]));
		const referenced = sources.filter(([, markdown]) => referencesImage(markdown, payload.filename)).map(([name]) => name);
		if (referenced.length) throw new EditorError(409, 'image-in-use', `Still used by ${referenced.join(', ')}`, { files: referenced.join('、') });
		await this.#store.removeFile(file);
		return sendJson(response, 200, await this.#readContentBundle(payload.type, payload.id));
	}

	async #sendContentImage({ response, url }) {
		const type = url.searchParams.get('type');
		const id = url.searchParams.get('id');
		const filename = url.searchParams.get('filename') ?? '';
		if (!contentTypes.has(type) || !validContentId(id) || !validImageName(filename)) throw new EditorError(400, 'invalid-image', 'Invalid image');
		return sendImageFile(response, path.join(bundleDirectory(this.#root, type, id), 'images', filename));
	}
}
