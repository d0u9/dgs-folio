import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { siteConfig, siteConfigText } from './test-site.mjs';

const run = promisify(execFile);
const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** An invented site: its configuration and the templates of the example. */
const setUp = async (t, timezone = 'Australia/Sydney') => {
	const root = await mkdtemp(path.join(tmpdir(), 'new-content-test-'));
	t.after(() => rm(root, { recursive: true, force: true }));
	await cp(path.join(repository, 'example/templates'), path.join(root, 'templates'), { recursive: true });
	await mkdir(path.join(root, 'content'));
	await writeFile(path.join(root, 'content/site.config.jsonc'), siteConfigText({ site: { ...siteConfig().site, timezone } }));
	return root;
};
const read = (root, file) => readFile(path.join(root, file), 'utf8');
const script = (name) => path.join(repository, 'scripts', name);
const execute = (root, [name, ...args]) => run(script(name), args, { cwd: root });
const commands = [['new-journal', '260102-0304'], ['new-writing', 'second', '260102-0304']];

test('writes the offset of the time zone the site is configured with', async (t) => {
	const root = await setUp(t, 'Asia/Tokyo');
	for (const [name, ...args] of commands) await execute(root, [name, ...args]);
	for (const bundle of ['journal/2026/260102-0304', 'writing/260102-second']) {
		assert.match(await readFile(path.join(root, 'content', bundle, 'index.md'), 'utf8'), /^date: 2026-01-02T03:04:00\+09:00$/m);
	}
});

test('creates nothing when the site has no time zone', async (t) => {
	const root = await setUp(t, null);
	for (const [name, ...args] of commands) {
		await assert.rejects(execute(root, [name, ...args]), { code: 1, stderr: /site\.timezone must be text/ });
	}
	assert.deepEqual(await readdir(path.join(root, 'content')), ['site.config.jsonc']);
});

test('fills in the templates and leaves the rest of them alone', async (t) => {
	const root = await setUp(t);
	await execute(root, ['new-writing', 'second', '20260818-18:05', 'photoessay']);
	await execute(root, ['new-journal', '260118-1735']);
	for (const [type, bundle, date, layout] of [
		['writing', 'writing/260818-second', '2026-08-18T18:05:00+10:00', 'photoessay'],
		['journal', 'journal/2026/260118-1735', '2026-01-18T17:35:00+11:00'],
	]) {
		assert.deepEqual((await readdir(path.join(root, 'content', bundle), { recursive: true })).sort(), ['en.md', 'images', 'images/.gitkeep', 'index.md', 'zh.md']);
		for (const file of ['en.md', 'zh.md']) assert.equal(await read(root, `content/${bundle}/${file}`), await read(root, `templates/${type}/${file}`));
		const expected = (await read(root, `templates/${type}/index.md`))
			.replace(/^date: .*$/m, `date: ${date}`).replace(/^createdAt: .*$/m, `createdAt: ${date}`)
			.replace(/^layout: .*$/m, `layout: ${layout}`);
		assert.equal(await read(root, `content/${bundle}/index.md`), expected);
	}
});

test('dates a bundle now when no time is given, and starts Writing as classic', async (t) => {
	const root = await setUp(t);
	const { stdout } = await execute(root, ['new-writing', 'second']);
	assert.match(stdout, /^Created Writing bundle:\n.*\/content\/writing\/\d{6}-second\n\nTime zone: Australia\/Sydney \(\+1[01]:00\)\n\nLayout: classic\n/);
	const blank = await execute(root, ['new-writing', 'third', '', '']);
	assert.match(blank.stdout, /\nLayout: classic\n/);
	const journal = await execute(root, ['new-journal']);
	assert.match(journal.stdout, /^Created Journal bundle:\n.*\/content\/journal\/\d{4}\/\d{6}-\d{4}\n\nTime zone: /);
	assert.match(journal.stdout, /Review with: git status --short\n$/);
});

test('refuses arguments it does not understand, and a bundle that exists', async (t) => {
	const root = await setUp(t);
	for (const [command, message] of [
		[['new-writing'], /^Create a new Writing content bundle/],
		[['new-writing', 'Bad_Slug'], /^Error: slug must use/],
		[['new-writing', 'second', 'yesterday'], /^Error: timestamp must use/],
		[['new-writing', 'second', '260818-1805', 'wide'], /^Error: layout must be/],
		[['new-journal', 'yesterday'], /^Error: timestamp must use/],
		[['new-journal', '261399-9999'], /^Error: could not calculate the UTC offset for 2026-13-99 99:99 in Australia\/Sydney/],
		[['new-journal', '260818-1735', 'more'], /^Create a new Journal content bundle/],
	]) await assert.rejects(execute(root, command), { code: 1, stdout: '', stderr: message });
	assert.deepEqual(await readdir(path.join(root, 'content')), ['site.config.jsonc']);
	for (const command of commands) {
		await execute(root, command);
		await assert.rejects(execute(root, command), { code: 1, stderr: /^Error: bundle already exists: .*260102/ });
	}
});

test('writes to the site it is run in, under any shell, and explains itself', async (t) => {
	const root = await setUp(t);
	for (const [index, shell] of ['sh', 'bash'].entries()) await run(shell, [script('new-journal'), `26010${index + 1}-0304`], { cwd: root });
	assert.deepEqual((await readdir(path.join(root, 'content/journal/2026'))).sort(), ['260101-0304', '260102-0304']);
	for (const name of ['new-journal', 'new-writing']) {
		const { stdout } = await execute(root, [name, '--help']);
		assert.ok(stdout.includes(`Usage:\n  ${script(name)}`));
	}
});
