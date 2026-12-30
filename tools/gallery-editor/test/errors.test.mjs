import assert from 'node:assert/strict';
import { chmod, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { needsChrome, openPage } from '../../../scripts/test-chrome.mjs';
import { startEditor } from './harness.mjs';

const bundle = 'content/writing/260101-first';
// The superuser may read every file, so taking the permission away would prove nothing.
const needsPermissions = { skip: process.getuid?.() === 0 && 'File permissions do not bind the superuser' };
// Given back before the test ends: the harness deletes the directory first thing afterwards.
const whileLocked = async (editor, file, run) => {
	const target = path.join(editor.root, file);
	await chmod(target, 0);
	try { return await run(); } finally { await chmod(target, 0o755); }
};

test('reports a file it may not read instead of treating it as empty', needsPermissions, async (t) => {
	const editor = await startEditor(t);
	const { status, body } = await whileLocked(editor, `${bundle}/index.md`, () => editor.get('/api/content?type=writing'));
	assert.equal(status, 500);
	assert.match(body.error, /EACCES.*index\.md/);
});

test('reports an images directory it may not read', needsPermissions, async (t) => {
	const editor = await startEditor(t);
	const { status, body } = await whileLocked(editor, `${bundle}/images`, () => editor.get('/api/content/item?type=writing&id=260101-first'));
	assert.equal(status, 500);
	assert.match(body.error, /EACCES.*images/);
});

test('still treats a missing index and images directory as empty', async (t) => {
	const editor = await startEditor(t);
	await rm(path.join(editor.root, bundle, 'images'), { recursive: true });
	assert.deepEqual((await editor.get('/api/content/item?type=writing&id=260101-first')).body.images, []);
	await rm(path.join(editor.root, bundle, 'index.md'));
	const { status, body } = await editor.get('/api/content?type=writing');
	assert.equal(status, 200);
	assert.equal(body.length, 1);
});

test('shows the Git panel before the first commit', async (t) => {
	const editor = await startEditor(t);
	editor.git('update-ref', '-d', 'HEAD');
	const { status, body } = await editor.get('/api/git/status');
	assert.equal(status, 200);
	assert.deepEqual(body.recent, []);
});

/** A repository whose remote is a commit ahead, and whose hook `name` runs `script`. */
const startWithHook = async (t, name, script) => {
	const editor = await startEditor(t);
	await editor.write('.git/info/exclude', 'node_modules\ntools\n');
	for (const [key, value] of [['user.name', 'alice'], ['user.email', 'alice@example.com'], ['commit.gpgsign', 'false'], ['core.hooksPath', path.join(editor.root, '.git/hooks')]]) editor.git('config', key, value);
	editor.addRemote();
	editor.git('push', '--quiet', '-u', 'origin', 'main');
	await editor.pushElsewhere('content/new.txt', 'New\n');
	await editor.write(`${bundle}/en.md`, 'Changed\n');
	editor.git('commit', '--quiet', '-am', 'Change');
	await writeFile(path.join(editor.root, '.git/hooks', name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
	return editor;
};

test('says why an update did not start and leaves the branch alone', async (t) => {
	const editor = await startWithHook(t, 'pre-rebase', 'echo refused >&2\nexit 1');
	const before = editor.git('rev-parse', 'main');
	const { status, body } = await editor.post('/api/git/update', {});
	assert.deepEqual([status, body.code], [500, undefined]);
	assert.match(body.error, /refused/);
	assert.equal(editor.git('branch', '--show-current').trim(), 'main');
	assert.deepEqual([editor.git('rev-parse', 'main'), editor.git('status', '--porcelain')], [before, '']);
});

test('says so when a failed update cannot be undone', async (t) => {
	const editor = await startWithHook(t, 'post-checkout', 'touch .git/index.lock');
	const { status, body } = await editor.post('/api/git/update', {});
	assert.deepEqual([status, body.code], [500, 'update-not-undone']);
	assert.match(body.error, /index\.lock/);
});

test('shows in the page that the tags could not be read', { ...needsChrome, skip: needsChrome.skip || needsPermissions.skip }, async (t) => {
	const editor = await startEditor(t);
	const message = await whileLocked(editor, `${bundle}/index.md`, async () => {
		const evaluate = await openPage(t, `${editor.origin}/journal`);
		return evaluate(async () => {
			const shown = () => document.querySelector('#content-message').textContent;
			for (let attempt = 0; attempt < 500 && !shown().includes('EACCES'); attempt += 1) await new Promise((resolve) => { setTimeout(resolve, 10); });
			return shown();
		});
	});
	assert.match(message, /EACCES.*index\.md/);
});

/** The WeChat dialog of a page whose WeChat requests get the answers in `window.answers`. */
const openWechatDialog = async (t) => {
	const editor = await startEditor(t);
	const evaluate = await openPage(t, `${editor.origin}/writing`);
	await evaluate(async () => {
		window.until = async (check) => {
			for (let attempt = 0; attempt < 500; attempt += 1) {
				if (check()) return;
				await new Promise((resolve) => { setTimeout(resolve, 10); });
			}
			throw new Error(`Timed out: ${check}`);
		};
		window.find = (name) => document.querySelector(`#wechat-${name}`);
		window.result = () => find('draft-result').textContent;
		window.close = () => new Promise((resolve) => {
			find('draft-dialog').addEventListener('close', resolve, { once: true });
			find('draft-dialog').close();
		});
		window.confirm = () => true;
		window.answers = {};
		const send = window.fetch;
		window.fetch = (url, options) => {
			const name = Object.keys(window.answers).find((path) => String(url).endsWith(`/api/wechat/${path}`));
			return name ? window.answers[name]() : send(url, options);
		};
		// Loading an entry resets the dialog too, so it has to be over first.
		await until(() => window.location.pathname.includes('260101-first'));
	});
	return evaluate;
};

test('shows why the WeChat author could not be read, and clears it once it can', needsChrome, async (t) => {
	const evaluate = await openWechatDialog(t);
	const [failed, retried] = await evaluate(async () => {
		const state = () => ({ author: find('author').value, message: result(), isError: find('draft-result').classList.contains('is-error') });
		answers.author = async () => Response.json({ error: 'invented failure' }, { status: 500 });
		find('draft-open').click();
		await until(() => result() === 'invented failure');
		const first = state();
		await close();
		answers.author = async () => Response.json({ author: 'alice' });
		find('draft-open').click();
		await until(() => find('author').value === 'alice');
		return [first, state()];
	});
	assert.deepEqual(failed, { author: '', message: 'invented failure', isError: true });
	assert.equal(retried.isError, false);
	assert.doesNotMatch(retried.message, /invented failure/);
});

test('keeps an author typed while the default is being read', needsChrome, async (t) => {
	const evaluate = await openWechatDialog(t);
	const authors = await evaluate(async () => {
		const typed = [];
		for (const [status, body] of [[500, { error: 'invented failure' }], [200, { author: 'alice' }]]) {
			let answer;
			answers.author = () => new Promise((resolve) => { answer = () => resolve(Response.json(body, { status })); });
			find('draft-open').click();
			find('author').value = 'bob';
			answer();
			await until(() => (status === 200 ? find('author').placeholder === 'alice' : result() === 'invented failure'));
			await new Promise((resolve) => { setTimeout(resolve, 20); });
			typed.push(find('author').value);
			await close();
		}
		return typed;
	});
	assert.deepEqual(authors, ['bob', 'bob']);
});

test('keeps the progress and the result of an upload when the dialog is closed', needsChrome, async (t) => {
	const evaluate = await openWechatDialog(t);
	const { uploading, reopened, finished, next } = await evaluate(async () => {
		let finish;
		answers.author = async () => Response.json({ author: 'alice' });
		answers['draft/check'] = async () => Response.json({ lang: 'zh', title: 'Example', digest: '', imageCount: 0, html: '' });
		answers['draft/save'] = () => new Promise((resolve) => { finish = () => resolve(Response.json({ title: 'Example', mediaId: 'invented-id' })); });
		find('draft-open').click();
		await until(() => find('author').value === 'alice');
		document.querySelector('input[name="wechat-language"][value="zh"]').click();
		find('draft-check').click();
		await until(() => !find('draft-save').disabled);
		find('draft-save').click();
		await until(() => finish);
		const seen = { uploading: result() };
		await close();
		find('draft-open').click();
		seen.reopened = result();
		await close();
		finish();
		await until(() => !find('draft-check').disabled);
		find('draft-open').click();
		seen.finished = result();
		await close();
		find('draft-open').click();
		seen.next = result();
		return seen;
	});
	assert.equal(reopened, uploading);
	assert.match(finished, /invented-id/);
	assert.doesNotMatch(next, /invented-id/);
});

test('names the configuration files that are not valid JSON until they are repaired', needsChrome, async (t) => {
	const editor = await startEditor(t);
	const file = 'content/site.config.jsonc';
	const valid = await editor.read(file);
	assert.deepEqual((await editor.get('/api/configs/broken')).body, []);
	await editor.write(file, valid.replace(/\}\s*$/, ''));
	assert.deepEqual((await editor.get('/api/configs/broken')).body, [file]);
	const evaluate = await openPage(t, `${editor.origin}/config`);
	const { shown, scrolls, hidden } = await evaluate(async (source) => {
		const notice = document.querySelector('#broken-configs');
		const until = async (check) => {
			for (let attempt = 0; attempt < 500 && !check(); attempt += 1) await new Promise((resolve) => { setTimeout(resolve, 10); });
		};
		const input = document.querySelector('#config-editor');
		await until(() => !notice.hidden && input.value);
		const before = { shown: notice.textContent, scrolls: document.documentElement.scrollHeight > window.innerHeight };
		input.value = source;
		document.querySelector('#save-config').click();
		await until(() => notice.hidden);
		return { ...before, hidden: notice.hidden };
	}, valid);
	assert.match(shown, /content\/site\.config\.jsonc/);
	assert.equal(scrolls, false);
	assert.equal(hidden, true);
	assert.equal(await editor.read(file), valid);
});
