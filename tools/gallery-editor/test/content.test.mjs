import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveNavigation } from '../../../src/lib/navigation.mjs';
import { needsChrome } from '../../../scripts/test-chrome.mjs';
import { siteConfigText } from '../../../scripts/test-site.mjs';
import { entry, files, message, messages, openContent, second } from './content-page.mjs';
import { allowHolding } from './hold.mjs';

test('lists Writing by its state, filters it and opens the chosen one', needsChrome, async (t) => {
	const { evaluate } = await openContent(t, '/writing');
	const page = await evaluate(async () => {
		const list = () => entries().map((option) => `${option.textContent}${option.getAttribute('aria-selected') === 'true' ? '*' : ''}`);
		const box = async (status, id) => { find(`[data-status="${status}"]`).click(); await until(() => address().includes(id)); return [list(), address(), said()]; };
		const result = { all: list(), path: find('#content-path').textContent, text: editor.value, address: address(), tabs: [...document.querySelectorAll('[data-language]')].filter(({ hidden }) => !hidden).map(({ textContent }) => textContent), selected: find('[data-language].is-active').dataset.language, visible: ['#content-workspace', '#entry-panel', '#content-actions', '#wechat-draft-open'].map((name) => !find(name).hidden) };
		result.draft = await box('draft', '260101-first');
		result.archived = await box('archived', '260103-old');
		result.published = await box('published', '260102-second');
		result.stored = localStorage.getItem('editor-content-status');
		result.allAgain = await box('all', '260102-second');
		find('#entry-filter').value = 'SEC';
		find('#entry-filter').dispatchEvent(new Event('input'));
		result.filtered = list();
		find('#entry-filter').value = 'nothing';
		find('#entry-filter').dispatchEvent(new Event('input'));
		result.none = find('#entry-list').textContent;
		return result;
	});
	const [draft, archived] = [messages['content.draft'], messages['content.archived']];
	const at = (id) => `/writing/${id}/zh`;
	assert.deepEqual(page, {
		all: [`260103-old${archived}*`, '260102-second', `260101-first${draft}`], path: 'content/writing/260103-old/zh.md', text: files['content/writing/260103-old/zh.md'], address: at('260103-old'),
		tabs: [messages['language.zh'], 'English', messages['content.sharedSettings']], selected: 'zh', visible: [true, true, true, true],
		draft: [['260101-first*'], at('260101-first'), ''], archived: [['260103-old*'], at('260103-old'), ''], published: [['260102-second*'], at('260102-second'), ''], stored: 'published',
		allAgain: [[`260103-old${archived}`, '260102-second*', `260101-first${draft}`], at('260102-second'), ''], filtered: ['260102-second*'], none: messages['content.noFolder'],
	});
});

test('shows the entry that was asked for last, whatever order the answers arrive in', needsChrome, async (t) => {
	const { evaluate } = await openContent(t, '/writing');
	const page = await evaluate(async () => {
		const send = window.fetch;
		// Asks for the first entry, does `act` while the answer is held back, and then lets it arrive.
		const overtake = async (act) => {
			let release;
			const held = new Promise((resolve) => { release = resolve; });
			window.fetch = async (...args) => { const response = await send(...args); if (String(args[0]).includes('260101-first')) await held; return response; };
			entryNamed('first').click();
			await act();
			release();
			await new Promise((resolve) => { setTimeout(resolve, 100); });
			window.fetch = send;
			return [address(), editor.value.match(/title: (.*)/)[1], entries().find((option) => option.getAttribute('aria-selected') === 'true')?.firstChild.textContent];
		};
		const result = {};
		result.back = await overtake(() => entryNamed('old').click());
		result.box = await overtake(() => find('[data-status="archived"]').click());
		find('[data-status="all"]').click();
		result.other = await overtake(async () => { entryNamed('second').click(); await until(() => address().includes('second')); });
		await overtake(async () => { find('[data-workspace="template"]').click(); await until(() => find('#template-editor').value); });
		result.left = address();
		return result;
	});
	const old = ['/writing/260103-old/zh', 'Old in Chinese', '260103-old'];
	assert.deepEqual(page, { back: old, box: old, other: ['/writing/260102-second/zh', 'Second in Chinese', '260102-second'], left: '/template' });
});

test('switches the language of a Writing, and goes back through the views', needsChrome, async (t) => {
	const { evaluate } = await openContent(t, '/writing/260102-second/en');
	const page = await evaluate(async () => {
		const seen = () => [address(), find('#content-path').textContent.split('/').at(-1), editor.spellcheck, find('#index-form').hidden, find('#tag-editor').hidden, find('[data-side="blocks"]').hidden, find('#content-view').getAttribute('href')];
		const result = { en: seen(), note: [find('#content-view').hidden, find('#content-view-note').hidden, find('#content-preview').hidden] };
		type(editor, 'Typed\n');
		tab('zh').click();
		result.zh = seen();
		tab('index').click();
		result.index = seen();
		tab('en').click();
		result.kept = [editor.value, said(), leaving()];
		history.back();
		await until(() => address().endsWith('settings'));
		history.back();
		await until(() => address().endsWith('zh'));
		result.back = [address(), leaving()];
		answers.push(true);
		entryNamed('first').click();
		await until(() => address().includes('first'));
		result.draft = [find('#content-view').hidden, find('#content-view-note').textContent, find('#content-preview').hidden, find('#content-preview').getAttribute('href')];
		return result;
	});
	const at = (view) => `/writing/260102-second/${view}`;
	assert.deepEqual(page, {
		en: [at('en'), 'en.md', true, false, true, false, '/writing/second/'], note: [false, true, true], zh: [at('zh'), 'zh.md', true, false, true, false, '/zh/writing/second/'], index: [at('settings'), 'index.md', false, false, false, true, '/writing/second/'],
		kept: ['Typed\n', messages.unsaved, true], back: [at('zh'), true], draft: [true, messages['content.isDraft'], false, '/zh/writing/preview/first/'],
	});
});

test('edits both languages of a Journal entry side by side', needsChrome, async (t) => {
	const { editor, evaluate } = await openContent(t, '/journal/2026/260102-0304');
	const page = await evaluate(async () => {
		const seen = () => [address(), find('#content-path').textContent, find('#journal-editors').hidden, editor.parentElement.hidden, find('#index-form').hidden];
		const result = { both: seen(), list: entries().map((option) => option.textContent), tabs: [...document.querySelectorAll('[data-language]')].filter(({ hidden }) => !hidden).map(({ textContent }) => textContent), boxes: find('[data-status]').hidden, wechat: find('#wechat-draft-open').hidden };
		type(journal('en'), 'One\nTwo\n');
		type(journal('zh'), 'Eins\n');
		result.lines = journal('en').parentElement.querySelectorAll('.line-numbers span').length;
		tab('index').click();
		result.index = seen();
		result.settings = tab('index').textContent;
		tab('journal').click();
		result.kept = [journal('zh').value, journal('en').value, said()];
		undo();
		result.undone = [journal('zh').value, journal('en').value, said()];
		undo(true);
		find('#save-content').click();
		await until(() => !leaving());
		return { ...result, saved: said() };
	});
	assert.deepEqual(page, {
		both: ['/journal/2026/260102-0304/both', `${entry}/zh.md · en.md`, false, true, true], list: ['2026 / 260102-0304', '2025 / 250601-1200'], tabs: [messages['page.bothBodies'], messages['content.entrySettings']], boxes: true, wechat: true, lines: 3,
		index: ['/journal/2026/260102-0304/settings', `${entry}/index.md`, true, false, false], settings: messages['content.entrySettings'], kept: ['Eins\n', 'One\nTwo\n', messages.unsaved], undone: ['Entry.\n', 'One\nTwo\n', messages.undone], saved: message('saved', { path: entry }),
	});
	assert.deepEqual([await editor.read(`${entry}/zh.md`), await editor.read(`${entry}/en.md`)], ['Eins\n', 'One\nTwo\n']);
});

test('saves with the keyboard, refuses a file changed elsewhere, and asks before text is given up', needsChrome, async (t) => {
	const { editor, evaluate } = await openContent(t, '/writing/260102-second/en');
	const save = (text) => evaluate(async (value) => {
		type(editor, value);
		key('s', { metaKey: true });
		await until(() => said() !== window.unsaved);
		return [said(), leaving()];
	}, text);
	await evaluate((unsaved) => { window.unsaved = unsaved; }, messages.unsaved);
	assert.deepEqual(await save('Saved\n'), [message('saved', { path: second }), false]);
	assert.equal(await editor.read(`${second}/en.md`), 'Saved\n');
	await editor.write(`${second}/zh.md`, 'Elsewhere\n');
	assert.deepEqual(await save('Late\n'), [messages['stale-version'], true]);
	assert.equal(await editor.read(`${second}/en.md`), 'Saved\n');
	const page = await evaluate(async () => {
		answers.push(false, false, false, false, true);
		entryNamed('first').click();
		find('[data-status="draft"]').click();
		change(find('#content-entry'), '260101-first');
		find('[data-workspace="journal"]').click();
		const kept = [address(), find('#content-entry').value, editor.value];
		entryNamed('first').click();
		await until(() => address().includes('first'));
		return { kept, asked, leaving: leaving() };
	});
	const question = messages['content.confirmSwitch'];
	assert.deepEqual(page, { kept: ['/writing/260102-second/en', '260102-second', 'Late\n'], asked: [question, question, question, messages.confirmLeave, question], leaving: false });
});

test('creates, renames and deletes an entry', needsChrome, async (t) => {
	const { editor, evaluate } = await openContent(t, '/writing/260102-second');
	const press = (name, ...replies) => evaluate(async (button, given) => {
		const before = said();
		asked.length = 0;
		answers.push(...given);
		find(`#${button}-content`).click();
		await until(() => said() !== before && !find('#content-path').textContent.includes('undefined') && said());
		await new Promise((resolve) => { setTimeout(resolve, 50); });
		return { said: said(), asked, address: address(), entries: entries().map((option) => option.firstChild.textContent) };
	}, name, replies);
	const renamed = await press('rename', ' 260102-other ');
	assert.deepEqual(renamed, { said: message('renamed-new-address', { id: '260102-other', slug: 'other' }), asked: [[message('content.newName', { hint: messages['content.renameWriting'] }), '260102-second']], address: '/writing/260102-other/zh', entries: ['260103-old', '260102-other', '260101-first'] });
	assert.equal((await press('rename', 'nope')).said, messages['invalid-writing-id']);
	const created = await press('new', 'third');
	const id = created.address.split('/')[2];
	assert.match(id, /^\d{6}-third$/);
	assert.deepEqual([created.said, created.asked], [message('content.created', { id }), [[messages['content.askName'], null]]]);
	const deleted = await press('delete', true);
	assert.deepEqual([deleted.said, deleted.asked, deleted.entries.length], [message('deleted', { name: `content/writing/${id}` }), [message('content.confirmDelete', { label: 'Writing', id, count: 0 })], 3]);
	await assert.rejects(editor.read(`content/writing/${id}/index.md`), { code: 'ENOENT' });
	const refused = await evaluate(() => { const before = address(); asked.length = 0; answers.push(false, '', '', undefined); find('#delete-content').click(); find('#new-content').click(); find('#rename-content').click(); type(editor, 'x'); answers.length = 0; answers.push(false); find('#rename-content').click(); return [before === address(), asked.length, asked.at(-1), leaving()]; });
	assert.deepEqual(refused, [true, 4, messages['content.confirmRename'], true]);
});

test('adds, inserts and deletes the images of an entry', needsChrome, async (t) => {
	const { editor, evaluate } = await openContent(t, '/writing/260102-second/en', { [`${second}/en.md`]: 'AB' });
	const page = await evaluate(async (passing) => {
		const chosen = (...names) => { const data = new DataTransfer(); for (const [name, type] of names) data.items.add(new File([name], name, { type })); return data; };
		const result = { images: images(), count: find('#content-count').textContent, source: new URL(find('#asset-list img').src).search };
		find('#image-upload').files = chosen(['3.jpg', 'image/jpeg'], ['notes.txt', 'text/plain']).files;
		find('#image-upload').dispatchEvent(new Event('change'));
		await until(() => images().length === 3);
		await until(() => !said().includes('3.jpg'));
		result.uploaded = [images(), said(), find('#content-count').textContent, editor.value];
		drag('dragover', find('#asset-panel'), chosen(['x.txt', 'text/plain']));
		result.target = find('#asset-panel').classList.contains('is-drop-target');
		drag('drop', find('#asset-panel'), chosen(['x.txt', 'text/plain']));
		await until(() => said() !== result.uploaded[1]);
		result.nothing = [said(), find('#asset-panel').classList.contains('is-drop-target')];
		editor.setSelectionRange(1, 1);
		const moved = new DataTransfer();
		const first = find('#asset-list .asset');
		drag('dragstart', first, moved);
		first.click();
		result.selected = first.classList.contains('is-selected');
		drag('dragover', editor, moved);
		drag('drop', editor, moved);
		result.inserted = editor.value;
		undo();
		result.undone = editor.value;
		editor.setSelectionRange(2, 2);
		drag('drop', editor, chosen(['4.jpg', 'image/jpeg']));
		await until(() => images().length === 4 && !said().includes('4.jpg'));
		result.dropped = [editor.value, leaving()];
		find('#save-content').click();
		await until(() => !leaving());
		const remove = async (name, done) => { const before = said(); answers.push(true); [...document.querySelectorAll('.asset-row')].find((row) => row.textContent.includes(name)).querySelector('.asset-delete').click(); await until(() => said() !== before && !done.includes(said())); return said(); };
		answers.push(false);
		find('.asset-delete').click();
		result.kept = images().length;
		result.used = await remove('4.jpg', passing);
		result.deleted = [await remove('3.jpg', passing), images()];
		return result;
	}, ['3.jpg', '4.jpg'].map((filename) => message('deleting', { filename })));
	const upload = message('content.uploaded', { count: 1 });
	assert.deepEqual(page, {
		images: ['1.jpg', '2.jpg'], count: message('count.photographs', { count: 2 }), source: '?type=writing&id=260102-second&filename=1.jpg', uploaded: [['1.jpg', '2.jpg', '3.jpg'], upload, message('count.photographs', { count: 3 }), 'AB'], target: true, nothing: [messages['content.nothingToUpload'], false],
		selected: true, inserted: 'A\n\n![1](./images/1.jpg)\n\nB', undone: 'AB', dropped: ['AB\n\n![4](./images/4.jpg)\n\n', true], kept: 4, used: message('image-in-use', { files: 'en.md' }), deleted: [message('deleted', { name: '3.jpg' }), ['1.jpg', '2.jpg', '4.jpg']],
	});
	assert.equal(await editor.read(`${second}/images/4.jpg`), '4.jpg');
	await assert.rejects(editor.read(`${second}/images/3.jpg`), { code: 'ENOENT' });
});

test('inserts the reusable blocks around what is selected', needsChrome, async (t) => {
	const { evaluate } = await openContent(t, '/writing/260102-second/en', { [`${second}/en.md`]: 'One Two' });
	const page = await evaluate(() => {
		const insert = (name, start, end) => { editor.setSelectionRange(start, end); find(`[data-block="${name}"]`).click(); const { value } = editor; undo(); return value; };
		const panes = () => [find('#asset-panel').hidden, find('#writing-blocks').hidden];
		const result = { panes: panes() };
		find('[data-side="blocks"]').click();
		result.blocks = [panes(), localStorage.getItem('editor-side-pane')];
		result.selected = insert('lead', 4, 7);
		result.empty = insert('poem', 7, 7);
		result.center = insert('center', 0, 3);
		result.spacer = insert('spacer', 0, 0);
		result.after = editor.value;
		tab('index').click();
		result.index = panes();
		tab('zh').click();
		result.back = panes();
		return result;
	});
	assert.deepEqual(page, {
		panes: [false, true], blocks: [[true, false], 'blocks'], selected: 'One \n\n:::lead\nTwo\n:::', empty: `One Two\n\n:::poem\n${messages['block.poem']}\n:::`, center: ':::center{height=8rem}\nOne\n:::\n\n Two', spacer: ':::spacer{height=4rem}\n:::\n\nOne Two',
		after: 'One Two', index: [false, true], back: [true, false],
	});
});

test('numbers the lines and remembers the width of the list', needsChrome, async (t) => {
	const { evaluate } = await openContent(t, '/writing/260102-second/en');
	const page = await evaluate(() => {
		type(editor, 'a\nb\nc');
		editor.setSelectionRange(2, 2);
		editor.dispatchEvent(new Event('click'));
		const numbers = [...editor.parentElement.querySelectorAll('.line-numbers span')].map((number) => `${number.textContent}${number.classList.contains('is-active') ? '*' : ''}`);
		const resizer = find('#entry-resizer');
		const layout = find('.content-layout');
		const width = () => [layout.style.getPropertyValue('--entry-width'), localStorage.getItem('editor-entry-width')];
		const point = (kind, clientX) => resizer.dispatchEvent(new PointerEvent(kind, { pointerId: 1, clientX, bubbles: true, cancelable: true }));
		let captured = false;
		Object.assign(resizer, { setPointerCapture: () => { captured = true; }, hasPointerCapture: () => captured, releasePointerCapture: () => { captured = false; } });
		const result = { numbers, initial: width() };
		point('pointerdown', 240);
		point('pointermove', 300);
		result.dragged = width()[0];
		point('pointermove', 5);
		point('pointerup', 5);
		result.kept = width();
		resizer.dispatchEvent(new MouseEvent('dblclick'));
		return { ...result, reset: width() };
	});
	assert.deepEqual(page, { numbers: ['1', '2*', '3'], initial: ['240px', null], dragged: '300px', kept: ['150px', '150'], reset: ['240px', '240'] });
});

test('saves and uploads in the entry it was asked to, whichever is open by then', needsChrome, async (t) => {
	const { editor, evaluate } = await openContent(t, '/writing/260102-second');
	await evaluate(allowHolding);
	const page = await evaluate(async () => {
		const result = {};
		type(editor, 'Changed\n');
		let release = hold('/api/content/item');
		key('s', { metaKey: true });
		answers.push(true);
		entryNamed('old').click();
		await until(() => address().includes('old'));
		type(editor, 'Other\n');
		await release();
		result.during = [said(), leaving()];
		key('s', { metaKey: true });
		await until(() => said() !== result.during[0]);
		result.saved = said();
		const files = new DataTransfer();
		for (const name of ['8.jpg', '9.jpg']) files.items.add(new File(['new'], name, { type: 'image/jpeg' }));
		release = hold('/api/content/upload');
		drag('drop', editor, files);
		entryNamed('second').click();
		await until(() => address().includes('second'));
		await release();
		await until(() => !said().includes('.jpg'));
		result.uploaded = [images(), editor.value];
		return result;
	});
	const old = 'content/writing/260103-old';
	assert.deepEqual(page, { during: [messages.unsaved, true], saved: message('saved', { path: old }), uploaded: [['1.jpg', '2.jpg'], 'Changed\n'] });
	assert.equal(await editor.read(`${old}/zh.md`), 'Other\n');
	for (const name of ['8.jpg', '9.jpg']) assert.equal(await editor.read(`${old}/images/${name}`), 'new');
});

test('an unpublished workspace keeps the files editable without public or preview links', needsChrome, async (t) => {
	const { evaluate } = await openContent(t, '/writing', { 'content/site.config.jsonc': siteConfigText({ navigation: ['about'] }) });
	const result = await evaluate(async () => {
		const state = () => [find('#content-view').hidden, find('#content-preview').hidden, find('#content-view-note').textContent];
		const views = [state()];
		find('[data-status="draft"]').click();
		await until(() => location.pathname.includes('260101-first'));
		views.push(state());
		return views;
	});
	assert.deepEqual(result, Array(2).fill([true, true, messages['menu.off']]));
});

test('a wrong site configuration is named, not taken for a section that is off', needsChrome, async (t) => {
	const { evaluate } = await openContent(t, '/writing', { 'content/site.config.jsonc': siteConfigText({ homepage: { recentWriting: 0 } }) });
	const shown = await evaluate(() => [find('#content-view').hidden, find('#content-view-note').hidden, find('#content-view-note').textContent]);
	assert.deepEqual(shown, [true, false, message('setting-not-count', { path: 'homepage.recentWriting' })]);
});

test('a second editor can turn off links without reloading the first or losing a draft', needsChrome, async (t) => {
	const { editor, evaluate } = await openContent(t, '/writing', {}, resolveNavigation({ navigation: ['writing'] }));
	const file = (await editor.get('/api/config?id=site')).body;
	const save = (navigation, version) => editor.post('/api/config', { id: 'site', version, source: siteConfigText({ navigation }) });
	await evaluate(allowHolding);
	const set = async (off) => evaluate(async (hidden) => {
		const link = find('#content-view');
		const release = hold('/api/sections');
		window.dispatchEvent(new Event('focus'));
		const pending = [link, find('#content-preview')].every((item) => item.hidden && !item.hasAttribute('href'));
		await release();
		if (!pending) throw new Error('Stale links during publication check');
		await until(() => link.hidden === hidden && find('#content-view-note').hidden !== hidden);
		return [link.hasAttribute('href'), editor.value];
	}, off);
	const original = await evaluate(() => {
		if (find('#content-view').hidden) throw new Error('Expected a live article');
		editor.value += 'Local edit';
		editor.dispatchEvent(new Event('input'));
		return editor.value;
	});
	const closed = await save([], file.version);
	assert.deepEqual(await set(true), [false, original]);
	await save(['writing'], closed.body.version);
	await editor.restart(resolveNavigation({ navigation: [] }));
	assert.deepEqual(await set(true), [false, original]);
	await editor.restart(resolveNavigation({ navigation: ['writing'] }));
	assert.deepEqual(await set(false), [true, original]);
	await evaluate(async () => {
		answers.push(true);
		entryNamed('first').click();
		await until(() => !find('#content-preview').hidden);
	});
	await editor.restart(resolveNavigation({ navigation: [] }));
	const preview = await evaluate(async () => {
		const link = find('#content-preview');
		const before = link.getAttribute('href');
		window.dispatchEvent(new Event('focus'));
		await until(() => !find('#content-view-note').hidden);
		return [before, link.hidden, link.hasAttribute('href'), find('#content-view-note').textContent];
	});
	assert.deepEqual(preview, ['/zh/writing/preview/first/', true, false, messages['menu.pending']]);
});
