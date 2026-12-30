import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { FileStore, versionOf } from './file-store.mjs';

const setUp = async (t) => {
	const root = await mkdtemp(path.join(tmpdir(), 'files-test-'));
	t.after(() => rm(root, { recursive: true, force: true }));
	for (const directory of ['content/a', 'content/b', 'outside']) await mkdir(path.join(root, directory), { recursive: true });
	await writeFile(path.join(root, 'content/a/one.md'), 'one');
	await writeFile(path.join(root, 'content/b/two.md'), 'two');
	return { root, store: new FileStore(root, ['content']), read: (file) => readFile(path.join(root, file), 'utf8') };
};
const pair = [{ path: 'content/a/one.md', data: 'ONE' }, { path: 'content/b/two.md', data: 'TWO' }];

test('replaces files together and returns the version of what it wrote', async (t) => {
	const { root, store, read } = await setUp(t);
	assert.equal(await store.replaceFiles(pair, versionOf('one', 'two')), versionOf('ONE', 'TWO'));
	assert.deepEqual([await read('content/a/one.md'), await read('content/b/two.md')], ['ONE', 'TWO']);
	assert.deepEqual(await readdir(path.join(root, 'content/a')), ['one.md']);
});

test('refuses a stale or missing version and leaves every file alone', async (t) => {
	const { store, read } = await setUp(t);
	for (const version of [versionOf('one', 'older'), undefined]) {
		await assert.rejects(store.replaceFiles(pair, version), { code: 'stale-version' });
	}
	assert.deepEqual([await read('content/a/one.md'), await read('content/b/two.md')], ['one', 'two']);
});

test('changes nothing when one of the files cannot be written', async (t) => {
	const { root, store, read } = await setUp(t);
	await chmod(path.join(root, 'content/b'), 0o555);
	try {
		await assert.rejects(store.replaceFiles(pair, versionOf('one', 'two')), { code: 'EACCES' });
	} finally { await chmod(path.join(root, 'content/b'), 0o755); }
	assert.equal(await read('content/a/one.md'), 'one');
	assert.deepEqual(await readdir(path.join(root, 'content/a')), ['one.md']);
});

test('lets only one of two saves from the same version through', async (t) => {
	const { store } = await setUp(t);
	const save = (data) => store.replaceFiles([{ path: 'content/a/one.md', data }], versionOf('one'));
	const results = await Promise.allSettled([save('x'), save('y')]);
	assert.deepEqual(results.map(({ status }) => status), ['fulfilled', 'rejected']);
});

test('numbers simultaneous uploads of one name instead of overwriting', async (t) => {
	const { store, read } = await setUp(t);
	const names = await Promise.all(['x', 'y'].map((data) => store.addFile('content/a', 'one.md', data)));
	assert.deepEqual(names, ['one-2.md', 'one-3.md']);
	assert.equal(await read('content/a/one.md'), 'one');
});

test('refuses a taken directory name, even an empty one', async (t) => {
	const { root, store, read } = await setUp(t);
	await mkdir(path.join(root, 'content/empty'));
	await assert.rejects(store.moveDirectory('content/a', 'content/empty'), { code: 'bundle-exists', message: /already exists/ });
	await assert.rejects(store.createBundle('content/b', { 'x.md': 'x' }), { code: 'bundle-exists', message: /already exists/ });
	assert.equal(await read('content/a/one.md'), 'one');
	assert.deepEqual((await readdir(path.join(root, 'content'))).sort(), ['a', 'b', 'empty']);
});

test('refuses paths that lead outside, through dots or a symbolic link', async (t) => {
	const { root, store } = await setUp(t);
	await writeFile(path.join(root, 'outside/keep.md'), 'keep');
	await symlink(path.join(root, 'outside'), path.join(root, 'content/link'));
	for (const target of ['outside/keep.md', 'content/../outside/keep.md', 'content/link/keep.md', 'content']) {
		await assert.rejects(store.removeFile(target), /Refusing/);
		await assert.rejects(store.replaceFiles([{ path: target, data: '' }], versionOf('keep')), /Refusing/);
	}
	await assert.rejects(store.discardUntracked('.git/config'), /Refusing/);
	await assert.rejects(store.discardUntracked('../elsewhere'), /Refusing/);
	assert.equal(await readFile(path.join(root, 'outside/keep.md'), 'utf8'), 'keep');
});
