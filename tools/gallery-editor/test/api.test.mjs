import assert from 'node:assert/strict';
import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { siteConfigText } from '../../../scripts/test-site.mjs';
import { startEditor } from './harness.mjs';

const item = '/api/content/item?type=writing&id=260101-first';
const bundle = 'content/writing/260101-first';
const image = (text) => `data:image/jpeg;base64,${Buffer.from(text).toString('base64')}`;

test('saves the three Markdown files of a bundle', async (t) => {
	const editor = await startEditor(t);
	const { body } = await editor.get(item);
	const saved = await editor.post('/api/content/item', { ...body, en: 'New English\n', zh: 'New Chinese\n' });
	assert.equal(saved.status, 200);
	assert.equal(saved.body.path, bundle);
	assert.equal(await editor.read(`${bundle}/en.md`), 'New English\n');
	assert.equal(await editor.read(`${bundle}/zh.md`), 'New Chinese\n');
	assert.equal(await editor.read(`${bundle}/index.md`), body.index);
});

test('creates a Writing and a Journal bundle from the templates', async (t) => {
	const editor = await startEditor(t);
	for (const payload of [{ type: 'writing', slug: 'second' }, { type: 'journal' }]) {
		const { status, body } = await editor.post('/api/content/create', payload);
		assert.equal(status, 201);
		const directory = `content/${payload.type}/${body.id}`;
		assert.deepEqual((await readdir(path.join(editor.root, directory))).sort(), ['en.md', 'images', 'index.md', 'zh.md']);
		assert.equal(await editor.read(`${directory}/en.md`), await editor.read(`templates/${payload.type}/en.md`));
		assert.doesNotMatch(await editor.read(`${directory}/index.md`), /1987/);
		const again = await editor.post('/api/content/create', payload);
		assert.deepEqual([again.status, again.body.code], [409, 'bundle-exists']);
		assert.match(again.body.error, /already exists/);
	}
});

test('renames a bundle, creating the year, and refuses a taken or malformed name', async (t) => {
	const editor = await startEditor(t);
	const moved = await editor.post('/api/content/rename', { type: 'journal', id: '2026/260102-0304', newId: '2025/250102-0304' });
	assert.equal(moved.status, 200);
	assert.equal(await editor.read('content/journal/2025/250102-0304/en.md'), 'Entry.\n');
	await editor.post('/api/content/create', { type: 'writing', slug: 'second' });
	const { body } = await editor.get('/api/content?type=writing');
	const other = body.find(({ id }) => id !== '260101-first').id;
	const taken = await editor.post('/api/content/rename', { type: 'writing', id: '260101-first', newId: other });
	assert.deepEqual([taken.status, taken.body.code], [409, 'bundle-exists']);
	assert.match(taken.body.error, /already exists/);
	assert.equal((await editor.post('/api/content/rename', { type: 'writing', id: '260101-first', newId: 'nope' })).status, 400);
	assert.match(await editor.read(`${bundle}/en.md`), /First/);
});

test('deletes a whole bundle', async (t) => {
	const editor = await startEditor(t);
	assert.equal((await editor.post('/api/content/delete', { type: 'writing', id: '260101-first' })).status, 200);
	await assert.rejects(editor.read(`${bundle}/en.md`), { code: 'ENOENT' });
	assert.equal((await editor.post('/api/content/delete', { type: 'writing', id: '../collection' })).status, 400);
	assert.equal((await editor.post('/api/content/delete', { type: 'writing', id: '260101-first' })).status, 404);
});

test('uploads beside a file of the same name and deletes only unreferenced images', async (t) => {
	const editor = await startEditor(t);
	const upload = await editor.post('/api/content/upload', { type: 'writing', id: '260101-first', filename: '01.jpg', data: image('new') });
	assert.deepEqual([upload.status, upload.body.filename], [201, '01-2.jpg']);
	assert.equal(await editor.read(`${bundle}/images/01.jpg`), 'one');
	assert.equal(await editor.read(`${bundle}/images/01-2.jpg`), 'new');
	const { body } = await editor.get(item);
	await editor.post('/api/content/item', { ...body, en: '![](./images/01.jpg)\n' });
	assert.equal((await editor.post('/api/content/delete-image', { type: 'writing', id: '260101-first', filename: '01.jpg' })).status, 409);
	assert.deepEqual((await editor.post('/api/content/delete-image', { type: 'writing', id: '260101-first', filename: '01-2.jpg' })).body.images, ['01.jpg']);
});

test('saves, uploads to and deletes from a gallery', async (t) => {
	const editor = await startEditor(t);
	const url = '/api/gallery?id=collection/example';
	const { body } = await editor.get(url);
	assert.deepEqual(body.images.map(({ filename }) => filename), ['02.jpg', '01.jpg']);
	const saved = await editor.post('/api/gallery', { ...body, images: body.images.toReversed() });
	assert.equal(saved.status, 200);
	assert.equal(await editor.read('content/collection/example/gallery.jsonc'), saved.body.source);
	const upload = await editor.post('/api/gallery/upload', { id: 'collection/example', filename: '01.jpg', data: image('new') });
	assert.equal(upload.body.filename, '01-2.jpg');
	const current = (await editor.get(url)).body;
	assert.deepEqual(current.images.map(({ filename }) => filename), ['01.jpg', '02.jpg', '01-2.jpg']);
	assert.equal((await editor.post('/api/gallery/delete', { ...current, filename: '01.jpg' })).status, 400);
	assert.equal((await editor.post('/api/gallery/delete', { ...current, filename: '02.jpg' })).status, 200);
	await assert.rejects(editor.read('content/collection/example/images/02.jpg'), { code: 'ENOENT' });
	assert.doesNotMatch(await editor.read('content/collection/example/gallery.jsonc'), /02\.jpg/);
});

test('leaves an image that is not on disk out of the opened gallery', async (t) => {
	const editor = await startEditor(t);
	await rm(path.join(editor.root, 'content/collection/example/images/02.jpg'));
	const { body } = await editor.get('/api/gallery?id=collection/example');
	assert.deepEqual(body.images.map(({ filename }) => filename), ['01.jpg']);
});

test('saves a config file and a template, and refuses JSON that does not parse', async (t) => {
	const editor = await startEditor(t);
	const config = (await editor.get('/api/config?id=site')).body;
	assert.equal((await editor.post('/api/config', { ...config, source: '{ broken' })).status, 400);
	for (const publish of [['writing', 'writing'], ['unknown'], false, null]) {
		const result = await editor.post('/api/config', { ...config, source: siteConfigText({ publish }) });
		assert.equal(result.status, 400);
		assert.equal(result.body.code, 'invalid-publish');
	}
	assert.equal(await editor.read('content/site.config.jsonc'), config.source);
	assert.equal((await editor.post('/api/config', { ...config, source: siteConfigText() })).status, 200);
	assert.equal(await editor.read('content/site.config.jsonc'), siteConfigText());
	const template = (await editor.get('/api/template?id=writing-en')).body;
	assert.equal((await editor.post('/api/template', { ...template, source: 'Changed\n' })).status, 200);
	assert.equal(await editor.read('templates/writing/en.md'), 'Changed\n');
});

test('discards tracked and untracked changes, and commits what is staged', async (t) => {
	const editor = await startEditor(t);
	await editor.write(`${bundle}/en.md`, 'Changed\n');
	await editor.write('notes.txt', 'Untracked\n');
	assert.equal((await editor.post('/api/git/discard', { files: [`${bundle}/en.md`, 'notes.txt'] })).body.discarded, 2);
	assert.match(await editor.read(`${bundle}/en.md`), /First/);
	await assert.rejects(editor.read('notes.txt'), { code: 'ENOENT' });
	await editor.write(`${bundle}/en.md`, 'Changed\n');
	editor.git('config', 'user.name', 'alice');
	editor.git('config', 'user.email', 'alice@example.com');
	assert.equal((await editor.post('/api/git/stage', { file: `${bundle}/en.md` })).body.staged.length, 1);
	assert.equal((await editor.post('/api/git/commit', { message: 'Change' })).status, 201);
	assert.match(editor.git('log', '-1', '--format=%s'), /^Change$/m);
});

test('section edits keep JSONC comments, escaped names and the final comma', async (t) => {
	const editor = await startEditor(t);
	const source = [
		'{', '  "publish": [', '    // First essay', '    "writing", // Text',
		'    /* Pictures */ "collection",', '    // Notes', '    "jo\\u0075rnal", // Last', '  ],', '  "unrelated": 1', '}', '',
	].join('\r\n');
	const edit = async (before, value) => {
		const result = await editor.post('/api/config/edit', { source: before, path: ['publish'], value });
		assert.equal(result.status, 200);
		assert.deepEqual(result.body.value.publish, value);
		assert.equal(result.body.value.unrelated, 1);
		for (const comment of ['// First essay', '// Text', '/* Pictures */', '// Notes', '// Last']) {
			assert.equal(result.body.source.split(comment).length, 2, comment);
		}
		return result.body.source;
	};
	const moved = await edit(source, ['writing', 'journal', 'collection']);
	assert.ok(moved.indexOf('// Notes') < moved.indexOf('/* Pictures */'));
	assert.ok(moved.includes('"jo\\u0075rnal", // Last'));
	assert.ok(moved.includes('"writing", // Text'));
	assert.equal(await edit(moved, ['writing', 'collection', 'journal']), source);
	const closed = await edit(source, ['writing', 'journal']);
	const one = await edit(closed, ['writing']);
	const empty = await edit(one, []);
	await edit(empty, ['journal']);
});

test('turning a last section on or off keeps comments in a single line list', async (t) => {
	const editor = await startEditor(t);
	const source = '{"publish":["writing" /* first */, "about" /* intro */]}';
	const edit = async (source, value) => (await editor.post('/api/config/edit', { source, path: ['publish'], value })).body;
	const fewer = await edit(source, ['writing']);
	assert.deepEqual(fewer.value.publish, ['writing']);
	assert.match(fewer.source, /first.*intro/);
	const more = await edit(fewer.source, ['writing', 'about']);
	assert.deepEqual(more.value.publish, ['writing', 'about']);
	assert.match(more.source, /first.*intro/);
});

test('refuses a site configuration that would stop the build, on saving and on reading', async (t) => {
	for (const [changes, code, path] of [
		[{ homepage: { layout: 'magazine' } }, 'setting-choice', 'homepage.layout'],
		[{ homepage: { blog: { recentWriting: 0 } } }, 'setting-not-count', 'homepage.blog.recentWriting'],
		[{ publish: [], homepage: { layout: 'blog' } }, 'home-needs-section', 'publish'],
		[{ schemaVersion: 1 }, 'setting-version', 'schemaVersion'],
		[{ hompage: {} }, 'setting-unknown', 'hompage'],
	]) {
		const source = siteConfigText(changes);
		const editor = await startEditor(t, { extra: { 'content/site.config.jsonc': source } });
		const config = (await editor.get('/api/config?id=site')).body;
		for (const result of [await editor.post('/api/config', { ...config, source }), await editor.get('/api/sections')]) {
			assert.deepEqual([result.status, result.body.code, result.body.values.path], [400, code, path]);
		}
	}
});
