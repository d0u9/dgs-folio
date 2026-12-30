// What the repository holds right now: its branch, its changes and how a changed file differs.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { unlessMissing } from '../../src/lib/file-store.mjs';
import { EditorError } from './errors.mjs';
import { imagePattern } from './images.mjs';

const gitStatusCode = (index, worktree) => {
	if (index === '?' && worktree === '?') return 'U';
	return index !== ' ' && index !== '?' ? index : worktree;
};

// `%(upstream:track)` already carries the ahead/behind counts git itself would print, so a
// branch that tracks a remote costs no extra process. Only a branch with no configured upstream
// -- one that would be published to `origin/<name>` on its first push -- still has to be counted
// by hand.
const parseTrack = (track) => {
	const ahead = Number(/ahead (\d+)/.exec(track)?.[1] ?? 0);
	const behind = Number(/behind (\d+)/.exec(track)?.[1] ?? 0);
	return { ahead, behind };
};

/** Reads the repository in `root` through `git`, from createGit, and changes nothing. */
export class Repository {
	#root;
	#git;
	#gitBuffer;
	#revisionExists;

	constructor(root, { git, gitBuffer, revisionExists }) {
		this.#root = root;
		this.#git = git;
		this.#gitBuffer = gitBuffer;
		this.#revisionExists = revisionExists;
	}

	// `undefined` when HEAD is detached, and before the first commit.
	async #readCurrentBranch(name) {
		const row = name && await this.#git('for-each-ref', '--format=%(refname:short)%09%(upstream:short)%09%(upstream:remotename)%09%(upstream:remoteref)%09%(upstream:track)', `refs/heads/${name}`);
		if (!row) return undefined;
		const [, upstream = '', configuredRemote = '', configuredRemoteRef = '', track = ''] = row.split('\t');
		const remote = configuredRemote || 'origin';
		const remoteBranch = configuredRemoteRef.replace(/^refs\/heads\//, '') || name;
		const destination = `${remote}/${remoteBranch}`;
		const branch = { name, upstream, remote, remoteBranch, destination };
		if (upstream && track !== '[gone]') return { ...branch, ...parseTrack(track), unpublished: false };
		if (!await this.#revisionExists(`refs/remotes/${destination}`)) return { ...branch, ahead: 0, behind: 0, unpublished: true };
		const [behind = 0, ahead = 0] = (await this.#git('rev-list', '--left-right', '--count', `${destination}...${name}`)).split(/\s+/).map(Number);
		return { ...branch, ahead, behind, unpublished: false };
	}

	// A repository without a first commit has no log to show.
	async #readRecentCommits() {
		return await this.#revisionExists('HEAD') ? this.#git('log', '-8', '--date=relative', '--pretty=format:%h%x09%cr%x09%s') : '';
	}

	async readGitStatus() {
		const [porcelain, branch, recentOutput] = await Promise.all([
			this.#git('status', '--porcelain=v1', '-z', '--untracked-files=all'),
			this.#git('branch', '--show-current'),
			this.#readRecentCommits(),
		]);
		const current = await this.#readCurrentBranch(branch);
		const records = porcelain.split('\0').filter(Boolean);
		const files = [];
		for (let index = 0; index < records.length; index += 1) {
			const record = records[index];
			const indexStatus = record[0];
			const worktreeStatus = record[1];
			const file = record.slice(3);
			if (indexStatus === 'R' || indexStatus === 'C') index += 1;
			files.push({ path: file, indexStatus, worktreeStatus, code: gitStatusCode(indexStatus, worktreeStatus) });
		}
		const parseRows = (value, keys) => value ? value.split('\n').map((row) => Object.fromEntries(row.split('\t').map((cell, index) => [keys[index], cell]))) : [];
		const staged = files.filter(({ indexStatus }) => indexStatus !== ' ' && indexStatus !== '?').map((file) => ({ ...file, code: file.indexStatus }));
		const changes = files.filter(({ worktreeStatus, indexStatus }) => worktreeStatus !== ' ' || indexStatus === '?').map((file) => ({ ...file, code: file.indexStatus === '?' ? 'U' : file.worktreeStatus }));
		return { branch: branch || '(detached HEAD)', current, files, staged, changes, recent: parseRows(recentOutput, ['hash', 'age', 'subject']) };
	}

	async safeGitFile(candidate, area) {
		const status = await this.readGitStatus();
		const entries = area === 'staged' ? status.staged : status.changes;
		const entry = entries.find(({ path: file }) => file === candidate);
		if (!entry || path.isAbsolute(candidate) || candidate.includes('\0') || candidate.split(/[\\/]/).includes('..')) throw new EditorError(409, 'not-changed', 'The file is not among the current changes');
		return entry;
	}

	async safeGitFiles(candidates, area) {
		if (!Array.isArray(candidates) || !candidates.length || candidates.length > 1000) throw new EditorError(400, 'invalid-files', 'Choose between 1 and 1000 files');
		const status = await this.readGitStatus();
		const entries = area === 'staged' ? status.staged : status.changes;
		const allowed = new Map(entries.map((entry) => [entry.path, entry]));
		return [...new Set(candidates)].map((candidate) => {
			const entry = typeof candidate === 'string' ? allowed.get(candidate) : undefined;
			if (!entry || path.isAbsolute(candidate) || candidate.includes('\0') || candidate.split(/[\\/]/).includes('..')) throw new EditorError(409, 'files-not-changed', 'Some of the files are not among the current changes');
			return entry;
		});
	}

	async safeGitDirectory(candidate, area) {
		if (typeof candidate !== 'string' || !candidate || path.isAbsolute(candidate) || candidate.includes('\0') || candidate.split(/[\\/]/).includes('..')) throw new EditorError(400, 'invalid-directory', 'Not a directory of the repository');
		const status = await this.readGitStatus();
		const entries = area === 'staged' ? status.staged : status.changes;
		if (!entries.some(({ path: file }) => file === candidate || file.startsWith(`${candidate}/`))) throw new EditorError(409, 'directory-not-changed', 'The directory holds no such changes');
		return candidate;
	}

	// `undefined` for the side of a change that has no file: one that was added or deleted.
	async readGitImageVersion(file, area, side) {
		if (area === 'changes' && side === 'right') return unlessMissing(readFile(path.join(this.#root, file)));
		const revision = area === 'staged' && side === 'left' ? `HEAD:${file}` : `:${file}`;
		return await this.#revisionExists(revision) ? this.#gitBuffer('show', revision) : undefined;
	}

	async readGitDiff(file, area, full = false) {
		if (!['changes', 'staged'].includes(area)) throw new EditorError(400, 'invalid-area', 'The area is either changes or staged');
		const entry = await this.safeGitFile(file, area);
		if (imagePattern.test(file)) {
			const [left, right] = await Promise.all([this.readGitImageVersion(file, area, 'left'), this.readGitImageVersion(file, area, 'right')]);
			// Byte sizes travel with the diff so each pane can label its version; the pixel size comes
			// from the decoded image in the browser, the same way the photo lists get theirs.
			return { file, kind: 'image', left: Boolean(left), right: Boolean(right), leftSize: left?.length, rightSize: right?.length };
		}
		if (entry.indexStatus === '?' && entry.worktreeStatus === '?') {
			const source = await readFile(path.join(this.#root, file));
			if (source.includes(0)) return { file, patch: '', notice: { code: 'untracked-binary' } };
			if (source.length > 2_000_000) return { file, patch: '', notice: { code: 'diff-omitted', values: { size: (source.length / 1_000_000).toFixed(1) } } };
			const sourceLines = source.toString('utf8').split('\n');
			if (sourceLines.at(-1) === '') sourceLines.pop();
			return { file, patch: `--- /dev/null\n+++ b/${file}\n@@ -0,0 +1,${sourceLines.length} @@\n${sourceLines.map((line) => `+${line}`).join('\n')}` };
		}
		// Keep non-ASCII paths readable in both the API and the side-by-side editor. Git otherwise
		// quotes Chinese filenames as octal byte sequences in the patch headers.
		const patch = await this.#git('-c', 'core.quotePath=false', 'diff', ...(area === 'staged' ? ['--cached', 'HEAD'] : []), '--no-ext-diff', '--no-color', ...(full ? ['--unified=999999'] : []), '--', file);
		return { file, patch };
	}
}
