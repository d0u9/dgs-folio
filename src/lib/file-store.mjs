import { createHash, randomUUID } from 'node:crypto';
import { link, lstat, mkdir, open, readFile, realpath, rename, rm, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';

// A refusal the caller can tell apart by its `code`.
const refusal = (code, message) => Object.assign(new Error(message), { code });

/** Identifies the contents of one or more files, in order. `undefined` stands for a missing file. */
export const versionOf = (...contents) => {
	const hash = createHash('sha256');
	for (const content of contents) {
		hash.update(content === undefined ? 'absent' : createHash('sha256').update(content).digest('hex'));
	}
	return hash.digest('hex');
};

const hasCode = (...codes) => (error) => {
	if (!codes.includes(error.code)) throw error;
};
/** `undefined` when the file or directory does not exist; any other failure still reaches the caller. */
export const unlessMissing = (promise) => promise.catch(hasCode('ENOENT'));
const isInside = (parent, child) => child.startsWith(parent + path.sep);
const temporaryBeside = (target) => path.join(path.dirname(target), `.${path.basename(target)}.${randomUUID()}.tmp`);

const syncDirectory = async (directory) => {
	const handle = await open(directory, 'r');
	try { await handle.sync(); } finally { await handle.close(); }
};

// Written in full and flushed under a name of its own, so the target never holds half a file.
const writeTemporary = async (target, data, mode = 0o644) => {
	const temporary = temporaryBeside(target);
	try {
		const handle = await open(temporary, 'wx', mode);
		try {
			await handle.writeFile(data);
			await handle.sync();
		} finally { await handle.close(); }
	} catch (error) {
		await rm(temporary, { force: true });
		throw error;
	}
	return temporary;
};

// Claiming the name with mkdir leaves no gap between checking it and taking it: rename then
// replaces the empty directory in one step.
const claimAndMove = async (from, to) => {
	await mkdir(path.dirname(to), { recursive: true });
	try { await mkdir(to); } catch (error) {
		hasCode('EEXIST')(error);
		throw refusal('bundle-exists', `Content bundle already exists: ${path.basename(to)}`);
	}
	try { await rename(from, to); } catch (error) {
		await rmdir(to);
		throw error;
	}
	await syncDirectory(path.dirname(to));
};

// Tries name, name-2, name-3 and so on. A hard link fails when the name exists, which a rename
// would silently replace.
const linkUnderFreeName = async (temporary, target) => {
	const { dir, name, ext } = path.parse(target);
	for (let suffix = 1; ; suffix += 1) {
		const candidate = suffix === 1 ? `${name}${ext}` : `${name}-${suffix}${ext}`;
		try {
			await link(temporary, path.join(dir, candidate));
			return candidate;
		} catch (error) { hasCode('EEXIST')(error); }
	}
};

const requireVersion = async (targets, version) => {
	const contents = await Promise.all(targets.map((target) => unlessMissing(readFile(target))));
	if (versionOf(...contents) !== version) throw refusal('stale-version', 'The file changed on disk after it was opened');
};

/**
 * The only place the Editor and the scripts that create content write, move or delete files. Paths are resolved against `root` and
 * must lead, symbolic links included, to somewhere strictly inside one of `writable`.
 */
export class FileStore {
	#root;
	#writable;
	#queue = Promise.resolve();

	constructor(root, writable) {
		this.#root = root;
		this.#writable = writable;
	}

	// One change at a time, so a version that was checked is still current when it is replaced.
	#exclusively(change) {
		const result = this.#queue.then(change);
		this.#queue = result.catch(() => {});
		return result;
	}

	async #resolve(relative, writable = this.#writable) {
		const target = path.resolve(this.#root, relative);
		const area = writable.map((name) => path.resolve(this.#root, name)).find((directory) => isInside(directory, target));
		if (!area) throw new Error(`Refusing to write here: ${relative}`);
		// The directory may not exist yet; what counts is where its nearest existing parent leads.
		let parent = path.dirname(target);
		let actual;
		while (!(actual = await unlessMissing(realpath(parent)))) parent = path.dirname(parent);
		const base = await realpath(area);
		if (actual !== base && !isInside(base, actual)) throw new Error(`Refusing to write here: ${relative}`);
		return target;
	}

	async #replace(files, version) {
		const targets = await Promise.all(files.map((file) => this.#resolve(file.path)));
		await requireVersion(targets, version);
		const temporaries = [];
		try {
			for (const [index, target] of targets.entries()) {
				const existing = await unlessMissing(lstat(target));
				if (existing && !existing.isFile()) throw new Error(`Not a regular file: ${files[index].path}`);
				temporaries.push(await writeTemporary(target, files[index].data, existing?.mode));
			}
			// Someone may have saved the file elsewhere while the new contents were being written.
			await requireVersion(targets, version);
			for (const [index, target] of targets.entries()) await rename(temporaries[index], target);
		} finally {
			await Promise.all(temporaries.map((temporary) => rm(temporary, { force: true })));
		}
		await Promise.all([...new Set(targets.map((target) => path.dirname(target)))].map(syncDirectory));
		return versionOf(...files.map(({ data }) => data));
	}

	async #remove(relative) {
		const target = await this.#resolve(relative);
		await unlink(target);
		await syncDirectory(path.dirname(target));
	}

	/** Replaces files together, if `version` still describes them. Returns the new version. */
	replaceFiles(files, version) {
		return this.#exclusively(() => this.#replace(files, version));
	}

	/** Adds a file, numbering the name when it is taken. Returns the name used. */
	addFile(directory, filename, data) {
		return this.#exclusively(async () => {
			const target = await this.#resolve(path.join(directory, filename));
			await mkdir(path.dirname(target), { recursive: true });
			const temporary = await writeTemporary(target, data);
			try { return await linkUnderFreeName(temporary, target); } finally {
				await rm(temporary, { force: true });
				await syncDirectory(path.dirname(target));
			}
		});
	}

	/** Creates a directory holding `files` and an empty images/, complete or not at all. */
	createBundle(relative, files) {
		return this.#exclusively(async () => {
			const target = await this.#resolve(relative);
			const temporary = temporaryBeside(target);
			try {
				await mkdir(path.join(temporary, 'images'), { recursive: true });
				for (const [filename, data] of Object.entries(files)) {
					const file = path.join(temporary, filename);
					await rename(await writeTemporary(file, data), file);
				}
				await claimAndMove(temporary, target);
			} finally { await rm(temporary, { recursive: true, force: true }); }
		});
	}

	/** Moves a directory, creating the parent, unless the new name is taken. */
	moveDirectory(from, to) {
		return this.#exclusively(async () => claimAndMove(await this.#resolve(from), await this.#resolve(to)));
	}

	removeFile(relative) {
		return this.#exclusively(() => this.#remove(relative));
	}

	/** Removes an image, then rewrites the list naming it, if `version` still describes the list. */
	removeListedFile(relative, list, version) {
		return this.#exclusively(async () => {
			await requireVersion([await this.#resolve(list.path)], version);
			// The file goes first: if the list then fails to write, it names an image that is gone,
			// which the Editor reports. The other order would silently add the image back.
			await this.#remove(relative);
			return this.#replace([list], version);
		});
	}

	removeDirectory(relative) {
		return this.#exclusively(async () => {
			const target = await this.#resolve(relative);
			await rm(target, { recursive: true });
			await syncDirectory(path.dirname(target));
		});
	}

	/** Deletes an untracked file anywhere in the repository. Only discarding Git changes needs it. */
	discardUntracked(relative) {
		return this.#exclusively(async () => {
			const target = await this.#resolve(relative, ['.']);
			if (path.relative(this.#root, target).split(path.sep)[0] === '.git') throw new Error('Refusing to write inside .git');
			await rm(target, { force: true });
		});
	}
}
