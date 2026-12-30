import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const cli = resolve(here, '../src/cli.mjs');
const example = resolve(here, '../examples/hello-wechat/article.md');
const bundle = resolve(here, '../examples/bilingual-bundle');

// `--dry-run` never reaches the network, so the CLI is safe to exercise for real.
const draft = (args, options = {}) => run(process.execPath, [cli, ...args], { encoding: 'utf8', ...options });

const failing = async (args, options) => {
	try {
		await draft(args, options);
		assert.fail('expected the command to exit non-zero');
	} catch (error) {
		assert.equal(error.code, 1, error.stderr || error.message);
		return error.stderr;
	}
};

test('publishes the bundled example as a dry run', async () => {
	const { stdout } = await draft([example, '--dry-run']);
	assert.match(stdout, /Validated: 白桦林的下午/);
	assert.match(stdout, /author: 示例作者/);
	assert.match(stdout, /Nothing was sent to WeChat/);
});

test('lets options override the frontmatter', async () => {
	const { stdout } = await draft([example, '--dry-run', '--title', 'Overridden', '--author', 'Someone', '--lang', 'en']);
	assert.match(stdout, /Validated: Overridden/);
	assert.match(stdout, /Language: en; author: Someone/);
});

test('resolves --cover against the working directory, not the article', async () => {
	const { stdout } = await draft(
		[example, '--dry-run', '--cover', './examples/hello-wechat/images/cover.jpg'],
		{ cwd: resolve(here, '..') },
	);
	assert.match(stdout, /Validated: /);
});

test('names a cover that does not exist', async () => {
	const stderr = await failing([example, '--dry-run', '--cover', './definitely-missing.jpg']);
	assert.match(stderr, /Cover image not found: .*definitely-missing\.jpg/);
});

test('refuses an article that references anything but images', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'wechat-cli-'));
	try {
		await writeFile(join(directory, 'a.md'), '---\ntitle: T\ndescription: D\ncover: ../x.jpg\n---\n\n[next](./other.md) and [top](#h)\n');
		const stderr = await failing([join(directory, 'a.md'), '--dry-run']);
		assert.match(stderr, /references things other than images/);
		assert.match(stderr, /\.\/other\.md/);
		assert.match(stderr, /#h/);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});

test('says what metadata is missing instead of inventing it', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'wechat-cli-'));
	try {
		await writeFile(join(directory, 'bare.md'), 'Just a body, no frontmatter.\n');
		assert.match(await failing([join(directory, 'bare.md'), '--dry-run']), /needs a title/);
		assert.match(
			await failing([join(directory, 'bare.md'), '--dry-run', '--title', 'T']),
			/needs a digest/,
		);
		assert.match(
			await failing([join(directory, 'bare.md'), '--dry-run', '--title', 'T', '--digest', 'D']),
			/needs a cover image/,
		);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});

test('rejects an unknown option rather than ignoring it', async () => {
	assert.match(await failing([example, '--dry-run', '--publish-now']), /Unknown option: --publish-now/);
});

test('documents frontmatter, the reference rule, and its own safety in --help', async () => {
	const { stdout } = await draft(['--help']);
	for (const section of ['USAGE', 'QUICK START', 'FRONTMATTER', 'OPTIONS', 'BLOCKS', 'ENVIRONMENT', 'SAFETY']) {
		assert.ok(stdout.includes(section), `--help is missing the ${section} section`);
	}
	assert.match(stdout, /never publishes/i);
	assert.ok(stdout.split('\n').every((line) => line.length <= 90), '--help should stay readable in a terminal');
});

test('publishes one translation out of a bundle', async () => {
	const { stdout } = await draft([bundle, '--lang', 'en', '--dry-run']);
	assert.match(stdout, /Validated: A bilingual article/);
	assert.match(stdout, /Language: en/);
	// The cover and the author live in the shared index.md, not in en.md.
	assert.match(stdout, /author: 示例作者/);
	assert.match(stdout, /images\/cover\.jpg/);
});

test('reads the shared index when pointed at a translation inside a bundle', async () => {
	const { stdout } = await draft([resolve(bundle, 'zh.md'), '--dry-run']);
	assert.match(stdout, /Validated: 一篇双语文章/);
	assert.match(stdout, /author: 示例作者/);
	assert.match(stdout, /images\/cover\.jpg/);
});

test('asks which translation instead of guessing', async () => {
	const stderr = await failing([bundle, '--dry-run']);
	assert.match(stderr, /holds several translations \(en, zh\)/);
	assert.match(stderr, /--lang/);
});

test('can be imported by a program whose first argument is not a file', async () => {
	const load = `await import(${JSON.stringify(pathToFileURL(cli).href)})`;
	for (const words of [[], ['no-such-file']]) {
		const { stdout, stderr } = await run(process.execPath, ['--input-type=module', '-e', load, ...words]);
		assert.deepEqual([stdout, stderr], ['', '']);
	}
});

test('runs through the symbolic link an installed command is started by', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'wechat-draft-'));
	try {
		const link = join(directory, 'wechat-draft');
		await symlink(cli, link);
		const { stdout } = await run(process.execPath, [link, '--help']);
		assert.equal(stdout, (await draft(['--help'])).stdout);
		assert.match(stdout, /USAGE/);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});
