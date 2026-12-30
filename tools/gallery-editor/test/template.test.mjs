import assert from 'node:assert/strict';
import test from 'node:test';
import { needsChrome, openPage } from '../../../scripts/test-chrome.mjs';
import { readSource } from '../../../scripts/source-rules.mjs';
import { startEditor } from './harness.mjs';
import { allowHolding } from './hold.mjs';

const messages = JSON.parse(readSource('tools/gallery-editor/locales/zh.json'));
const message = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), messages[key]);

/** The template workspace, with what is shown in `seen()` and the questions asked in `asked`. */
const openTemplates = async (t) => {
	const editor = await startEditor(t);
	const evaluate = await openPage(t, `${editor.origin}/template`);
	await evaluate(async () => {
		window.find = (name) => document.querySelector(`#template-${name}`);
		window.until = async (check) => {
			for (let attempt = 0; attempt < 500; attempt += 1) {
				if (check()) return;
				await new Promise((resolve) => { setTimeout(resolve, 10); });
			}
			throw new Error(`Timed out: ${check}`);
		};
		window.entries = () => [...find('list').querySelectorAll('[role="option"]')];
		window.seen = () => ({
			path: find('path').textContent, filename: find('filename').textContent, title: find('title').textContent, message: find('message').textContent,
			selected: entries().findIndex((entry) => entry.getAttribute('aria-selected') === 'true'), option: find('entry').value,
		});
		window.type = (value) => { find('editor').value = value; find('editor').dispatchEvent(new Event('input')); };
		window.press = (key) => !window.dispatchEvent(new KeyboardEvent('keydown', { key, metaKey: true, cancelable: true }));
		window.leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
		window.asked = [];
		window.answers = [];
		window.confirm = (question) => { asked.push(question); return answers.shift(); };
		await until(() => find('editor').value);
	});
	return { editor, evaluate };
};

test('lists the templates in two groups and opens the first', needsChrome, async (t) => {
	const { editor, evaluate } = await openTemplates(t);
	const page = await evaluate(() => ({
		groups: [...find('list').querySelectorAll('.file-group')].map((group) => [group.getAttribute('aria-label'), group.querySelector('.file-group-heading span').textContent]),
		titles: entries().map((entry) => [entry.querySelector('.file-entry-title').textContent, entry.querySelector('.file-entry-detail').textContent]),
		count: find('list-count').textContent, source: find('editor').value, lines: find('editor').parentElement.querySelectorAll('.line-numbers span').length,
		kicker: find('kicker').textContent, description: find('description').textContent, target: find('target').textContent, shown: seen(),
		visible: ['workspace', 'actions', 'status'].map((name) => !find(name).hidden), address: location.pathname, leaving: leaving(),
	}));
	const source = await editor.read('templates/writing/index.md');
	const titles = ['index', 'zh', 'en'].map((language) => [messages[`template.${language}`], messages[`template.${language}Detail`]]);
	assert.deepEqual(page, {
		groups: [['Writing', '3'], ['Journal', '3']], titles: [...titles, ...titles], count: message('template.count', { count: 6 }),
		source, lines: source.split('\n').length,
		kicker: message('template.kind', { group: 'Writing' }), description: messages['template.writing-index'], target: message('template.target', { group: 'Writing', language: 'index' }),
		shown: { path: 'templates/writing/index.md', filename: 'index.md', title: messages['template.index'], message: '', selected: 0, option: 'writing-index' },
		visible: [true, true, true], address: '/template', leaving: false,
	});
});

test('asks before unsaved text is given up, and keeps it when the answer is no', needsChrome, async (t) => {
	const { editor, evaluate } = await openTemplates(t);
	const page = await evaluate(async () => {
		type('One\nTwo\n');
		const result = { typed: seen(), leaving: leaving(), undoIsLeftToTheBrowser: !press('z') };
		answers.push(false, false, false);
		entries()[4].click();
		find('entry').value = 'journal-zh';
		find('entry').dispatchEvent(new Event('change'));
		document.querySelector('[data-workspace="config"]').click();
		result.kept = { ...seen(), text: find('editor').value };
		answers.push(true);
		entries()[4].click();
		await until(() => find('path').textContent.includes('journal'));
		result.opened = seen();
		result.leavingAfter = leaving();
		result.asked = asked;
		entries()[4].click();
		return result;
	});
	const first = { path: 'templates/writing/index.md', filename: 'index.md', title: messages['template.index'], message: messages.unsaved, selected: 0, option: 'writing-index' };
	assert.deepEqual(page, {
		typed: first, leaving: true, undoIsLeftToTheBrowser: true, kept: { ...first, text: 'One\nTwo\n' },
		opened: { path: 'templates/journal/zh.md', filename: 'zh.md', title: messages['template.zh'], message: '', selected: 4, option: 'journal-zh' }, leavingAfter: false,
		asked: [messages['template.confirmSwitch'], messages['template.confirmSwitch'], messages.confirmLeave, messages['template.confirmSwitch']],
	});
	assert.doesNotMatch(await editor.read('templates/writing/index.md'), /One/);
});

test('saves with the button and the keyboard, and says when the file changed elsewhere', needsChrome, async (t) => {
	const { editor, evaluate } = await openTemplates(t);
	const file = 'templates/writing/index.md';
	const save = (source, how) => evaluate(async (value, button) => {
		type(value);
		const before = find('message').textContent;
		if (button) document.querySelector('#save-template').click(); else press('s');
		await until(() => find('message').textContent !== before);
		return [find('message').textContent, leaving()];
	}, source, how);
	assert.deepEqual(await save('First\n', true), [message('saved', { path: file }), false]);
	assert.equal(await editor.read(file), 'First\n');
	assert.deepEqual(await save('Second\n', false), [message('saved', { path: file }), false]);
	assert.equal(await editor.read(file), 'Second\n');
	await editor.write(file, 'Elsewhere\n');
	assert.deepEqual(await save('Third\n', true), [messages['stale-version'], true]);
	assert.equal(await editor.read(file), 'Elsewhere\n');
});

test('keeps to the file that was asked for last, and saves the one it was asked to', needsChrome, async (t) => {
	const { editor, evaluate } = await openTemplates(t);
	await evaluate(allowHolding);
	const page = await evaluate(async () => {
		const result = {};
		let release = hold('id=journal-zh');
		entries()[4].click();
		entries()[0].click();
		await release();
		result.back = seen();
		type('Changed\n');
		release = hold('/api/template');
		press('s');
		answers.push(true);
		entries()[4].click();
		await until(() => find('path').textContent.includes('journal'));
		type('Other\n');
		await release();
		result.during = [find('message').textContent, leaving()];
		press('s');
		await until(() => find('message').textContent !== result.during[0]);
		result.saved = find('message').textContent;
		return result;
	});
	assert.deepEqual([page.back.path, page.back.option, page.back.selected], ['templates/writing/index.md', 'writing-index', 0]);
	assert.deepEqual([page.during, page.saved], [[messages.unsaved, true], message('saved', { path: 'templates/journal/zh.md' })]);
	assert.deepEqual([await editor.read('templates/writing/index.md'), await editor.read('templates/journal/zh.md')], ['Changed\n', 'Other\n']);
});
