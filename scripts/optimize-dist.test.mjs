import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'optimize-dist.mjs');

/** Runs the script in a directory whose `dist/` holds the invented files. */
const optimize = async (t, files) => {
	const root = await mkdtemp(path.join(tmpdir(), 'optimize-dist-'));
	t.after(() => rm(root, { recursive: true, force: true }));
	await mkdir(path.join(root, 'dist/_astro'), { recursive: true });
	await mkdir(path.join(root, 'dist/demos/essay/wave'), { recursive: true });
	for (const [name, source] of Object.entries(files)) await writeFile(path.join(root, 'dist', name), source);
	const run = promisify(execFile)(process.execPath, [script], { cwd: root });
	return { run, dist: path.join(root, 'dist') };
};

test('drops unused images and keeps one copy of each duplicate', async (t) => {
	const { run, dist } = await optimize(t, {
		'index.html': '<img src="/_astro/a.jpg"><img src="/_astro/b.jpg"><img src="/_astro/c.jpg">',
		'_astro/a.jpg': 'same',
		'_astro/b.jpg': 'same',
		'_astro/c.jpg': 'other',
		'_astro/unused.jpg': 'x'.repeat(2048),
	});
	const { stdout, stderr } = await run;
	assert.equal(stdout, 'Optimized dist assets: checked 4 images, kept 2 unique referenced images, removed 2 unused or duplicate images, saved 2 KiB.\n');
	assert.equal(stderr, '');
	assert.deepEqual((await readdir(path.join(dist, '_astro'))).length, 2);
	const [first, second, third] = (await readFile(path.join(dist, 'index.html'), 'utf8')).match(/[abc]\.jpg/g);
	assert.equal(first, second);
	assert.equal(third, 'c.jpg');
});

test('leaves the examples of Writing as they are', async (t) => {
	const files = { 'demos/essay/wave/index.html': '<img src="./a.png"> /_astro/theirs.js', 'demos/essay/wave/a.png': 'same', 'demos/essay/wave/b.png': 'same' };
	const { run, dist } = await optimize(t, files);
	await run;
	for (const [name, source] of Object.entries(files)) assert.equal(await readFile(path.join(dist, name), 'utf8'), source);
});

test('fails when a page names an asset that was not built', async (t) => {
	const { run } = await optimize(t, { 'index.html': '<script src="/_astro/gone.js"></script>' });
	await assert.rejects(run, { code: 1, stdout: '', stderr: /Error: Missing built asset referenced by index\.html: \/_astro\/gone\.js\n/ });
});
