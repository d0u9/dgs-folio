import assert from 'node:assert/strict';
import { mkdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { startEditor } from './harness.mjs';

const bundle = 'content/writing/260101-first';
const project = 'content/projects/long-road';
const projectFiles = {
	[`${project}/project.jsonc`]: '{ "title": "Long Road", "urlSlug": "road", "volumes": [{ "slug": "i", "label": "I" }, { "slug": "ii" }] }\n',
	[`${project}/gallery.jsonc`]: '{ "cover": "a.jpg", "images": [{ "filename": "b.jpg", "hidden": true, "capturedAt": "2026-01-02", "details": { "en": { "description": "B" } } }, { "filename": "a.jpg" }] }\n',
	[`${project}/gallery/a.jpg`]: 'a',
	[`${project}/gallery/b.jpg`]: 'b',
	'content/projects/untold-story/project.jsonc': '{}\n',
	'content/projects/untold-story/gallery/1.jpg': '1',
	'content/collection/night-walk/images/10.jpg': 'ten',
	'content/collection/night-walk/images/2.jpg': 'two',
};
const none = { title: '', description: '', location: '' };

test('finds the collections, the projects and their files', async (t) => {
	const editor = await startEditor(t, { extra: projectFiles });
	assert.deepEqual((await editor.get('/api/galleries')).body, [
		{ id: 'collection/example', label: 'Example', kind: 'collection' },
		{ id: 'collection/night-walk', label: 'Night walk', kind: 'collection' },
		{ id: 'projects/long-road', label: 'Long Road / Gallery', kind: 'project' },
		{ id: 'projects/untold-story', label: 'Untold story / Gallery', kind: 'project' },
	]);
	const book = (volume, name, language) => ({ id: `book-long-road-${volume}-${language}`, kind: 'book', name, language, path: `${project}/volumes/${volume}/book.${language}.json` });
	assert.deepEqual((await editor.get('/api/configs')).body.slice(3), [
		{ id: 'project-long-road', kind: 'project', name: 'Long Road', path: `${project}/project.jsonc` },
		book('i', 'I', 'zh'), book('i', 'I', 'en'), book('ii', 'ii', 'zh'), book('ii', 'ii', 'en'),
		{ id: 'project-untold-story', kind: 'project', name: 'Untold story', path: 'content/projects/untold-story/project.jsonc' },
		{ id: 'gallery-collection-example', kind: 'gallery', name: 'Example', path: 'content/collection/example/gallery.jsonc' },
		{ id: 'gallery-collection-night-walk', kind: 'gallery', name: 'Night walk', path: 'content/collection/night-walk/gallery.jsonc' },
		{ id: 'gallery-projects-long-road', kind: 'gallery', name: 'Long Road / Gallery', path: `${project}/gallery.jsonc` },
		{ id: 'gallery-projects-untold-story', kind: 'gallery', name: 'Untold story / Gallery', path: 'content/projects/untold-story/gallery.jsonc' },
	]);
});

test('opens a gallery without a file, its images by number', async (t) => {
	const editor = await startEditor(t, { extra: projectFiles });
	const { body } = await editor.get('/api/gallery?id=collection/night-walk');
	assert.deepEqual([body.source, body.cover, body.publicPath, body.missingImages, body.imageSizes], ['', '2.jpg', '/collection/night-walk/', [], { '2.jpg': 3, '10.jpg': 3 }]);
	assert.deepEqual(body.images.map(({ filename }) => filename), ['2.jpg', '10.jpg']);
	const saved = await editor.post('/api/gallery', body);
	assert.equal(saved.body.source, '{\n  // Edit with `pnpm content:edit`. Array order controls the public gallery sequence.\n  "cover": "2.jpg",\n  "images": [\n    {\n      "src": "2.jpg"\n    },\n    {\n      "src": "10.jpg"\n    }\n  ]\n}\n');
});

test('keeps what a project says about its photographs', async (t) => {
	const editor = await startEditor(t, { extra: projectFiles });
	const { body } = await editor.get('/api/gallery?id=projects/long-road');
	assert.deepEqual([body.label, body.kind, body.configPath, body.publicPath, body.cover], ['Long Road / Gallery', 'project', `${project}/gallery.jsonc`, '/projects/road/gallery/', 'a.jpg']);
	assert.deepEqual(body.images, [
		{ filename: 'b.jpg', hidden: true, capturedAt: '2026-01-02', en: { ...none, description: 'B' }, zh: none },
		{ filename: 'a.jpg', hidden: false, capturedAt: '', en: none, zh: none },
	]);
	const [first, second] = body.images;
	const saved = await editor.post('/api/gallery', { ...body, images: [first, { ...second, zh: { ...none, title: ' A ' } }] });
	assert.deepEqual(JSON.parse(saved.body.source.replace(/^\s*\/\/.*$/m, '')), {
		cover: 'a.jpg',
		images: [
			{ filename: 'b.jpg', hidden: true, capturedAt: '2026-01-02', details: { en: { description: 'B' } } },
			{ filename: 'a.jpg', details: { zh: { title: 'A' } } },
		],
	});
});

test('keeps what a Collection says about its photographs', async (t) => {
	const editor = await startEditor(t);
	const { body } = await editor.get('/api/gallery?id=collection/example');
	const [first, second] = body.images;
	const saved = await editor.post('/api/gallery', { ...body, images: [{ ...first, hidden: true, capturedAt: ' 2026 ', zh: { ...none, location: 'Z' } }, second] });
	assert.deepEqual(JSON.parse(saved.body.source.replace(/^\s*\/\/.*$/m, '')).images, [
		{ src: '02.jpg', hidden: true, en: { description: 'Second' }, zh: { location: 'Z' }, capturedAt: '2026' }, { src: '01.jpg' },
	]);
});

test('shows a new file, a staged change and a renamed one', async (t) => {
	const editor = await startEditor(t);
	const diff = async (file, area = 'changes', full = false) => (await editor.get(`/api/git/diff?area=${area}&file=${file}${full ? '&full=true' : ''}`)).body;
	await editor.write('new.txt', 'one\ntwo\n');
	assert.deepEqual(await diff('new.txt'), { file: 'new.txt', patch: '--- /dev/null\n+++ b/new.txt\n@@ -0,0 +1,2 @@\n+one\n+two' });
	await editor.write('new.bin', 'a\0b');
	assert.deepEqual(await diff('new.bin'), { file: 'new.bin', patch: '', notice: { code: 'untracked-binary' } });
	await editor.write('big.txt', 'x'.repeat(2_100_000));
	assert.deepEqual(await diff('big.txt'), { file: 'big.txt', patch: '', notice: { code: 'diff-omitted', values: { size: '2.1' } } });
	const long = Array.from({ length: 30 }, (_, line) => `${line}\n`).join('');
	await editor.write(`${bundle}/en.md`, long);
	editor.git('commit', '--quiet', '-m', 'Long', '--', `${bundle}/en.md`);
	await editor.write(`${bundle}/en.md`, `${long}end\n`);
	editor.git('add', `${bundle}/en.md`);
	assert.match((await diff(`${bundle}/en.md`, 'staged')).patch, /^@@ -28,3 \+28,4 @@$/m);
	assert.match((await diff(`${bundle}/en.md`, 'staged', true)).patch, /^@@ -1,30 \+1,31 @@$/m);
	await editor.write(`${bundle}/images/01.jpg`, 'changed');
	editor.git('add', `${bundle}/images/01.jpg`);
	const image = await diff(`${bundle}/images/01.jpg`, 'staged');
	assert.deepEqual([image.leftSize, image.rightSize], [3, 7]);
	editor.git('mv', `${bundle}/zh.md`, `${bundle}/moved.md`);
	const { body } = await editor.get('/api/git/status');
	assert.deepEqual(body.staged.find(({ code }) => code === 'R'), { path: `${bundle}/moved.md`, indexStatus: 'R', worktreeStatus: ' ', code: 'R' });
	assert.ok(body.changes.some(({ path: file, code }) => file === 'new.txt' && code === 'U'));
	assert.equal(body.staged.length, 3);
});

test('counts what a branch without an upstream has over its remote', async (t) => {
	const editor = await startEditor(t);
	editor.addRemote();
	const count = async () => { const { ahead, behind, unpublished } = (await editor.get('/api/git/status')).body.current; return { ahead, behind, unpublished }; };
	assert.deepEqual(await count(), { ahead: 0, behind: 0, unpublished: true });
	editor.git('commit', '--quiet', '--allow-empty', '-m', 'Pushed');
	editor.git('push', '--quiet', 'origin', 'main');
	editor.git('commit', '--quiet', '--allow-empty', '-m', 'Local');
	assert.deepEqual(await count(), { ahead: 1, behind: 0, unpublished: false });
	editor.git('reset', '--quiet', '--soft', 'HEAD~2');
	assert.deepEqual(await count(), { ahead: 0, behind: 1, unpublished: false });
	editor.git('switch', '--quiet', '--detach');
	assert.equal((await editor.get('/api/git/status')).body.current, undefined);
});

test('says what is wrong with each kind of request', async (t) => {
	const editor = await startEditor(t);
	const { images, version, ...gallery } = (await editor.get('/api/gallery?id=collection/example')).body;
	const entry = { type: 'writing', id: '260101-first' };
	const photo = { id: 'collection/example', images, version, cover: '01.jpg' };
	const draft = { id: '260101-first', lang: 'en', index: '', markdown: '' };
	assert.equal(gallery.kind, 'collection');
	for (const [url, body, status, code] of [
		['/api/git/diff?area=other&file=x', undefined, 400, 'invalid-area'],
		['/api/git/diff?area=changes', undefined, 409, 'not-changed'],
		['/api/git/image', undefined, 400, 'invalid-image-diff'],
		['/api/git/stage', { files: [] }, 400, 'invalid-files'],
		['/api/git/commit', { message: 5 }, 400, 'invalid-commit-message'],
		['/api/content?type=other', undefined, 400, 'unknown-content-type'],
		['/api/content/create', { type: 'other' }, 400, 'unknown-content-type'],
		['/api/content/create', { type: 'writing' }, 400, 'invalid-writing-name'],
		['/api/content/item?type=writing&id=../x', undefined, 400, 'invalid-bundle'],
		['/api/content/item', { type: 'other', id: 'x' }, 400, 'invalid-bundle'],
		['/api/content/rename', { ...entry, newId: '../x' }, 400, 'invalid-bundle'],
		['/api/content/rename', { ...entry, newId: 'nope' }, 400, 'invalid-writing-id'],
		['/api/content/rename', { ...entry, id: '260101-none', newId: '260101-other' }, 404, 'bundle-not-found'],
		['/api/content/delete', { ...entry, id: '260101-none' }, 404, 'directory-not-found'],
		['/api/content/upload', { ...entry, filename: 'x.txt' }, 400, 'invalid-image-upload'],
		['/api/content/upload', { ...entry, filename: 'x.jpg' }, 400, 'invalid-image-data'],
		['/api/content/delete-image', { ...entry, filename: '../x.jpg' }, 400, 'invalid-image'],
		['/content-image?type=writing&id=260101-first', undefined, 400, 'invalid-image'],
		['/api/gallery', { ...photo, images: [{ filename: 'none.jpg' }] }, 400, 'unknown-gallery-image'],
		['/api/gallery/delete', { ...photo, id: 'none' }, 400, 'invalid-gallery-data'],
		['/api/gallery/delete', { ...photo, filename: 'x.txt' }, 400, 'invalid-image'],
		['/api/gallery/delete', { ...photo, filename: 'none.jpg' }, 400, 'not-in-gallery'],
		['/api/gallery/delete', { ...photo, filename: '01.jpg' }, 400, 'image-is-cover'],
		['/api/gallery/delete', { ...photo, images: images.map((image) => ({ ...image, hidden: image.filename === '01.jpg' })), filename: '02.jpg' }, 400, 'last-visible-image'],
		['/api/gallery/upload', { ...photo, filename: 'x.txt' }, 400, 'invalid-image-upload'],
		['/api/gallery/upload', { ...photo, filename: 'x.jpg' }, 400, 'invalid-image-data'],
		['/api/gallery/upload', { ...photo, filename: 'x.GIF', data: 'data:image/gif;base64,R0lG' }, 400, 'gif-in-gallery'],
		['/image?id=collection/example', undefined, 400, 'invalid-image'],
		['/api/wechat/draft/check', { ...draft, lang: 'fr' }, 400, 'invalid-draft-choice'],
		['/api/wechat/draft/check', { ...draft, index: 5 }, 400, 'invalid-draft-content'],
		['/api/wechat/draft/save', { ...draft, author: 'a'.repeat(121) }, 400, 'invalid-author'],
		['/api/wechat/draft/save', draft, 501, 'wechat-not-installed'],
		['/api/config', { id: 'site', source: 'x'.repeat(2_000_001) }, 413, 'request-too-large'],
	]) {
		const answer = body ? await editor.post(url, body) : await editor.get(url);
		assert.deepEqual([answer.status, answer.body.code], [status, code], `${url} ${JSON.stringify(body)?.slice(0, 200)}`);
	}
	const same = await editor.post('/api/content/rename', { ...entry, newId: entry.id });
	assert.deepEqual([same.status, same.body.id], [200, entry.id]);
	assert.equal(editor.git('status', '--porcelain', 'content'), '');
});

test('hands a draft to the WeChat adapter, with the credentials only when it is saved', async (t) => {
	t.after(() => { delete process.env.INVENTED_CREDENTIAL; });
	const editor = await startEditor(t, { extra: {
		'.env': 'INVENTED_CREDENTIAL=example\n',
		'scripts/wechat-draft.mjs': `const seen = (options) => ({ ...options, credential: process.env.INVENTED_CREDENTIAL });
export const defaultAuthor = () => 'alice';
export const checkWechatDraft = async (options) => seen(options);
export const saveWechatDraft = async (options) => seen(options);\n`,
	} });
	assert.deepEqual((await editor.get('/api/wechat/author')).body, { author: 'alice' });
	const draft = { id: '260101-first', lang: 'zh', index: 'I', markdown: 'M' };
	const handed = { root: editor.root, bundleDirectory: path.join(editor.root, bundle), lang: 'zh', indexSource: 'I', markdownSource: 'M' };
	assert.deepEqual((await editor.post('/api/wechat/draft/check', { ...draft, author: ' ' })).body, handed);
	assert.deepEqual((await editor.post('/api/wechat/draft/save', { ...draft, author: ' bob ' })).body, { ...handed, author: 'bob', credential: 'example' });
});

test('finds a Collection and a project that were added after the start', async (t) => {
	const editor = await startEditor(t);
	assert.equal((await editor.get('/api/galleries')).body.length, 1);
	for (const [file, text] of Object.entries(projectFiles)) {
		await mkdir(path.dirname(path.join(editor.root, file)), { recursive: true });
		await editor.write(file, text);
	}
	assert.deepEqual((await editor.get('/api/galleries')).body.map(({ id }) => id), ['collection/example', 'collection/night-walk', 'projects/long-road', 'projects/untold-story']);
	assert.equal((await editor.get('/api/gallery?id=projects/long-road')).status, 200);
	assert.ok((await editor.get('/api/configs')).body.some(({ id }) => id === 'project-long-road'));
	await editor.write(`${project}/project.jsonc`, '{ "title": "Renamed" }\n');
	assert.equal((await editor.get('/api/config?id=project-long-road')).body.name, 'Renamed');
});
