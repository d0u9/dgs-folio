import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { needsChrome, openPage } from '../../../scripts/test-chrome.mjs';
import { readSource } from '../../../scripts/source-rules.mjs';
import { startEditor } from './harness.mjs';

const messages = JSON.parse(readSource('tools/gallery-editor/locales/zh.json'));
const message = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), messages[key]);
const bundle = 'content/writing/260101-first';
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** The publishing workspace of a repository with an empty remote. */
const openPublish = async (t, prepare = async () => {}) => {
	const editor = await startEditor(t);
	await editor.write('.git/info/exclude', 'node_modules\ntools\n');
	for (const [key, value] of [['user.name', 'alice'], ['user.email', 'alice@example.com'], ['commit.gpgsign', 'false']]) editor.git('config', key, value);
	editor.addRemote();
	await prepare(editor);
	const evaluate = await openPage(t, `${editor.origin}/publish`);
	await evaluate(async () => {
		window.find = (name) => document.querySelector(`#${name}`);
		window.until = async (check) => {
			for (let attempt = 0; attempt < 500; attempt += 1) {
				if (check()) return;
				await new Promise((resolve) => { setTimeout(resolve, 10); });
			}
			throw new Error(`Timed out: ${check}`);
		};
		window.said = () => find('publish-message').textContent;
		window.press = async (name, last) => { const before = said(); find(name).click(); await until(() => said() !== before && !last?.includes(said())); return said(); };
		window.asked = [];
		window.answers = [];
		window.confirm = (question) => { asked.push(question); return answers.shift(); };
		window.remote = () => ({ summary: find('publish-branch-summary').textContent, push: [find('push-release').title, find('push-release').disabled], update: find('update-branch').disabled });
		await until(() => find('git-branch').textContent);
		await new Promise((resolve) => { setTimeout(resolve, 20); });
	});
	return { editor, evaluate };
};
const commitFile = async (editor, file, source) => { await editor.write(file, source); editor.git('add', '--', file); editor.git('commit', '--quiet', '-m', `Change ${path.basename(file)}`); };

test('shows the branch, its history and what it has to push', needsChrome, async (t) => {
	const { evaluate } = await openPublish(t);
	const page = await evaluate(() => ({ branch: find('git-branch').textContent, current: find('current-git-branch').textContent, sync: find('git-sync').textContent, commitSync: find('commit-sync').textContent, commits: [...document.querySelectorAll('.commit-row strong')].map((row) => row.textContent.replace(/^\w+/, 'hash')), said: said(), empty: [find('staged-list').textContent, find('change-list').textContent], commit: find('create-commit').disabled, remote: remote(), address: location.pathname }));
	assert.deepEqual(page, {
		branch: `⑂ main · ${messages['git.noUpstream']}`, current: 'main', sync: '↓ 0  ↑ 0', commitSync: messages['git.noUpstream'], commits: ['hash · Start'], said: messages['git.clean'],
		empty: [messages['git.nothingStaged'], messages['git.nothingChanged']], commit: true, address: '/publish',
		remote: { summary: message('push.willCreate', { destination: 'origin/main' }), push: [message('push.createTitle', { destination: 'origin/main' }), false], update: false },
	});
});

test('offers neither button without a branch', needsChrome, async (t) => {
	const { evaluate } = await openPublish(t, async ({ git }) => { git('switch', '--quiet', '--detach'); });
	assert.deepEqual(await evaluate(() => remote()), { summary: messages['no-branch'], push: [messages['no-branch'], true], update: true });
});

test('commits what is staged, after asking', needsChrome, async (t) => {
	const { editor, evaluate } = await openPublish(t, async ({ write, git }) => {
		await write(`${bundle}/en.md`, 'Changed\n');
		git('add', `${bundle}/en.md`);
		await write('notes.txt', 'New\n');
	});
	const page = await evaluate(async () => {
		document.querySelector('.publish-compose').open = true;
		const result = { said: said(), noMessage: await press('create-commit'), focus: document.activeElement.id };
		find('commit-message').value = '  Change it ';
		answers.push(false, true);
		find('create-commit').click();
		result.refused = said();
		result.creating = find('create-commit').click() ?? said();
		await until(() => said() !== result.creating);
		return { ...result, done: said(), asked, box: find('commit-message').value, disabled: find('create-commit').disabled, counts: [find('staged-count').textContent, find('change-count').textContent] };
	});
	const question = message('commit.confirm', { message: 'Change it', count: 1 });
	assert.deepEqual(page, {
		said: message('git.waiting', { count: 2 }), noMessage: messages['commit.messageNeeded'], focus: 'commit-message', refused: messages['commit.messageNeeded'], creating: messages['commit.creating'],
		done: message('commit.created', { commit: editor.git('log', '-1', '--format=%h %s').trim() }), asked: [question, question], box: '', disabled: true, counts: ['0', '1'],
	});
	assert.equal(editor.git('log', '-1', '--format=%s').trim(), 'Change it');
});

test('says why a commit failed and can be tried again', needsChrome, async (t) => {
	const { editor, evaluate } = await openPublish(t, async ({ root, write, git }) => {
		git('config', 'core.hooksPath', path.join(root, '.git/hooks'));
		await writeFile(path.join(root, '.git/hooks/pre-commit'), '#!/bin/sh\necho hook refused >&2\nexit 1\n', { mode: 0o755 });
		await write(`${bundle}/en.md`, 'Changed\n');
		git('add', `${bundle}/en.md`);
	});
	const [said, disabled] = await evaluate(async () => {
		find('commit-message').value = 'Try';
		answers.push(true);
		find('create-commit').click();
		await until(() => find('publish-message').style.color && !find('create-commit').disabled);
		return [find('publish-message').textContent, find('create-commit').disabled];
	});
	assert.match(said, /hook refused/);
	assert.equal(disabled, false);
	assert.equal(editor.git('log', '-1', '--format=%s').trim(), 'Start');
});

test('updates from the remote, but not while something is unsaved', needsChrome, async (t) => {
	const { evaluate } = await openPublish(t, async (repository) => {
		repository.git('push', '--quiet', '-u', 'origin', 'main');
		await repository.pushElsewhere('package.json', '{}\n');
		await commitFile(repository, `${bundle}/en.md`, 'Local\n');
	});
	const page = await evaluate(async (clean) => {
		document.querySelector('#template-editor').dispatchEvent(new Event('input'));
		const result = { unsaved: await press('update-branch') };
		const saved = document.querySelector('#template-message');
		answers.push(true);
		document.querySelector('[data-workspace="template"]').click();
		await until(() => document.querySelector('#template-editor').value && !saved.textContent);
		document.querySelector('[data-workspace="publish"]').click();
		// Entering the workspace reads the repository again, which has to be over first.
		await until(() => said() === clean);
		find('update-branch').click();
		result.running = [said(), find('update-branch').disabled, find('push-release').disabled];
		await until(() => said() !== result.running[0] && !find('update-branch').disabled);
		return { ...result, done: said(), sync: find('git-sync').textContent, push: remote().push[1], again: await press('update-branch', [result.running[0]]) };
	}, messages['git.clean']);
	const destination = 'origin/main';
	assert.deepEqual(page, {
		unsaved: messages['update.unsaved'], running: [messages['update.running'], true, true], done: `${message('update.done', { destination, count: 1 })} ${messages['update.dependencies']}`,
		sync: '↓ 0  ↑ 1', push: false, again: message('update.current', { destination }),
	});
});

test('explains an update that is refused and a push that needs one first', needsChrome, async (t) => {
	const { evaluate } = await openPublish(t, async (repository) => {
		repository.git('push', '--quiet', '-u', 'origin', 'main');
		await repository.pushElsewhere(`${bundle}/en.md`, 'Theirs\n');
		await commitFile(repository, `${bundle}/en.md`, 'Ours\n');
	});
	const page = await evaluate(async (running) => {
		answers.push(true);
		const result = { push: await press('push-release', running) };
		await until(() => !find('update-branch').disabled);
		result.summary = remote().summary;
		result.update = await press('update-branch', running);
		await until(() => !find('update-branch').disabled);
		return { ...result, enabled: !remote().push[1] };
	}, [messages['push.running'], messages['update.running']]);
	const values = { branch: 'main', destination: 'origin/main', ahead: 1, behind: 1, count: 1 };
	assert.deepEqual(page, { push: message('diverged', values), summary: message('push.aheadBehind', values), update: message('update-conflict', values), enabled: true });
});

test('pushes a new branch and then its commits, after asking', needsChrome, async (t) => {
	const { editor, evaluate } = await openPublish(t, async ({ write }) => { await write('notes.txt', 'New\n'); });
	const push = () => evaluate(async () => {
		asked.length = 0;
		answers.push(false, true);
		find('push-release').click();
		find('push-release').click();
		const running = [said(), find('push-release').disabled, find('update-branch').disabled];
		await until(() => said() !== running[0]);
		await until(() => !find('update-branch').disabled);
		return { running, done: said(), asked, ...remote() };
	});
	const destination = 'origin/main';
	const question = (action, commits) => message('push.confirm', { action, commits, left: message('push.pending', { branch: 'main', count: 1 }) });
	const first = await push();
	assert.deepEqual(first.running, [messages['push.running'], true, true]);
	assert.deepEqual(first.asked, Array(2).fill(question(message('push.createAction', { destination, branch: 'main' }), messages['push.newBranch'])));
	assert.match(first.done, /main|origin/);
	assert.deepEqual([first.summary, first.push], [message('push.inSync', { destination }), [message('nothing-to-push', { branch: 'main' }), true]]);
	await commitFile(editor, `${bundle}/en.md`, 'Next\n');
	const ready = await evaluate(async () => { await press('refresh-git', [said()]); await until(() => !find('refresh-git').disabled); return { ...remote(), sync: [find('git-sync').textContent, find('commit-sync').textContent, find('git-branch').textContent] }; });
	assert.deepEqual([ready.summary, ready.push, ready.sync], [message('push.ahead', { count: 1, destination }), [message('push.aheadTitle', { count: 1, destination }), false], ['↓ 0  ↑ 1', message('git.ahead', { upstream: destination, count: 1 }), '⑂ main → origin/main']]);
	const second = await push();
	assert.deepEqual(second.asked, Array(2).fill(question(message('push.pushAction', { branch: 'main', destination }), message('push.commits', { count: 1 }))));
	assert.equal(editor.git('--git-dir', path.join(editor.root, '.git/remote.git'), 'rev-parse', 'main'), editor.git('rev-parse', 'main'));
});

test('shows a text by side, whole when asked, and follows a file that is staged', needsChrome, async (t) => {
	const lines = Array.from({ length: 30 }, (_, line) => `${line}\n`).join('');
	const { evaluate } = await openPublish(t, async (repository) => {
		await commitFile(repository, `${bundle}/en.md`, lines);
		await repository.write(`${bundle}/en.md`, lines.replace('20\n', 'twenty\n'));
	});
	const page = await evaluate(async (file) => {
		const view = find('diff-view');
		const row = (list) => document.querySelector(`#${list}-list .source-file[data-file="${file}"]`);
		const cells = (side) => [...view.querySelectorAll(`.diff-${side}`)].map((cell) => ['.diff-number', '.diff-marker', '.diff-code'].map((part) => cell.querySelector(part).textContent).join('|'));
		const columns = () => [...view.querySelectorAll('.diff-columns span')].map((column) => column.textContent);
		row('change').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
		await until(() => view.querySelector('.diff-row'));
		const result = { name: find('diff-filename').textContent, summary: find('diff-summary').textContent, columns: columns(), left: cells('left')[3], right: cells('right')[3], rows: view.querySelectorAll('.diff-row').length, hunk: view.querySelector('.diff-hunk-row span').textContent, active: row('change').classList.contains('is-active') };
		view.querySelector('.diff-hunk-row button').click();
		await until(() => view.querySelectorAll('.diff-row').length > 7);
		result.whole = [view.querySelectorAll('.diff-row').length, view.querySelectorAll('.diff-hunk-row button').length];
		row('change').querySelector('.stage-action:not(.discard-action)').click();
		await until(() => row('staged') && find('diff-summary').textContent !== result.summary && view.querySelectorAll('.diff-row').length === 7);
		result.staged = { summary: find('diff-summary').textContent, columns: columns(), active: row('staged').classList.contains('is-active'), said: said() };
		return result;
	}, `${bundle}/en.md`);
	assert.deepEqual(page, {
		name: `${bundle}/en.md`, summary: messages['diff.changesSummary'], columns: [messages['diff.index'], messages['diff.worktree']], left: '21|−|20', right: '21|+|twenty', rows: 7, hunk: `… ${message('diff.lines', { oldLine: 18, newLine: 18 })} …`, active: true, whole: [30, 0],
		staged: { summary: messages['diff.stagedSummary'], columns: [messages['diff.head'], messages['diff.index']], active: true, said: message('git.staged', { path: `${bundle}/en.md` }) },
	});
});

test('shows both versions of an image, what has no text, and nothing once a file is gone', needsChrome, async (t) => {
	const image = `${bundle}/images/02.png`;
	const { editor, evaluate } = await openPublish(t, async (repository) => {
		await commitFile(repository, image, pixel);
		await repository.write(image, Buffer.concat([pixel, Buffer.alloc(3000)]));
		await repository.write(`${bundle}/images/03.png`, pixel);
		await repository.write('data.bin', 'a\0b');
	});
	const open = (file) => evaluate(async (name) => {
		find('diff-view').replaceChildren();
		document.querySelector(`#change-list .source-file[data-file="${name}"]`).click();
		await until(() => find('diff-view').childElementCount);
		await until(() => [...document.querySelectorAll('.image-diff-pane img')].every((image) => image.complete));
		await new Promise((resolve) => { setTimeout(resolve, 200); });
		return { panes: [...document.querySelectorAll('.image-diff-pane')].map((pane) => [pane.className, pane.textContent, pane.querySelector('img')?.alt ?? '']), text: find('diff-view').textContent };
	}, file);
	const labels = [messages['diff.index'], messages['diff.worktree']];
	assert.deepEqual((await open(image)).panes, [['image-diff-pane image-left', '1 KB · 1×1', `${image} · ${labels[0]}`], ['image-diff-pane image-right', '3 KB · 1×1', `${image} · ${labels[1]}`]]);
	assert.deepEqual((await open(`${bundle}/images/03.png`)).panes.map(([, text]) => text), [messages['diff.noImage'], '1 KB · 1×1']);
	assert.equal((await open('data.bin')).text, messages['untracked-binary']);
	editor.git('clean', '--quiet', '-f', 'data.bin');
	const gone = await evaluate(async () => {
		await press('refresh-git', [document.querySelector('#publish-message').textContent]);
		await until(() => !find('refresh-git').disabled);
		return [find('diff-filename').textContent, find('diff-summary').textContent, find('diff-view').textContent, said()];
	});
	assert.deepEqual(gone, [messages['diff.choose'], '', messages['diff.none'], message('git.refreshed', { count: 2 })]);
});

test('remembers the width of the side column and whether the form is open', needsChrome, async (t) => {
	const { evaluate } = await openPublish(t);
	const page = await evaluate(async () => {
		const resizer = find('publish-resizer');
		const width = () => find('publish-workspace').style.getPropertyValue('--publish-sidebar-width');
		const drag = (type, clientX) => resizer.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX, bubbles: true, cancelable: true }));
		const captured = new Set();
		Object.assign(resizer, { setPointerCapture: (id) => captured.add(id), hasPointerCapture: (id) => captured.has(id), releasePointerCapture: (id) => captured.delete(id) });
		const compose = document.querySelector('.publish-compose');
		const result = { initial: [width(), compose.open] };
		drag('pointerdown', 384);
		drag('pointermove', 300);
		result.dragged = width();
		drag('pointermove', 10);
		drag('pointerup', 10);
		result.stored = [width(), localStorage.getItem('publish-sidebar-width')];
		resizer.dispatchEvent(new MouseEvent('dblclick'));
		result.reset = [width(), localStorage.getItem('publish-sidebar-width')];
		compose.open = true;
		await until(() => localStorage.getItem('publish-compose-open') === 'true');
		return result;
	});
	assert.deepEqual(page, { initial: ['384px', false], dragged: '300px', stored: ['260px', '260'], reset: ['384px', null] });
});
