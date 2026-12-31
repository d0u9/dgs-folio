// The configuration and template workspaces: text files that are edited as they are.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { applyEdits, modify } from 'jsonc-parser';
import { unlessMissing, versionOf } from '../../src/lib/file-store.mjs';
import { findConfigFiles } from './editable-files.mjs';
import { resolveNavigation, validNavigation } from '../../src/lib/navigation.mjs';
import { homeLayoutNames, homepageProblem } from '../../src/lib/homepage.mjs';
import { EditorError } from './errors.mjs';
import { readBody, sendJson } from './http.mjs';
import { editSectionList, jsoncErrors, parseTyped, readJsonc } from './jsonc-source.mjs';

// Config files are hand-maintained and not uniformly indented, so a value the form inserts follows
// whatever the file already uses rather than reformatting it.
const indentationOf = (source) => {
	const indent = source.match(/\n([ \t]+)\S/)?.[1] ?? '  ';
	return { insertSpaces: !indent.startsWith('\t'), tabSize: indent.startsWith('\t') ? 1 : indent.length, eol: '\n' };
};

/** Refuses a site configuration that would stop the build. */
const checkSite = (site) => {
	if (!site || Array.isArray(site) || typeof site !== 'object' || !validNavigation(site.navigation)) {
		throw new EditorError(400, 'invalid-navigation', 'Invalid navigation in site.config.jsonc');
	}
	const problem = homepageProblem(site.homepage);
	if (problem === 'homepage') throw new EditorError(400, 'invalid-homepage', 'homepage in site.config.jsonc is not an object');
	if (problem === 'layout') throw new EditorError(400, 'invalid-home-layout', 'Invalid homepage.layout in site.config.jsonc', { layouts: homeLayoutNames.join(', ') });
	if (problem === 'recentWriting') throw new EditorError(400, 'invalid-recent-writing', 'Invalid homepage.recentWriting in site.config.jsonc');
};

const templateFiles = ['writing', 'journal'].flatMap((type) => ['index', 'zh', 'en'].map((language) => ({
	id: `${type}-${language}`,
	label: `${type === 'writing' ? 'Writing' : 'Journal'} · ${language}.md`,
	path: `templates/${type}/${language}.md`,
})));

export class ConfigRoutes {
	#root;
	#store;
	#running;

	constructor({ root, store, navigation }) {
		this.#root = root;
		this.#store = store;
		this.#running = navigation;
	}

	/** Every endpoint of this concern, by method and path below the mount. */
	routes() {
		return [
			['GET /api/sections', ({ response }) => this.#sections(response)],
			['GET /api/configs', (exchange) => this.#sendConfigList(exchange)],
			['GET /api/configs/broken', (exchange) => this.#sendBrokenConfigs(exchange)],
			['GET /api/config', (exchange) => this.#openConfig(exchange)],
			['POST /api/config/edit', (exchange) => this.#editConfigText(exchange)],
			['POST /api/config', (exchange) => this.#saveConfig(exchange)],
			['GET /api/templates', (exchange) => this.#sendTemplateList(exchange)],
			['GET /api/template', (exchange) => this.#openTemplate(exchange)],
			['POST /api/template', (exchange) => this.#saveTemplate(exchange)],
		];
	}

	async #sections(response) {
		const config = await readJsonc(path.join(this.#root, 'content/site.config.jsonc'));
		checkSite(config);
		return sendJson(response, 200, resolveNavigation(config).preview(this.#running));
	}

	async #sendConfigList({ response }) {
		return sendJson(response, 200, await findConfigFiles(this.#root));
	}

	// Read when asked, so a file repaired since the Editor started is no longer listed.
	async #sendBrokenConfigs({ response }) {
		const checked = await Promise.all((await findConfigFiles(this.#root)).map(async ({ path: file }) => {
			const source = await unlessMissing(readFile(path.join(this.#root, file), 'utf8'));
			return source?.trim() && jsoncErrors(source).length > 0 ? file : undefined;
		}));
		return sendJson(response, 200, checked.filter(Boolean));
	}

	async #openConfig({ response, url }) {
		const entry = (await findConfigFiles(this.#root)).find((item) => item.id === url.searchParams.get('id'));
		if (!entry) throw new EditorError(404, 'unknown-config', 'Unknown config file');
		const source = await readFile(path.join(this.#root, entry.path), 'utf8');
		return sendJson(response, 200, { ...entry, source, value: parseTyped(source) ?? null, version: versionOf(source) });
	}

	// The form pane edits one value at a time and needs the file back with its comments and
	// its layout intact, so the rewrite happens here where jsonc-parser is. Nothing is
	// written to disk: the answer is text for the editor buffer, which the Save button posts
	// like any hand-typed change.
	async #editConfigText({ request, response }) {
		const payload = await readBody(request);
		if (typeof payload.source !== 'string' || !Array.isArray(payload.path)) throw new EditorError(400, 'invalid-edit', 'Invalid edit');
		if (jsoncErrors(payload.source).length > 0) throw new EditorError(400, 'config-not-json', 'The text is not valid JSON, so the form cannot edit it');
		// An empty path asks only for a reading of the text, which is how the form catches up
		// after the file has been edited by hand.
		if (payload.path.length === 0) return sendJson(response, 200, { source: payload.source, value: parseTyped(payload.source) ?? null });
		const list = payload.path.length === 1 && payload.path[0] === 'navigation' && validNavigation(payload.value) && Array.isArray(payload.value);
		const preserved = list ? editSectionList(payload.source, payload.path, payload.value) : undefined;
		const source = preserved ?? applyEdits(payload.source, modify(payload.source, payload.path, payload.value === undefined ? undefined : payload.value, {
			formattingOptions: indentationOf(payload.source),
			isArrayInsertion: payload.insert === true,
		}));
		return sendJson(response, 200, { source, value: parseTyped(source) ?? null });
	}

	async #saveConfig({ request, response }) {
		const payload = await readBody(request);
		const entry = (await findConfigFiles(this.#root)).find((item) => item.id === payload.id);
		if (!entry || typeof payload.source !== 'string') throw new EditorError(400, 'invalid-config-data', 'Invalid config data');
		// A broken config file breaks every page, so refuse to write one that will not parse.
		const errors = jsoncErrors(payload.source);
		if (errors.length > 0) {
			const line = payload.source.slice(0, errors[0].offset).split('\n').length;
			throw new EditorError(400, 'config-error-line', `Not valid JSON near line ${line}`, { line });
		}
		const site = entry.kind === 'site' ? parseTyped(payload.source) : undefined;
		if (entry.kind === 'site') checkSite(site);
		const version = await this.#store.replaceFiles([{ path: entry.path, data: payload.source }], payload.version);
		return sendJson(response, 200, { ok: true, path: entry.path, version, restart: site ? resolveNavigation(site).preview(this.#running).restart : false });
	}

	async #sendTemplateList({ response }) {
		return sendJson(response, 200, templateFiles);
	}

	async #openTemplate({ response, url }) {
		const entry = templateFiles.find((item) => item.id === url.searchParams.get('id'));
		if (!entry) throw new EditorError(404, 'unknown-template', 'Unknown template file');
		const source = await readFile(path.join(this.#root, entry.path), 'utf8');
		return sendJson(response, 200, { ...entry, source, version: versionOf(source) });
	}

	async #saveTemplate({ request, response }) {
		const payload = await readBody(request);
		const entry = templateFiles.find((item) => item.id === payload.id);
		if (!entry || typeof payload.source !== 'string') throw new EditorError(400, 'invalid-template-data', 'Invalid template data');
		const version = await this.#store.replaceFiles([{ path: entry.path, data: payload.source }], payload.version);
		return sendJson(response, 200, { ok: true, path: entry.path, version });
	}
}
