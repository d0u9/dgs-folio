import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { requireLocalRequest } from '../http.mjs';
import { startEditor } from './harness.mjs';

const bundle = 'content/writing/260101-first';
const gallery = 'content/collection/example/gallery.jsonc';

test('refuses to save over a change made elsewhere', async (t) => {
	const editor = await startEditor(t);
	const cases = [
		['/api/content/item?type=writing&id=260101-first', '/api/content/item', `${bundle}/zh.md`, {}],
		['/api/gallery?id=collection/example', '/api/gallery', gallery, {}],
		['/api/gallery?id=collection/example', '/api/gallery/delete', gallery, { filename: '02.jpg' }],
		['/api/config?id=site', '/api/config', 'content/site.config.jsonc', {}],
		['/api/template?id=journal-zh', '/api/template', 'templates/journal/zh.md', {}],
	];
	for (const [open, save, file, extra] of cases) {
		const { body } = await editor.get(open);
		const outside = `${await editor.read(file)}\n`;
		await editor.write(file, outside);
		const refused = await editor.post(save, { ...body, ...extra });
		assert.deepEqual([refused.status, refused.body.code], [409, 'stale-version'], save);
		assert.equal(await editor.read(file), outside);
	}
	assert.equal(await editor.read('content/collection/example/images/02.jpg'), 'two');
});

test('saves twice in a row with the version each save returns', async (t) => {
	const editor = await startEditor(t);
	const { body } = await editor.get('/api/content/item?type=writing&id=260101-first');
	const first = await editor.post('/api/content/item', { ...body, en: 'One\n' });
	assert.equal((await editor.post('/api/content/item', { ...body, en: 'Two\n' })).status, 409);
	assert.equal((await editor.post('/api/content/item', { ...body, en: 'Two\n', version: first.body.version })).status, 200);
});

test('refuses a bundle with a missing file instead of emptying it', async (t) => {
	const editor = await startEditor(t);
	const { body: { zh, ...body } } = await editor.get('/api/content/item?type=writing&id=260101-first');
	const refused = await editor.post('/api/content/item', body);
	assert.deepEqual([refused.status, refused.body.code], [400, 'incomplete-bundle']);
	assert.equal(await editor.read(`${bundle}/zh.md`), zh);
});

test('opening a gallery reports missing images without touching the file', async (t) => {
	const editor = await startEditor(t);
	const before = await editor.read(gallery);
	await rm(path.join(editor.root, 'content/collection/example/images/01.jpg'));
	const { body } = await editor.get('/api/gallery?id=collection/example');
	assert.deepEqual(body.missingImages, ['01.jpg']);
	assert.equal(body.cover, '02.jpg');
	assert.equal(await editor.read(gallery), before);
	assert.equal((await editor.post('/api/gallery', body)).status, 200);
	assert.doesNotMatch(await editor.read(gallery), /01\.jpg/);
});

test('does not open a gallery file that does not parse', async (t) => {
	const editor = await startEditor(t);
	await editor.write(gallery, '{ "images": [ { "src": "01.jpg" ');
	const { status, body } = await editor.get('/api/gallery?id=collection/example');
	assert.deepEqual([status, body.code], [409, 'invalid-gallery']);
});

test('keeps a character whose bytes arrive in two chunks', async (t) => {
	const editor = await startEditor(t);
	const { body } = await editor.get('/api/content/item?type=writing&id=260101-first');
	const zh = '湖边的下午 📷\n';
	const bytes = Buffer.from(JSON.stringify({ ...body, zh }));
	// One cut inside a three-byte character, one inside a four-byte one.
	const cuts = [bytes.indexOf('湖') + 1, bytes.indexOf('📷') + 2];
	const chunks = [bytes.subarray(0, cuts[0]), bytes.subarray(cuts[0], cuts[1]), bytes.subarray(cuts[1])];
	assert.equal((await editor.postChunks('/api/content/item', chunks)).status, 200);
	assert.equal(await editor.read(`${bundle}/zh.md`), zh);
});

// Not `fetch`, which does not let a caller choose the Host.
const send = (editor, { method = 'POST', url = '/api/content/delete', headers }) => new Promise((resolve, reject) => {
	const request = httpRequest(`${editor.origin}${url}`, { method, headers }, async (response) => {
		const body = Buffer.concat(await response.toArray()).toString('utf8');
		resolve([response.statusCode, response.statusCode === 403 ? JSON.parse(body).code : undefined]);
	});
	request.on('error', reject);
	request.end(method === 'POST' ? JSON.stringify({ type: 'writing', id: '260101-first' }) : undefined);
});

test('refuses what another website makes the browser send', async (t) => {
	for (const base of ['/', '/editor']) {
		const editor = await startEditor(t, { base });
		const { host } = new URL(editor.origin);
		const { port } = new URL(editor.origin);
		const mount = base === '/' ? '' : base;
		const url = `${mount}/api/content/delete`;
		for (const origin of ['https://site.example.com', 'null', '', 'http://127.0.0.1:1', `http://localhost:${port}`, `http://${host}.example.com`]) {
			assert.deepEqual(await send(editor, { url, headers: { origin, 'content-type': 'text/plain' } }), [403, 'foreign-origin'], origin);
		}
		for (const foreign of [`site.example.com:${port}`, `localhost.example.com:${port}`, `127.0.0.1.example.com:${port}`]) {
			assert.deepEqual(await send(editor, { url, headers: { host: foreign, origin: `http://${foreign}` } }), [403, 'foreign-host'], foreign);
			assert.deepEqual(await send(editor, { method: 'GET', url: `${mount}/api/configs`, headers: { host: foreign } }), [403, 'foreign-host'], foreign);
		}
		assert.match(await editor.read(`${bundle}/index.md`), /draft: true/);
	}
});

test('refuses another device that calls itself localhost', () => {
	const from = (remoteAddress) => () => requireLocalRequest({ method: 'GET', headers: { host: 'localhost:4321' }, socket: { remoteAddress } });
	for (const address of ['192.0.2.7', '::ffff:192.0.2.7', '2001:db8::1', '::1:7', undefined]) assert.throws(from(address), { code: 'foreign-host' }, address);
	for (const address of ['127.0.0.1', '::ffff:127.0.0.1', '::1']) assert.doesNotThrow(from(address), address);
});

test('accepts the page itself under each local name, and a program without an origin', async (t) => {
	const editor = await startEditor(t);
	const { port } = new URL(editor.origin);
	for (const name of ['localhost', '127.0.0.1', '[::1]']) {
		const host = `${name}:${port}`;
		assert.deepEqual(await send(editor, { url: '/api/content/create', headers: { host, origin: `http://${host}` } }), [400, undefined], host);
		assert.deepEqual(await send(editor, { method: 'GET', url: '/api/configs', headers: { host } }), [200, undefined], host);
	}
	assert.deepEqual(await send(editor, { headers: {} }), [200, undefined]);
});
