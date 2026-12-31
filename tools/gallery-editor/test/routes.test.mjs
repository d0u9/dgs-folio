import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { siteConfig } from '../../../scripts/test-site.mjs';
import { startEditor } from './harness.mjs';

const bundle = 'content/writing/260101-first';
const identify = (editor) => {
	editor.git('config', 'user.name', 'alice');
	editor.git('config', 'user.email', 'alice@example.com');
	// The harness links these in without committing them, and an update wants a clean tree.
	editor.git('config', 'core.excludesFile', path.join(editor.root, '.git/ignored'));
	return editor.write('.git/ignored', 'node_modules\ntools\n');
};
const commitFile = async (editor, file, source) => {
	await editor.write(file, source);
	editor.git('add', '--', file);
	editor.git('commit', '--quiet', '-m', `Change ${file}`);
};
/** A repository whose branch `main` is pushed. */
const startPublished = async (t) => {
	const editor = await startEditor(t);
	await identify(editor);
	editor.addRemote();
	editor.git('push', '--quiet', '-u', 'origin', 'main');
	return editor;
};
const update = (editor) => editor.post('/api/git/update', {});
const push = (editor) => editor.post('/api/git/push', {});
const remoteHead = (editor) => editor.git('--git-dir', path.join(editor.root, '.git/remote.git'), 'rev-parse', 'main');

test('takes the commits of the remote, and puts what was not pushed after them', async (t) => {
	const editor = await startPublished(t);
	assert.deepEqual((({ count, dependencies }) => [count, dependencies])((await update(editor)).body), [0, false]);
	await editor.pushElsewhere('content/new.txt', 'New\n');
	const { status, body } = await update(editor);
	assert.deepEqual([status, body.count, body.dependencies, body.destination], [200, 1, false, 'origin/main']);
	assert.equal(await editor.read('content/new.txt'), 'New\n');
	assert.equal(editor.git('rev-parse', 'main'), remoteHead(editor));

	await commitFile(editor, `${bundle}/en.md`, 'Local\n');
	await editor.pushElsewhere('pnpm-lock.yaml', 'lock\n');
	const second = (await update(editor)).body;
	assert.deepEqual([second.count, second.dependencies, second.status.current.ahead, second.status.current.behind], [1, true, 1, 0]);
	assert.equal(await editor.read(`${bundle}/en.md`), 'Local\n');
	assert.equal(editor.git('rev-parse', 'main~1'), remoteHead(editor));
});

test('refuses an update over changes, without a branch or before the first push', async (t) => {
	const editor = await startEditor(t);
	await identify(editor);
	editor.addRemote();
	const refusal = async () => { const { status, body } = await update(editor); return [status, body.code]; };
	assert.deepEqual(await refusal(), [409, 'nothing-published']);
	await editor.write('new.txt', 'New\n');
	assert.deepEqual(await refusal(), [409, 'dirty-worktree']);
	assert.equal(await editor.read('new.txt'), 'New\n');
	await commitFile(editor, 'new.txt', 'New\n');
	editor.git('switch', '--quiet', '--detach');
	assert.deepEqual(await refusal(), [409, 'no-branch']);
	assert.equal((await push(editor)).body.code, 'no-branch');
});

test('undoes an update that conflicts', async (t) => {
	const editor = await startPublished(t);
	await editor.pushElsewhere(`${bundle}/en.md`, 'Theirs\n');
	await commitFile(editor, 'content/first.txt', 'First\n');
	await commitFile(editor, `${bundle}/en.md`, 'Ours\n');
	const before = editor.git('rev-parse', 'main');
	const { status, body } = await update(editor);
	assert.deepEqual([status, body.code, body.values], [409, 'update-conflict', { branch: 'main', destination: 'origin/main' }]);
	assert.equal(editor.git('branch', '--show-current').trim(), 'main');
	assert.deepEqual([editor.git('rev-parse', 'main'), editor.git('status', '--porcelain')], [before, '']);
	assert.equal(await editor.read(`${bundle}/en.md`), 'Ours\n');
});

test('pushes a new branch, then its commits, and refuses when there is nothing or the remote is ahead', async (t) => {
	const editor = await startEditor(t);
	await identify(editor);
	editor.addRemote();
	assert.equal((await push(editor)).status, 200);
	assert.equal(editor.git('rev-parse', '--abbrev-ref', 'main@{upstream}').trim(), 'origin/main');
	assert.equal((await push(editor)).body.code, 'nothing-to-push');
	await commitFile(editor, `${bundle}/en.md`, 'Pushed\n');
	assert.equal((await push(editor)).status, 200);
	assert.equal(remoteHead(editor), editor.git('rev-parse', 'main'));
	// Nothing here has fetched the other commit yet: the push finds it itself.
	await editor.pushElsewhere('content/new.txt', 'New\n');
	await commitFile(editor, `${bundle}/en.md`, 'Late\n');
	const refused = await push(editor);
	assert.deepEqual([refused.status, refused.body.code, refused.body.values], [409, 'diverged', { branch: 'main', destination: 'origin/main', ahead: 1, behind: 1 }]);
	assert.equal((await update(editor)).status, 200);
	assert.equal((await push(editor)).status, 200);
	assert.equal(remoteHead(editor), editor.git('rev-parse', 'main'));
});

test('stages and unstages files and directories, and refuses paths outside the changes', async (t) => {
	const editor = await startEditor(t);
	await editor.write(`${bundle}/en.md`, 'Changed\n');
	await editor.write(`${bundle}/zh.md`, 'Changed\n');
	const count = async (route, body) => (await editor.post(`/api/git/${route}`, body)).body.staged?.length;
	assert.equal(await count('stage', { directory: bundle }), 2);
	assert.equal(await count('unstage', { file: `${bundle}/en.md` }), 1);
	assert.equal(await count('unstage', { directory: 'content' }), 0);
	assert.equal(await count('stage', { files: [`${bundle}/en.md`, `${bundle}/zh.md`] }), 2);
	for (const body of [{ file: '../outside' }, { directory: '../outside' }, { directory: 'templates' }, {}]) {
		for (const route of ['stage', 'unstage', 'discard']) assert.ok([400, 409].includes((await editor.post(`/api/git/${route}`, body)).status));
	}
	assert.equal((await editor.post('/api/git/commit', { message: ' ' })).status, 400);
	await count('unstage', { directory: 'content' });
	assert.equal((await editor.post('/api/git/commit', { message: 'Nothing' })).status, 409);
	assert.equal((await editor.post('/api/git/discard', { directory: 'content' })).body.discarded, 2);
});

test('shows text and image differences by side', async (t) => {
	const editor = await startEditor(t);
	const file = `${bundle}/images/01.jpg`;
	await editor.write(file, 'changed');
	await editor.write(`${bundle}/en.md`, 'Changed\n');
	assert.match((await editor.get(`/api/git/diff?area=changes&file=${bundle}/en.md`)).body.patch, /^\+Changed$/m);
	const { body } = await editor.get(`/api/git/diff?area=changes&file=${file}`);
	assert.deepEqual([body.kind, body.leftSize, body.rightSize], ['image', 3, 7]);
	const side = (name, area = 'changes', target = file) => editor.request(`/api/git/image?file=${target}&area=${area}&side=${name}`);
	const left = await side('left');
	assert.deepEqual([left.status, left.headers.get('content-type'), left.headers.get('cache-control')], [200, 'image/jpeg', 'no-store']);
	assert.equal(await left.text(), 'one');
	assert.equal(await (await side('right')).text(), 'changed');
	assert.equal((await side('middle')).status, 400);
	assert.equal((await side('left', 'staged')).status, 409);
	await editor.write(`${bundle}/images/02.png`, 'new');
	assert.equal((await side('left', 'changes', `${bundle}/images/02.png`)).status, 404);
});

test('serves images of bundles and galleries and nothing else', async (t) => {
	const editor = await startEditor(t);
	for (const [url, text] of [['/content-image?type=writing&id=260101-first', 'one'], ['/image?id=collection/example', 'one']]) {
		const image = await editor.request(`${url}&filename=01.jpg`);
		assert.deepEqual([image.status, image.headers.get('content-type'), image.headers.get('cache-control')], [200, 'image/jpeg', 'private, max-age=3600']);
		assert.equal(await image.text(), text);
		assert.equal((await editor.request(`${url}&filename=../index.md`)).status, 400);
		assert.equal((await editor.request(`${url}&filename=..%2F01.jpg`)).status, 400);
		const missing = await editor.request(`${url}&filename=09.jpg`, { signal: AbortSignal.timeout(5000) });
		assert.deepEqual([missing.status, (await missing.json()).code], [404, 'missing-image']);
	}
});

test('edits a config value in the buffer, keeping comments and the file on disk', async (t) => {
	const editor = await startEditor(t);
	const source = await editor.read('content/site.config.jsonc');
	const edit = (body) => editor.post('/api/config/edit', { source, ...body });
	const { body } = await edit({ path: ['site', 'name'], value: 'Changed' });
	assert.equal(body.source, source.replace('Example', 'Changed'));
	assert.equal(body.value.site.name, 'Changed');
	assert.deepEqual((await edit({ path: [] })).body.value, siteConfig());
	assert.deepEqual((await edit({ path: ['site', 'name'] })).body.value, siteConfig({ site: { url: 'https://example.com', description: 'Invented.', timezone: 'Asia/Tokyo' } }));
	assert.equal((await edit({ path: [], source: '{ broken' })).status, 400);
	assert.equal((await edit({})).status, 400);
	assert.equal(await editor.read('content/site.config.jsonc'), source);
});

test('lists what can be edited and refuses unknown entries', async (t) => {
	const editor = await startEditor(t);
	assert.deepEqual((await editor.get('/api/content?type=writing')).body, [{ id: '260101-first', label: '260101-first', draft: true, archived: false }]);
	assert.deepEqual((await editor.get('/api/galleries')).body, [{ id: 'collection/example', label: 'Example', kind: 'collection' }]);
	assert.deepEqual((await editor.get('/api/configs')).body.map(({ id }) => id), ['site', 'about-zh', 'about-en', 'gallery-collection-example']);
	assert.equal((await editor.get('/api/templates')).body.length, 6);
	assert.deepEqual((await editor.get('/api/tags')).body, []);
	for (const route of ['config', 'template', 'gallery']) {
		assert.equal((await editor.get(`/api/${route}?id=missing`)).status, 404);
		assert.equal((await editor.post(`/api/${route}`, { id: 'missing' })).status, 400);
	}
	assert.equal((await editor.get('/api/wechat/author')).status, 501);
	assert.equal((await editor.post('/api/wechat/draft/check', {})).status, 400);
});

test('serves its page below the mount and hands every other address on', async (t) => {
	const editor = await startEditor(t, { base: '/editor' });
	const redirect = async (url) => {
		const response = await editor.request(url);
		return [response.status, response.headers.get('location')];
	};
	assert.deepEqual(await redirect('/editor'), [302, '/editor/']);
	assert.deepEqual(await redirect('/editor/writing/'), [302, '/editor/writing']);
	for (const url of ['/editor/', '/editor/writing', '/editor/journal/2026/260102-0304']) {
		const page = await editor.request(url);
		assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
		const html = await page.text();
		assert.match(html, /<base href="\/editor\/">/);
		assert.match(html, /Example/);
	}
	for (const script of ['app.js', 'diff.js']) assert.equal((await editor.request(`/editor/${script}`)).headers.get('content-type'), 'text/javascript; charset=utf-8');
	assert.equal((await editor.get('/editor/api/galleries')).status, 200);
	for (const url of ['/', '/api/galleries', '/editor/missing', '/editor/server.mjs', '/editor/api/missing', '/editor/constructor']) {
		assert.deepEqual(await editor.get(url), { status: 404, body: { error: 'Not found' } });
	}
	assert.equal((await editor.request('/editor/api/galleries', { method: 'POST' })).status, 404);
});
