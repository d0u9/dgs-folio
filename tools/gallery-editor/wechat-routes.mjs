// Checking an article for WeChat and saving it as a draft, through the adapter in scripts/.
import path from 'node:path';
import process from 'node:process';
import { bundleDirectory, validContentId } from './bundles.mjs';
import { EditorError } from './errors.mjs';
import { readBody, sendJson } from './http.mjs';

// WeChat is an optional add-on. Loading the adapter lazily means removing it (or the
// package in packages/wechat-publisher/) costs this Editor its WeChat button, not its ability to start.
const wechatDraft = async () => {
	try {
		return await import('../../scripts/wechat-draft.mjs');
	} catch (error) {
		if (error?.code === 'ERR_MODULE_NOT_FOUND') throw new EditorError(501, 'wechat-not-installed', 'The WeChat publisher is not installed');
		throw error;
	}
};

export class WechatRoutes {
	#root;

	constructor({ root }) {
		this.#root = root;
	}

	/** Every endpoint of this concern, by method and path below the mount. */
	routes() {
		return [
			['GET /api/wechat/author', (exchange) => this.#sendWechatAuthor(exchange)],
			['POST /api/wechat/draft/check', (exchange) => this.#checkDraft(exchange)],
			['POST /api/wechat/draft/save', (exchange) => this.#saveDraft(exchange)],
		];
	}

	#loadLocalEnvironment() {
		try {
			process.loadEnvFile(path.join(this.#root, '.env'));
		} catch (error) {
			if (error?.code !== 'ENOENT') throw error;
		}
	}

	async #readWechatDraftPayload(request) {
		const payload = await readBody(request, 10_000_000);
		if (!validContentId(payload.id) || !['zh', 'en'].includes(payload.lang)) throw new EditorError(400, 'invalid-draft-choice', 'A draft needs a language and a Writing bundle');
		if (typeof payload.index !== 'string' || typeof payload.markdown !== 'string') throw new EditorError(400, 'invalid-draft-content', 'A draft needs the text of the bundle');
		if (payload.author !== undefined && (typeof payload.author !== 'string' || payload.author.length > 120)) throw new EditorError(400, 'invalid-author', 'The author is at most 120 characters of text');
		return {
			root: this.#root,
			bundleDirectory: bundleDirectory(this.#root, 'writing', payload.id),
			lang: payload.lang,
			indexSource: payload.index,
			markdownSource: payload.markdown,
			// An empty field means "use the configured default", which the adapter resolves.
			author: payload.author?.trim() || undefined,
		};
	}

	async #sendWechatAuthor({ response }) {
		return sendJson(response, 200, { author: (await wechatDraft()).defaultAuthor(this.#root) });
	}

	async #checkDraft({ request, response }) {
		const options = await this.#readWechatDraftPayload(request);
		return sendJson(response, 200, await (await wechatDraft()).checkWechatDraft(options));
	}

	async #saveDraft({ request, response }) {
		this.#loadLocalEnvironment();
		const options = await this.#readWechatDraftPayload(request);
		return sendJson(response, 200, await (await wechatDraft()).saveWechatDraft(options));
	}
}
