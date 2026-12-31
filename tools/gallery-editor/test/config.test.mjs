import assert from 'node:assert/strict';
import test from 'node:test';
import { needsChrome, openPage } from '../../../scripts/test-chrome.mjs';
import { readSource } from '../../../scripts/source-rules.mjs';
import { siteConfig, siteConfigText } from '../../../scripts/test-site.mjs';
import { resolveNavigation } from '../../../src/lib/navigation.mjs';
import { startEditor } from './harness.mjs';
import { allowHolding } from './hold.mjs';

const messages = JSON.parse(readSource('tools/gallery-editor/locales/zh.json'));
const message = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), typeof messages[key] === 'string' ? messages[key] : messages[key].other);
const file = 'content/site.config.jsonc';
const source = `{
  // Kept.
  "site": { "name": "Example", "timezone": "Asia/Tokyo" },
  "contact": {
    "contacts": [
      { "label": "One", "hidden": false },
      { "label": "Two", "hidden": true }
    ]
  },
  "journal": { "recentEntries": 3 },
  "empty": {},
  "note": null
}
`;
const extra = {
	[file]: source,
	'content/projects/road/project.jsonc': '{ "title": "Road", "volumes": [{ "slug": "i", "label": "I" }] }\n',
	'content/projects/road/volumes/i/book.zh.json': '[1, 2]\n',
};

/** The configuration workspace. `field(path)` finds a setting by the names of its groups. */
const openConfig = async (t, { navigation, source: text = source } = {}) => {
	const editor = await startEditor(t, { extra: { ...extra, [file]: text }, navigation });
	const evaluate = await openPage(t, `${editor.origin}/config`);
	await evaluate(async () => {
		window.find = (name) => document.querySelector(`#config-${name}`);
		window.until = async (check) => {
			for (let attempt = 0; attempt < 500; attempt += 1) {
				if (check()) return;
				await new Promise((resolve) => { setTimeout(resolve, 10); });
			}
			throw new Error(`Timed out: ${check}`);
		};
		const rawName = (node) => node.querySelector(':scope > .config-field-head code, :scope > summary code')?.textContent ?? node.querySelector(':scope > .config-field-head span, :scope > summary .config-group-title span').textContent;
		window.nodeAt = (...names) => names.reduce((parent, name) => [...parent.children].flatMap((child) => (child.matches('.config-field, .config-group') ? [child] : []))
			.find((child) => rawName(child) === name)?.querySelector(':scope > .config-group-body') ?? [...parent.children].find((child) => child.matches('.config-field, .config-group') && rawName(child) === name), document.querySelector('.config-root'));
		window.groupAt = (...names) => { const node = nodeAt(...names); return node.matches('.config-group-body') ? node.parentElement : node; };
		window.change = (input, value) => { if (typeof value === 'boolean') input.checked = value; else input.value = value; input.dispatchEvent(new Event('change')); };
		window.edited = async (act) => { const before = find('editor').value; act(); await until(() => find('editor').value !== before); return find('editor').value; };
		window.names = (selector = '.config-group, .config-field') => [...document.querySelectorAll(`#config-fields :is(${selector})`)].map(rawName);
		window.entries = () => [...find('list').querySelectorAll('[role="option"]')];
		window.leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
		window.asked = [];
		window.answers = [];
		window.confirm = (question) => { asked.push(question); return answers.shift(); };
		window.prompt = () => answers.shift();
		await until(() => find('editor').value && document.querySelector('.config-root'));
	});
	return { editor, evaluate };
};

test('lists the files by what they are, and filters them', needsChrome, async (t) => {
	const { evaluate } = await openConfig(t);
	const page = await evaluate(() => {
		const list = () => [...find('list').querySelectorAll('.file-group')].map((group) => [group.getAttribute('aria-label'), ...[...group.querySelectorAll('.file-entry-title')].map((title, index) => `${title.textContent} | ${group.querySelectorAll('.file-entry-detail')[index].textContent}`)]);
		const result = { all: list(), count: find('list-count').textContent, options: [...find('entry').options].map((option) => option.textContent), title: find('form-title').textContent, path: find('path').textContent, address: location.pathname, visible: ['workspace', 'actions', 'status'].map((name) => !find(name).hidden) };
		find('file-filter').value = 'BOOK.zh';
		find('file-filter').dispatchEvent(new Event('input'));
		return { ...result, filtered: list(), filteredCount: find('list-count').textContent };
	});
	const [zh, en] = [messages['language.zh'], messages['language.en']];
	const volume = message('config.volume', { name: 'I' });
	assert.deepEqual(page, {
		all: [
			[messages['config.site'], `${messages['content.sharedSettings']} | site.config.jsonc`],
			['About', `${zh} | about.zh.json`, `${en} | about.en.json`],
			[messages['config.projects'], `Road | ${messages['config.projectDetail']}`, `${volume} | ${zh} · book.zh.json`, `${volume} | ${en} · book.en.json`],
			['Gallery', `Example | ${messages['config.galleryDetail']}`, `Road / Gallery | ${messages['config.galleryDetail']}`],
		],
		count: message('config.fileCount', { count: 8 }),
		options: [messages['config.siteLabel'], `About · ${zh}`, `About · ${en}`, message('config.projectLabel', { name: 'Road' }), `${volume} · ${zh}`, `${volume} · ${en}`, 'Gallery · Example', 'Gallery · Road / Gallery'],
		title: messages['config.siteLabel'], path: file, address: '/config', visible: [true, true, true],
		filtered: [[messages['config.projects'], `${volume} | ${zh} · book.zh.json`]], filteredCount: '1 / 8',
	});
});

test('builds the form from the value, opens the first section and searches it', needsChrome, async (t) => {
	const { evaluate } = await openConfig(t);
	const page = await evaluate(async () => {
		const search = (value) => { find('search').value = value; find('search').dispatchEvent(new Event('input')); return { names: names(), status: find('search-status').textContent, clear: !find('search-clear').hidden, adds: document.querySelectorAll('.config-add').length }; };
		const open = () => [...document.querySelectorAll('.config-root > .config-group')].map((group) => group.open);
		const result = { names: names(), open: open(), state: groupAt('contact', 'contacts', 'Two').querySelector('.config-toggle-state').textContent, empty: groupAt('empty').querySelector('.config-empty').textContent, nothing: groupAt('note').querySelector('input').placeholder, kinds: groupAt('contact', 'contacts').querySelector('.config-kind').textContent };
		groupAt('journal').open = true;
		await until(() => groupAt('journal').open);
		await new Promise((resolve) => { setTimeout(resolve, 50); });
		result.match = search('  TWO ');
		result.section = search('timezone');
		result.none = { ...search('nowhere'), text: document.querySelector('.config-no-results strong').textContent };
		find('search-clear').click();
		result.after = { value: find('search').value, open: open(), focus: document.activeElement.id };
		find('expand-all').click();
		result.expanded = open();
		find('collapse-all').click();
		result.collapsed = open();
		return result;
	});
	assert.deepEqual(page, {
		names: ['navigation', 'projects', 'collection', 'writing', 'journal', 'about', 'site', 'name', 'timezone', 'contact', 'contacts', 'One', 'label', 'hidden', 'Two', 'label', 'hidden', 'journal', 'recentEntries', 'empty', 'note'],
		open: [true, true, false, false, false], state: messages['state.hidden'], empty: messages['config.emptyValue'], nothing: 'null', kinds: message('config.items', { count: 2 }),
		match: { names: ['contact', 'contacts', 'Two', 'label', 'hidden'], status: message('config.found', { count: 2 }), clear: true, adds: 0 },
		section: { names: ['site', 'timezone'], status: message('config.found', { count: 1 }), clear: true, adds: 0 },
		none: { names: [], status: message('config.found', { count: 0 }), clear: true, adds: 0, text: messages['config.noResults'] },
		after: { value: '', open: [true, true, false, true, false], focus: 'config-search' }, expanded: [true, true, true, true, true], collapsed: [false, false, false, false, false],
	});
});

test('writes a changed setting into the text and leaves the rest of it alone', needsChrome, async (t) => {
	const { editor, evaluate } = await openConfig(t);
	const page = await evaluate(async () => {
		const input = (...path) => groupAt(...path).querySelector('input, textarea');
		const result = { before: leaving() };
		result.text = await edited(() => change(input('site', 'name'), 'Changed'));
		result.message = find('message').textContent;
		result.note = find('source-note').textContent;
		result.dirty = leaving();
		result.toggle = await edited(() => change(input('contact', 'contacts', 'One', 'hidden'), true));
		result.state = groupAt('contact', 'contacts', 'One', 'hidden').querySelector('.config-toggle-state').textContent;
		result.number = await edited(() => change(input('journal', 'recentEntries'), '12'));
		change(input('journal', 'recentEntries'), '');
		result.refusedNumber = input('journal', 'recentEntries').value;
		return result;
	});
	const first = source.replace('Example', 'Changed');
	const second = first.replace('false', 'true');
	assert.deepEqual(page, {
		before: false, text: first, message: messages.unsaved, note: messages.unsaved, dirty: true, toggle: second, state: messages['state.hidden'],
		number: second.replace('3', '12'), refusedNumber: '3',
	});
	assert.equal(await editor.read(file), source);
});

test('adds, moves and removes items and settings', needsChrome, async (t) => {
	const { evaluate } = await openConfig(t);
	const page = await evaluate(async () => {
		const value = async (act) => JSON.parse((await edited(act)).replace('// Kept.', ''));
		const button = (label, ...path) => [...groupAt(...path).querySelector(':scope > .config-field-head, :scope > summary').querySelectorAll('.config-row-actions button')].find(({ textContent }) => textContent === label);
		const add = (...path) => [...groupAt(...path).querySelector('.config-group-body').children].findLast((child) => child.matches('.config-add'));
		const contacts = ({ contact }) => contact.contacts;
		const result = {};
		result.moved = contacts(await value(() => button('↓', 'contact', 'contacts', 'One').click()));
		await until(() => names('.config-group')[4] === 'Two');
		result.added = contacts(await value(() => add('contact', 'contacts').click()));
		await until(() => names('.config-group').length === 9);
		answers.push(false, true);
		const remove = document.querySelectorAll('.config-remove');
		button(remove[0].textContent, 'contact', 'contacts', 'Two').click();
		result.removed = contacts(await value(() => button(remove[0].textContent, 'contact', 'contacts', 'Two').click()));
		answers.push('', 'name', ' extra ');
		add('site').click();
		add('site').click();
		result.exists = find('message').textContent;
		result.site = (await value(() => add('site').click())).site;
		result.asked = asked;
		return result;
	});
	const [one, two] = [{ label: 'One', hidden: false }, { label: 'Two', hidden: true }];
	const question = `${message('config.deleteItem', { number: 1 })}？`;
	assert.deepEqual(page, {
		moved: [two, one], added: [two, one, { label: '', hidden: false }], removed: [one, { label: '', hidden: false }],
		exists: message('config.fieldExists', { name: 'name' }), site: { name: 'Example', timezone: 'Asia/Tokyo', extra: '' }, asked: [question, question],
	});
});

test('reads the text again after it was edited by hand, and says when it is broken', needsChrome, async (t) => {
	const { evaluate } = await openConfig(t);
	const page = await evaluate(async () => {
		const type = (value) => { find('editor').value = value; find('editor').dispatchEvent(new Event('input')); const seen = [find('message').textContent, find('source-note').textContent]; find('editor').dispatchEvent(new Event('change')); return seen; };
		const result = { typed: type('{ "alone": 1 }\n') };
		await until(() => names().at(-1) === 'alone');
		type('{ "alone": ');
		await until(() => find('message').style.color);
		result.broken = find('message').textContent;
		result.kept = names();
		type('[1]\n');
		await until(() => !document.querySelector('.config-root'));
		result.list = document.querySelector('#config-fields > .config-group .config-kind').textContent;
		type('5\n');
		await until(() => !document.querySelector('.config-group'));
		result.scalar = find('fields').textContent;
		return result;
	});
	assert.deepEqual(page, { typed: [messages.unsaved, messages.unsaved], broken: messages['config-not-json'], kept: ['navigation', 'projects', 'collection', 'writing', 'journal', 'about', 'alone'], list: message('config.items', { count: 1 }), scalar: messages['config.notObject'] });
});

test('saves with the button and the keyboard, and refuses what is broken or changed elsewhere', needsChrome, async (t) => {
	const { editor, evaluate } = await openConfig(t);
	const save = (value, button) => evaluate(async (text, pressed) => {
		find('editor').value = text;
		find('editor').dispatchEvent(new Event('input'));
		if (pressed) document.querySelector('#save-config').click();
		else window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true }));
		const waiting = find('message').textContent;
		await until(() => find('message').textContent !== waiting);
		return [find('message').textContent, find('source-note').textContent, leaving()];
	}, value, button);
	const saved = [message('saved', { path: file }), '', false];
	const [first, second] = [['about'], ['writing']].map((navigation) => siteConfigText({ navigation }));
	assert.deepEqual(await save(first, true), saved);
	assert.deepEqual(await save(second, false), saved);
	assert.equal(await editor.read(file), second);
	assert.deepEqual(await save(siteConfigText({ hompage: {} }), true), [message('setting-unknown', { path: 'hompage' }), messages.unsaved, true]);
	assert.equal(await editor.read(file), second);
	assert.deepEqual(await save('{\n"a": \n', true), [message('config-error-line', { line: 3 }), messages.unsaved, true]);
	await editor.write(file, '{}\n');
	assert.deepEqual(await save(first, true), [messages['stale-version'], messages.unsaved, true]);
	assert.equal(await editor.read(file), '{}\n');
});

test('asks before unsaved text is given up', needsChrome, async (t) => {
	const { evaluate } = await openConfig(t);
	const page = await evaluate(async () => {
		find('editor').value = '{}\n';
		find('editor').dispatchEvent(new Event('input'));
		answers.push(false, false, false, true);
		entries()[1].click();
		find('entry').value = 'about-en';
		find('entry').dispatchEvent(new Event('change'));
		document.querySelector('[data-workspace="template"]').click();
		const kept = [find('entry').value, find('editor').value, find('path').textContent];
		find('search').value = 'x';
		entries()[1].click();
		await until(() => find('path').textContent.includes('about.zh'));
		return { kept, asked, opened: [find('entry').value, find('search').value, find('message').textContent, leaving()], selected: entries().findIndex((entry) => entry.getAttribute('aria-selected') === 'true') };
	});
	const question = messages['config.confirmSwitch'];
	assert.deepEqual(page, { kept: ['site', '{}\n', file], asked: [question, question, messages.confirmLeave, question], opened: ['about-zh', '', '', false], selected: 1 });
});

test('hides, shows and resizes the text beside the form, and remembers the width', needsChrome, async (t) => {
	const { evaluate } = await openConfig(t);
	const page = await evaluate(() => {
		const width = () => document.querySelector('.config-layout').style.getPropertyValue('--config-source-width');
		const state = () => [find('workspace').classList.contains('is-source-hidden'), find('source-toggle').getAttribute('aria-expanded'), find('source-toggle').textContent];
		const drag = (type, clientX) => find('resizer').dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX, bubbles: true, cancelable: true }));
		const captured = new Set();
		Object.assign(find('resizer'), { setPointerCapture: (id) => captured.add(id), hasPointerCapture: (id) => captured.has(id), releasePointerCapture: (id) => captured.delete(id) });
		const result = { initial: width() };
		if (!state()[0]) find('source-toggle').click();
		result.hidden = state();
		find('source-toggle').click();
		result.shown = state();
		drag('pointermove', 800);
		result.untouched = width();
		drag('pointerdown', 700);
		const dragging = find('resizer').classList.contains('is-dragging');
		drag('pointermove', document.querySelector('.config-layout').getBoundingClientRect().right - 300);
		result.dragged = [dragging, width()];
		drag('pointermove', 5000);
		result.narrowest = width();
		drag('pointerup', 5000);
		result.stored = [find('resizer').classList.contains('is-dragging'), localStorage.getItem('editor-config-source-width')];
		find('resizer').dispatchEvent(new MouseEvent('dblclick'));
		result.reset = [width(), localStorage.getItem('editor-config-source-width')];
		return result;
	});
	assert.deepEqual(page, {
		initial: '416px', hidden: [true, 'false', messages['config.showSource']], shown: [false, 'true', messages['config.hideSource']], untouched: '416px',
		dragged: [true, '300px'], narrowest: '240px', stored: [false, '240'], reset: ['416px', '416'],
	});
});

test('keeps to the file that was asked for last, and answers belong to the file they were asked for', needsChrome, async (t) => {
	const { editor, evaluate } = await openConfig(t);
	await evaluate(allowHolding);
	const typed = siteConfigText({ navigation: ['about'] });
	const about = await editor.read('content/about/about.zh.json');
	const page = await evaluate(async (typedSite) => {
		const result = {};
		const openAbout = async () => { answers.push(true); entries()[1].click(); await until(() => find('path').textContent.includes('about.zh')); };
		let release = hold('id=about-zh');
		entries()[1].click();
		entries()[0].click();
		await release();
		result.back = [find('path').textContent, find('entry').value];
		release = hold('/api/config/edit');
		change(groupAt('site', 'name').querySelector('input'), 'Late');
		change(groupAt('site', 'name').querySelector('input'), 'Later');
		await openAbout();
		await release();
		result.edited = [find('editor').value, find('message').textContent, leaving()];
		entries()[0].click();
		await until(() => find('path').textContent.includes('site.config'));
		find('editor').value = typedSite;
		find('editor').dispatchEvent(new Event('input'));
		release = hold('/api/config');
		document.querySelector('#save-config').click();
		await openAbout();
		find('editor').value = '{ "b": 2 }\n';
		find('editor').dispatchEvent(new Event('input'));
		await release();
		result.during = [find('message').textContent, leaving()];
		document.querySelector('#save-config').click();
		await until(() => find('message').textContent !== result.during[0]);
		result.saved = find('message').textContent;
		return result;
	}, typed);
	assert.deepEqual(page, {
		back: [file, 'site'], edited: [about, '', false], during: [messages.unsaved, true],
		saved: message('saved', { path: 'content/about/about.zh.json' }),
	});
	assert.deepEqual([await editor.read(file), await editor.read('content/about/about.zh.json')], [typed, '{ "b": 2 }\n']);
});

test('the site form orders sections, closes all and restores one without changing content', needsChrome, async (t) => {
	const { editor, evaluate } = await openConfig(t, { source: siteConfigText().replace('{\n', '{\n  // Kept.\n') });
	const result = await evaluate(async () => {
		const panel = () => document.querySelector('.config-navigation');
		const boxes = () => [...panel().querySelectorAll('input')];
		const on = () => boxes().filter((box) => box.checked).map((box) => box.value);
		const changeSection = async (name) => {
			const input = boxes().find((box) => box.value === name);
			await edited(() => input.click());
			await until(() => !input.isConnected);
		};
		const initial = on();
		await changeSection('collection');
		const move = panel().querySelector('input[value="writing"]').closest('.config-field').querySelector('.config-row-actions button');
		await edited(() => move.click());
		await until(() => !move.isConnected);
		const moved = on();
		for (const name of moved) await changeSection(name);
		const empty = on();
		await changeSection('writing');
		document.querySelector('#save-config').click();
		await until(() => find('message').textContent.includes('site.config.jsonc'));
		return { initial, moved, empty, restored: on(), rows: boxes().length };
	});
	assert.deepEqual(result, {
		initial: ['projects', 'collection', 'writing', 'journal', 'about'],
		moved: ['writing', 'projects', 'journal', 'about'], empty: [], restored: ['writing'], rows: 5,
	});
	const saved = await editor.read(file);
	assert.ok(saved.includes('// Kept.'));
	assert.deepEqual(JSON.parse(saved.replace('// Kept.', '')).navigation, ['writing']);
});

test('an open tab sees the restarted server and the intersection of saved and live routes', needsChrome, async (t) => {
	const { editor, evaluate } = await openConfig(t, { navigation: resolveNavigation({ navigation: ['writing'] }) });
	const file = (await editor.get('/api/config?id=site')).body;
	const saved = await editor.post('/api/config', { ...file, source: siteConfigText({ navigation: ['journal'] }) });
	assert.equal(saved.status, 200);
	assert.equal(saved.body.restart, true);
	const state = () => evaluate(async () => {
		const { request } = await import(new URL('page/server.js', document.baseURI).href);
		return request('/api/sections');
	});
	assert.deepEqual(await state(), { visible: [], pending: ['journal'], restart: true });
	await editor.restart(resolveNavigation({ navigation: ['journal'] }));
	assert.deepEqual(await state(), { visible: ['journal'], pending: [], restart: false });
});

test('an answer from the form cannot replace newer source or undo a save', needsChrome, async (t) => {
	const { editor, evaluate } = await openConfig(t);
	await evaluate(allowHolding);
	const expected = siteConfigText({ navigation: ['about'], site: { ...siteConfig().site, description: 'My draft' } });
	const typed = await evaluate(async (draft) => {
		const release = hold('/api/config/edit');
		const check = document.querySelector('.config-navigation input[value="writing"]');
		check.click();
		await until(() => check.closest('.config-navigation').hasAttribute('aria-busy'));
		const source = find('editor');
		source.value = draft;
		source.dispatchEvent(new Event('input'));
		source.dispatchEvent(new Event('change'));
		document.querySelector('#save-config').click();
		await release();
		await until(() => find('message').textContent.includes('site.config.jsonc'));
		return [source.value, leaving(), [...document.querySelectorAll('.config-navigation input:checked')].map((box) => box.value)];
	}, expected);
	assert.deepEqual(typed, [expected, false, ['about']]);
	assert.equal(await editor.read(file), expected);
});

test('a late reading of the source cannot restore old array positions', needsChrome, async (t) => {
	const { evaluate } = await openConfig(t);
	await evaluate(allowHolding);
	const result = await evaluate(async () => {
		const input = find('editor');
		const type = (name) => {
			input.value = JSON.stringify({ navigation: [name] });
			input.dispatchEvent(new Event('input'));
			input.dispatchEvent(new Event('change'));
		};
		const original = window.fetch;
		const release = hold('/api/config/edit');
		type('about');
		window.fetch = original;
		type('journal');
		const active = () => document.querySelector('.config-navigation input:checked')?.value;
		await until(() => active() === 'journal');
		await release();
		return active();
	});
	assert.equal(result, 'journal');
});
