// The publishing workspace: staging, committing, updating and pushing.
import path from 'node:path';
import { EditorError } from './errors.mjs';
import { readBody, sendJson } from './http.mjs';
import { imagePattern, imageTypes } from './images.mjs';
import { Remote } from './remote.mjs';
import { Repository } from './repository.mjs';

export class GitRoutes {
	#git;
	#store;
	#repository;
	#remote;

	/** `runner` comes from createGit. */
	constructor({ root, store, runner }) {
		this.#git = runner.git;
		this.#store = store;
		this.#repository = new Repository(root, runner);
		this.#remote = new Remote(runner, this.#repository);
	}

	/** Every endpoint of this concern, by method and path below the mount. */
	routes() {
		return [
			['GET /api/git/status', (exchange) => this.#sendGitStatus(exchange)],
			['GET /api/git/diff', (exchange) => this.#sendGitDiff(exchange)],
			['GET /api/git/image', (exchange) => this.#sendGitImage(exchange)],
			['POST /api/git/stage', (exchange) => this.#stageFiles(exchange)],
			['POST /api/git/unstage', (exchange) => this.#unstageFiles(exchange)],
			['POST /api/git/discard', (exchange) => this.#discardFiles(exchange)],
			['POST /api/git/commit', (exchange) => this.#commitStaged(exchange)],
			['POST /api/git/update', (exchange) => this.#updateBranch(exchange)],
			['POST /api/git/push', (exchange) => this.#pushBranch(exchange)],
		];
	}

	async #sendGitStatus({ response }) {
		return sendJson(response, 200, await this.#repository.readGitStatus());
	}

	async #sendGitDiff({ response, url }) {
		return sendJson(response, 200, await this.#repository.readGitDiff(url.searchParams.get('file') ?? '', url.searchParams.get('area') ?? '', url.searchParams.get('full') === 'true'));
	}

	async #sendGitImage({ response, url }) {
		const file = url.searchParams.get('file') ?? '';
		const area = url.searchParams.get('area') ?? '';
		const side = url.searchParams.get('side') ?? '';
		if (!['changes', 'staged'].includes(area) || !['left', 'right'].includes(side) || !imagePattern.test(file)) throw new EditorError(400, 'invalid-image-diff', 'Not one side of a changed image');
		await this.#repository.safeGitFile(file, area);
		const source = await this.#repository.readGitImageVersion(file, area, side);
		if (!source) throw new EditorError(404, 'no-image-version', 'This version holds no image');
		response.writeHead(200, { 'content-type': imageTypes[path.extname(file).toLowerCase()], 'cache-control': 'no-store' });
		return response.end(source);
	}

	async #readGitTargets(payload, area) {
		if (payload.directory) return [await this.#repository.safeGitDirectory(payload.directory, area)];
		const files = payload.files ?? [payload.file];
		await this.#repository.safeGitFiles(files, area);
		return files;
	}

	async #stageFiles({ request, response }) {
		const payload = await readBody(request);
		const targets = await this.#readGitTargets(payload, 'changes');
		await this.#git('add', '--', ...targets);
		return sendJson(response, 200, await this.#repository.readGitStatus());
	}

	async #unstageFiles({ request, response }) {
		const payload = await readBody(request);
		const targets = await this.#readGitTargets(payload, 'staged');
		await this.#git('restore', '--staged', '--', ...targets);
		return sendJson(response, 200, await this.#repository.readGitStatus());
	}

	// Discarding is the one destructive Git action here: tracked files go back to the
	// index version, untracked files are deleted outright. The editor confirms first.
	async #discardFiles({ request, response }) {
		const payload = await readBody(request);
		const status = await this.#repository.readGitStatus();
		const directory = payload.directory ? await this.#repository.safeGitDirectory(payload.directory, 'changes') : undefined;
		const entries = directory
			? status.changes.filter(({ path: file }) => file === directory || file.startsWith(`${directory}/`))
			: await this.#repository.safeGitFiles(payload.files ?? [payload.file], 'changes');
		if (!entries.length) throw new EditorError(409, 'nothing-to-discard', 'There is nothing to discard here');
		const untracked = entries.filter(({ indexStatus }) => indexStatus === '?').map(({ path: file }) => file);
		const tracked = entries.filter(({ indexStatus }) => indexStatus !== '?').map(({ path: file }) => file);
		if (tracked.length) await this.#git('restore', '--worktree', '--', ...tracked);
		for (const file of untracked) await this.#store.discardUntracked(file);
		return sendJson(response, 200, { discarded: entries.length, status: await this.#repository.readGitStatus() });
	}

	async #commitStaged({ request, response }) {
		const payload = await readBody(request);
		const message = typeof payload.message === 'string' ? payload.message.trim() : '';
		if (!message || message.length > 5000 || message.includes('\0')) throw new EditorError(400, 'invalid-commit-message', 'A commit needs a message of at most 5000 characters');
		const before = await this.#repository.readGitStatus();
		if (!before.staged.length) throw new EditorError(409, 'nothing-staged', 'Nothing is staged');
		await this.#git('commit', '-m', message);
		return sendJson(response, 201, { message: await this.#git('log', '-1', '--pretty=format:%h %s'), status: await this.#repository.readGitStatus() });
	}

	async #updateBranch({ response }) {
		return sendJson(response, 200, { ...await this.#remote.update(), status: await this.#repository.readGitStatus() });
	}

	async #pushBranch({ response }) {
		return sendJson(response, 200, { ...await this.#remote.push(), status: await this.#repository.readGitStatus() });
	}
}
