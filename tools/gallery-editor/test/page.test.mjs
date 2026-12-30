import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { needsChrome, openPage } from '../../../scripts/test-chrome.mjs';
import { startEditor } from './harness.mjs';

const bundle = 'content/writing/260101-first';

/** The Git panel of a repository with changes in two directories and an untracked file. */
const openGitPanel = async (t) => {
	const editor = await startEditor(t);
	await editor.write('.git/info/exclude', 'node_modules\ntools\n');
	for (const name of ['en', 'zh']) await editor.write(`${bundle}/${name}.md`, `${await editor.read(`${bundle}/${name}.md`)}Changed\n`);
	await mkdir(path.join(editor.root, 'src/content/a/b/images'), { recursive: true });
	for (const file of ['src/content/a/b/images/10.txt', 'src/content/a/b/images/2.txt', 'new.txt']) await editor.write(file, 'x\n');
	const evaluate = await openPage(t, `${editor.origin}/publish`);
	await evaluate(async () => {
		window.until = async (check) => {
			for (let attempt = 0; attempt < 500; attempt += 1) {
				if (check()) return;
				await new Promise((resolve) => { setTimeout(resolve, 10); });
			}
			throw new Error(`Timed out: ${check}`);
		};
		window.files = (list) => [...document.querySelectorAll(`#${list}-list .source-file`)].map((row) => row.dataset.file);
		window.row = (list, file) => document.querySelector(`#${list}-list .source-file[data-file="${file}"]`);
		window.directory = (list, name) => [...document.querySelectorAll(`#${list}-list header`)].find((header) => header.title === name);
		window.stage = (parent) => parent.querySelector('.stage-action:not(.discard-action)');
		window.discard = (parent) => parent.querySelector('.discard-action');
		window.answers = [];
		window.confirm = () => window.answers.shift();
		await until(() => files('change').length > 0);
	});
	return { editor, evaluate, status: () => editor.git('status', '--porcelain', '-uall').split('\n').filter(Boolean).sort() };
};

test('groups changed files by directory in natural order', needsChrome, async (t) => {
	const { evaluate } = await openGitPanel(t);
	const { groups, counts } = await evaluate(() => ({
		groups: [...document.querySelectorAll('#change-list .source-directory')].map((section) => [section.querySelector('.directory-count').textContent, ...[...section.querySelectorAll('.file-path')].map((name) => name.textContent)]),
		counts: [document.querySelector('#change-count').textContent, document.querySelector('#staged-count').textContent],
	}));
	assert.deepEqual(groups.toSorted((a, b) => a[1].localeCompare(b[1])), [['2', 'en.md', 'zh.md'], ['2', 'images/2.txt', 'images/10.txt'], ['1', 'new.txt']]);
	assert.deepEqual(counts, ['5', '0']);
});

test('stages and unstages a file and a directory', needsChrome, async (t) => {
	const { evaluate, status } = await openGitPanel(t);
	await evaluate(async (file) => { stage(row('change', file)).click(); await until(() => row('staged', file)); }, `${bundle}/en.md`);
	assert.ok(status().includes(`M  ${bundle}/en.md`));
	await evaluate(async (file) => { stage(row('staged', file)).click(); await until(() => !row('staged', file)); }, `${bundle}/en.md`);
	assert.ok(status().includes(` M ${bundle}/en.md`));
	await evaluate(async (name) => { stage(directory('change', name)).click(); await until(() => files('staged').length === 2); }, bundle);
	assert.deepEqual(status().filter((line) => line.startsWith('M ')), [`M  ${bundle}/en.md`, `M  ${bundle}/zh.md`]);
});

test('discards only after the question is answered with yes', needsChrome, async (t) => {
	const { evaluate, status } = await openGitPanel(t);
	const before = status();
	await evaluate((file, name) => { answers.push(false, false); discard(row('change', file)).click(); discard(directory('change', name)).click(); }, 'new.txt', bundle);
	assert.deepEqual(status(), before);
	await evaluate(async (file, name) => {
		answers.push(true, true);
		discard(row('change', file)).click();
		await until(() => !row('change', file));
		discard(directory('change', name)).click();
		await until(() => !directory('change', name));
	}, 'new.txt', bundle);
	assert.deepEqual(status(), ['?? src/content/a/b/images/10.txt', '?? src/content/a/b/images/2.txt']);
});

test('lets every button be pressed again after a refused request', needsChrome, async (t) => {
	const { evaluate } = await openGitPanel(t);
	const disabled = await evaluate(async (file, name) => {
		const original = window.fetch;
		window.fetch = async (url, options) => options?.method === 'POST' ? Response.json({ error: 'refused' }, { status: 500 }) : original(url, options);
		const result = [];
		for (const find of [() => stage(row('change', file)), () => discard(row('change', file)), () => stage(directory('change', name)), () => discard(directory('change', name))]) {
			document.querySelector('#publish-message').textContent = '';
			answers = [true];
			find().click();
			const during = find().disabled;
			await until(() => document.querySelector('#publish-message').textContent === 'refused');
			result.push([during, find().disabled]);
		}
		return result;
	}, `${bundle}/en.md`, bundle);
	assert.deepEqual(disabled, Array(4).fill([true, false]));
});

test('shows a deleted front matter fence, and says so when a diff is too long', needsChrome, async (t) => {
	const { editor, evaluate } = await openGitPanel(t);
	const file = `${bundle}/en.md`;
	const show = () => evaluate(async (name) => {
		document.querySelector('#diff-view').replaceChildren();
		row('change', name).click();
		await until(() => document.querySelector('#diff-view').childElementCount > 0);
		return { deleted: [...document.querySelectorAll('.diff-left.diff-delete .diff-code')].map((cell) => cell.textContent), message: document.querySelector('#diff-view .source-empty')?.textContent };
	}, file);
	await editor.write(file, (await editor.read(file)).replace('---\n', ''));
	assert.deepEqual((await show()).deleted, ['---']);
	await editor.write(file, 'x\n'.repeat(60_000));
	assert.match((await show()).message, /60\d{3}/);
});

test('fits every workspace into the window, with its side columns open and folded', needsChrome, async (t) => {
	const editor = await startEditor(t);
	const evaluate = await openPage(t, `${editor.origin}/collection`);
	const page = await evaluate(async () => {
		const pause = () => new Promise((resolve) => { setTimeout(resolve, 150); });
		const { documentElement: root } = document;
		const tooWide = [];
		await pause();
		for (const name of ['collection', 'project', 'writing', 'journal', 'template', 'config', 'publish']) {
			document.querySelector(`[data-workspace="${name}"]`).click();
			await pause();
			for (const state of ['as it opens', 'other way round']) {
				if (root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight) tooWide.push(`${name} ${state}: ${root.scrollWidth - root.clientWidth}, ${root.scrollHeight - root.clientHeight}`);
				document.querySelectorAll('[data-panel-toggle]').forEach((toggle) => { if (toggle.getClientRects().length) toggle.click(); });
			}
		}
		document.querySelector('[data-workspace="config"]').click();
		await pause();
		const filter = getComputedStyle(document.querySelector('#config-file-filter'));
		return { tooWide, iconIsClear: parseFloat(filter.paddingLeft) > parseFloat(filter.backgroundPositionX) + 13 };
	});
	assert.deepEqual(page, { tooWide: [], iconIsClear: true });
});

test('leaves an unsaved gallery alone when the save and undo keys are pressed while publishing', needsChrome, async (t) => {
	const editor = await startEditor(t);
	const file = 'content/collection/example/gallery.jsonc';
	const before = await editor.read(file);
	const evaluate = await openPage(t, `${editor.origin}/collection`);
	const page = await evaluate(async () => {
		const pause = () => new Promise((resolve) => { setTimeout(resolve, 300); });
		const press = (key) => !document.body.dispatchEvent(new KeyboardEvent('keydown', { key, metaKey: true, bubbles: true, cancelable: true }));
		const names = () => [...document.querySelectorAll('.photo-row')].map((row) => row.dataset.filename);
		await pause();
		await pause();
		window.confirm = () => true;
		document.querySelector('[data-move="1"]').click();
		const moved = names();
		document.querySelector('[data-workspace="publish"]').click();
		await pause();
		const handled = [press('s'), press('z')];
		await pause();
		return { handled, kept: names().join() === moved.join(), unsaved: !window.dispatchEvent(new Event('beforeunload', { cancelable: true })) };
	});
	// The browser's own saving stays off; undoing is left to the box that is typed in.
	assert.deepEqual(page, { handled: [true, false], kept: true, unsaved: true });
	assert.equal(await editor.read(file), before);
});
