import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { siteConfig, siteConfigText } from './test-site.mjs';

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('reads the default author when it is needed, and reports a broken site config', async (t) => {
	const root = await mkdtemp(path.join(tmpdir(), 'wechat-draft-'));
	const authorBefore = process.env.WECHAT_AUTHOR;
	t.after(async () => {
		if (authorBefore === undefined) delete process.env.WECHAT_AUTHOR;
		else process.env.WECHAT_AUTHOR = authorBefore;
		await rm(root, { recursive: true, force: true });
	});
	for (const directory of ['scripts', 'src/lib', 'content']) await mkdir(path.join(root, directory), { recursive: true });
	for (const file of ['package.json', 'packages/wechat-publisher', 'scripts/wechat-draft.mjs', 'scripts/locale.mjs', 'scripts/locales', 'scripts/output.mjs', 'src/lib/file-store.mjs', 'src/lib/home-blog.mjs', 'src/lib/home-photography.mjs', 'src/lib/homepage.mjs', 'src/lib/jsonc.mjs', 'src/lib/navigation.mjs', 'src/lib/provenance.mjs', 'src/lib/site-logo.mjs', 'src/lib/site-schema.mjs', 'src/lib/texts.mjs', 'src/lib/zoned-time.mjs']) {
		await cp(path.join(repository, file), path.join(root, file), { recursive: true });
	}
	await symlink(path.join(repository, 'node_modules'), path.join(root, 'node_modules'));
	const configure = (source) => writeFile(path.join(root, 'content/site.config.jsonc'), source);

	await configure('{ "site": { "name": "Example" } oops');
	const { defaultAuthor } = await import(pathToFileURL(path.join(root, 'scripts/wechat-draft.mjs')).href);
	process.env.WECHAT_AUTHOR = 'alice';
	assert.equal(defaultAuthor(root), 'alice');
	delete process.env.WECHAT_AUTHOR;
	assert.throws(() => defaultAuthor(root), /Invalid JSONC in content\/site\.config\.jsonc/);
	await configure(siteConfigText({ site: { ...siteConfig().site, name: 'Renamed' } }));
	assert.equal(defaultAuthor(root), 'Renamed');
});

test('can be imported by a program whose first argument is not a file', async () => {
	const load = `await import(${JSON.stringify(pathToFileURL(path.join(repository, 'scripts/wechat-draft.mjs')).href)})`;
	for (const words of [[], ['no-such-file']]) {
		const { stdout, stderr } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', load, ...words]);
		assert.deepEqual([stdout, stderr], ['', '']);
	}
});

test('runs when the path it is started by holds a symbolic link', async (t) => {
	const directory = await mkdtemp(path.join(tmpdir(), 'wechat-draft-'));
	t.after(() => rm(directory, { recursive: true, force: true }));
	await symlink(path.join(repository, 'scripts'), path.join(directory, 'scripts'));
	const { stdout } = await promisify(execFile)(process.execPath, [path.join(directory, 'scripts/wechat-draft.mjs'), '--help']);
	assert.match(stdout, /^Save a Writing article/);
});

/** A Writing bundle with invented text. `files` replaces or adds to its files; an image is a copy of an example. */
const bundleWith = async (t, files, images = []) => {
	const directory = await mkdtemp(path.join(tmpdir(), 'wechat-draft-'));
	t.after(() => rm(directory, { recursive: true, force: true }));
	await mkdir(path.join(directory, 'images'));
	const page = '---\ntitle: Example\ndescription: Invented.\ncover: none\nauthor: alice\n---\n\nBody.\n';
	for (const [name, source] of Object.entries({ 'index.md': '---\ncover: default\n---\n', 'en.md': page, 'zh.md': page, ...files })) await writeFile(path.join(directory, name), source);
	const example = path.join(repository, 'packages/wechat-publisher/examples/hello-wechat/images/cover.jpg');
	for (const name of images) await cp(example, path.join(directory, 'images', name));
	return directory;
};
const withCover = (cover) => `---\ntitle: Example\ndescription: Invented.\ncover: ${cover}\nauthor: alice\n---\n\nBody.\n`;

test('takes the cover from the option, the language, the bundle and then the file named cover', async (t) => {
	const { checkWechatDraft } = await import('./wechat-draft.mjs');
	const bundleDirectory = await bundleWith(t, { 'en.md': withCover('./images/own.jpg'), 'index.md': '---\ncover: ./images/shared.jpg\n---\n' }, ['own.jpg', 'shared.jpg', 'option.jpg', 'cover.jpg']);
	const coverOf = async (options) => (await checkWechatDraft({ bundleDirectory, lang: 'en', ...options })).coverFilename;
	assert.equal(await coverOf({ cover: 'images/option.jpg' }), 'option.jpg', 'read from the bundle, wherever the command runs');
	assert.equal(await coverOf({}), 'own.jpg');
	assert.equal(await coverOf({ lang: 'zh' }), 'shared.jpg');
	assert.equal(await coverOf({ lang: 'zh', indexSource: '---\ncover: default\n---\n' }), 'cover.jpg', 'the text in the Editor counts before the file');
});

test('says which cover is missing, and where it was named', async (t) => {
	const { checkWechatDraft } = await import('./wechat-draft.mjs');
	const missing = async (files, options = {}) => {
		const bundleDirectory = await bundleWith(t, files);
		return checkWechatDraft({ bundleDirectory, lang: 'en', ...options });
	};
	await assert.rejects(missing({}, { cover: 'images/a.jpg' }), /^Error: Cover not found: \/.*\/images\/a\.jpg$/);
	await assert.rejects(missing({ 'en.md': withCover('./images/b.jpg') }), /^Error: Cover declared in the language file was not found: \/.*\/images\/b\.jpg$/);
	await assert.rejects(missing({ 'index.md': '---\ncover: ./images/c.jpg\n---\n' }), /^Error: Cover declared in index\.md was not found: \/.*\/images\/c\.jpg$/);
	await assert.rejects(missing({}), /^Error: No cover found\./);
});
