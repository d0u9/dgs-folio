import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { needsChrome, openPage } from '../../../scripts/test-chrome.mjs';
import { readSource } from '../../../scripts/source-rules.mjs';
import { siteConfigText } from '../../../scripts/test-site.mjs';
import { startEditor } from './harness.mjs';
import { allowHolding } from './hold.mjs';

const messages = JSON.parse(readSource('tools/gallery-editor/locales/zh.json'));
const message = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), messages[key]);
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const file = 'content/collection/photos/gallery.jsonc';
const directory = 'content/collection/photos/images';
const source = `{
  "cover": "b.png",
  "images": [
    { "src": "a.png", "zh": { "title": "Eins" }, "en": { "title": "One", "description": "First" }, "capturedAt": "2026-01-02T03:04:05+10:00" },
    { "src": "b.png" },
    { "src": "20250607-c.png", "hidden": true }
  ]
}
`;
const extra = {
	[file]: source,
	...Object.fromEntries(['a.png', 'b.png', '20250607-c.png'].map((name) => [`${directory}/${name}`, pixel])),
	'content/collection/second/index.md': '---\ntitle: Second\nurlSlug: other\n---\n',
	'content/collection/second/images/x.png': pixel,
	'content/projects/road/project.jsonc': '{ "title": "Road" }\n',
	'content/projects/road/gallery/p.png': pixel,
};

/** What the tests use inside the page. */
const prepare = async () => {
	window.find = (selector) => document.querySelector(selector);
	window.until = async (check) => {
		for (let attempt = 0; attempt < 500; attempt += 1) {
			if (check()) return;
			await new Promise((resolve) => { setTimeout(resolve, 10); });
		}
		throw new Error(`Timed out: ${check}`);
	};
	window.rows = () => [...document.querySelectorAll('.photo-row')];
	window.row = (name) => rows().find((candidate) => candidate.dataset.filename === name);
	window.names = () => rows().map((candidate) => candidate.dataset.filename);
	window.said = () => find('#message').textContent;
	window.key = (name, options = {}, target = document.body) => !target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...options }));
	window.undo = (shiftKey = false) => key('z', { metaKey: true, shiftKey });
	window.type = (field, value) => { field.focus(); field.dispatchEvent(new InputEvent('beforeinput', { bubbles: true })); field.value = value; field.dispatchEvent(new Event('input', { bubbles: true })); };
	window.toggle = (field, checked) => { field.checked = checked; field.dispatchEvent(new Event('change', { bubbles: true })); };
	window.leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
	window.part = (name) => find(`[data-date-part="${name}"]`);
	window.words = (lang, field) => find(`#metadata [data-lang="${lang}"][data-field="${field}"]`);
	window.drag = (type, target, dataTransfer, options = {}) => target.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true, ...options }));
	window.saved = async () => { find('#save').click(); await until(() => !find('#save').disabled); return said(); };
	window.asked = [];
	window.answers = [];
	window.confirm = (question) => { asked.push(question); return answers.shift(); };
	await until(() => rows().length && !find('#save').disabled);
	// The page listens for the undo keys once the tags are there, the last thing it reads.
	await until(() => performance.getEntriesByType('resource').some(({ name, responseEnd }) => name.endsWith('/api/tags') && responseEnd));
	await new Promise((resolve) => { setTimeout(resolve, 50); });
};
const openGallery = async (t, { address = '/collection/collection/photos', files = {} } = {}) => {
	const editor = await startEditor(t, { extra: { ...extra, ...files } });
	const evaluate = await openPage(t, `${editor.origin}${address}`);
	await evaluate(prepare);
	return { editor, evaluate, images: async () => JSON.parse((await editor.read(file)).replace(/^\s*\/\/.*$/m, '')).images };
};

test('lists the photographs of a gallery with what is known of them', needsChrome, async (t) => {
	const { evaluate } = await openGallery(t);
	const page = await evaluate(async () => {
		await until(() => rows().every((candidate) => candidate.querySelector('.image-size').textContent.includes('×')));
		return {
			rows: rows().map((candidate) => ({
				number: candidate.querySelector('.number').textContent, filename: candidate.querySelector('.filename').firstChild.textContent, size: candidate.querySelector('.image-size').textContent,
				words: [...candidate.querySelectorAll('.summary-title, .summary-description')].map((words) => `${words.textContent}${words.classList.contains('is-empty') ? '?' : ''}`),
				flags: [candidate.querySelector('.cover').checked, candidate.querySelector('.visible').checked, candidate.classList.contains('is-hidden-image')], title: candidate.querySelector('.visible').title,
				moves: [...candidate.querySelectorAll('[data-move]')].map((button) => button.disabled), label: candidate.querySelector('.open-photo').ariaLabel,
			})),
			path: find('#path').textContent, count: find('#gallery-count').textContent, view: [find('#gallery-view').hidden, find('#gallery-view').getAttribute('href')], source: find('#gallery-source-text').textContent, note: find('#gallery-source-note').textContent,
			options: [...find('#gallery').options].map((option) => option.textContent), said: said(), address: location.pathname, visible: ['#gallery-layout', '#gallery-actions', '#gallery-status'].map((name) => !find(name).hidden), leaving: leaving(),
		};
	});
	const [noTitle, noDescription] = [`${messages['gallery.noTitle']}?`, `${messages['gallery.noDescription']}?`];
	const bare = [noTitle, noDescription, noTitle, noDescription];
	const shown = messages['gallery.photoIsShown'];
	const label = (number) => message('gallery.editPhoto', { number });
	assert.deepEqual(page, {
		rows: [
			{ number: '01', filename: 'a.png', size: '1 KB · 1×1', words: ['Eins', noDescription, 'One', 'First'], flags: [false, true, false], title: shown, moves: [true, false], label: label(1) },
			{ number: '02', filename: 'b.png', size: '1 KB · 1×1', words: bare, flags: [true, true, false], title: shown, moves: [false, false], label: label(2) },
			{ number: '—', filename: '20250607-c.png', size: '1 KB · 1×1', words: bare, flags: [false, false, true], title: messages['gallery.photoIsHidden'], moves: [false, true], label: label(3) },
		],
		path: file, count: message('count.photographs', { count: 3 }), view: [false, '/collection/photos/'], source, note: '', options: ['Example', 'Photos', 'Second'], said: '', address: '/collection/collection/photos', visible: [true, true, true], leaving: false,
	});
});

test('moves, hides and chooses the cover, and takes each of them back', needsChrome, async (t) => {
	const { evaluate, images } = await openGallery(t);
	const page = await evaluate(async () => {
		const result = {};
		row('a.png').querySelector('[data-move="1"]').click();
		result.moved = [names(), said(), find('#gallery-source-note').textContent, leaving()];
		toggle(row('b.png').querySelector('.visible'), false);
		result.hidden = [said(), row('b.png').classList.contains('is-hidden-image'), rows().map((candidate) => candidate.querySelector('.number').textContent)];
		toggle(row('20250607-c.png').querySelector('.visible'), true);
		result.shown = said();
		toggle(row('a.png').querySelector('.cover'), true);
		result.cover = said();
		undo();
		result.undone = [said(), row('b.png').querySelector('.cover').checked];
		undo(true);
		result.redone = row('a.png').querySelector('.cover').checked;
		for (let step = 0; step < 4; step += 1) undo();
		result.back = [names(), row('b.png').querySelector('.visible').checked, said(), leaving(), undo()];
		undo(true);
		result.saved = [await saved(), leaving()];
		return result;
	});
	assert.deepEqual(page, {
		moved: [['b.png', 'a.png', '20250607-c.png'], messages['gallery.orderChanged'], messages['gallery.sourceStale'], true],
		hidden: [message('gallery.photoHidden', { filename: 'b.png' }), true, ['—', '01', '—']], shown: message('gallery.photoShown', { filename: '20250607-c.png' }), cover: messages['gallery.coverChanged'],
		undone: [messages.undone, true], redone: true, back: [['a.png', 'b.png', '20250607-c.png'], true, '', false, false], saved: [message('saved', { path: file }), false],
	});
	assert.deepEqual((await images()).map(({ src }) => src), ['b.png', 'a.png', '20250607-c.png']);
});

test('sorts by dragging a row', needsChrome, async (t) => {
	const { evaluate } = await openGallery(t);
	const page = await evaluate(() => {
		const move = (from, to, below) => {
			const data = new DataTransfer();
			drag('dragstart', row(from).querySelector('.drag-handle'), data);
			const dragging = row(from).classList.contains('is-dragging');
			const { top, height } = row(to).getBoundingClientRect();
			drag('dragover', row(to), data, { clientY: top + (below ? height - 2 : 2) });
			const marked = [row(to).classList.contains('drop-after'), row(to).classList.contains('drop-before')];
			drag('drop', row(to), data);
			drag('dragend', rows()[0], data);
			return [dragging, marked, names(), document.querySelectorAll('.drop-before, .drop-after, .is-dragging').length];
		};
		const result = { down: move('a.png', '20250607-c.png', true), up: move('a.png', 'b.png', false), said: said() };
		drag('dragstart', row('a.png').querySelector('.filename'), new DataTransfer());
		drag('drop', row('b.png'), new DataTransfer());
		undo();
		return { ...result, back: names() };
	});
	assert.deepEqual(page, {
		down: [true, [true, false], ['b.png', '20250607-c.png', 'a.png'], 0], up: [true, [false, true], ['a.png', 'b.png', '20250607-c.png'], 0], said: '', back: ['b.png', '20250607-c.png', 'a.png'],
	});
});

test('edits a title or a description in its row', needsChrome, async (t) => {
	const { evaluate } = await openGallery(t);
	const page = await evaluate(() => {
		const at = (name, lang, field) => row(name).querySelector(`.summary-column[data-lang="${lang}"] .summary-${field}`);
		const edit = (name, lang, field, value) => {
			const words = at(name, lang, field);
			words.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
			const box = words.querySelector('input, textarea');
			const seen = [box.tagName, box.value, box.getAttribute('aria-label')];
			box.value = value;
			return { box, seen };
		};
		const result = {};
		const title = edit('a.png', 'en', 'title', 'Uno');
		key('Enter', {}, title.box);
		result.title = [title.seen, at('a.png', 'en', 'title').textContent, said()];
		const cancelled = edit('a.png', 'zh', 'title', 'Nichts');
		key('Escape', {}, cancelled.box);
		result.cancelled = at('a.png', 'zh', 'title').textContent;
		const description = edit('b.png', 'zh', 'description', 'Long');
		key('Enter', {}, description.box);
		result.open = Boolean(at('b.png', 'zh', 'description').querySelector('textarea'));
		key('Enter', { metaKey: true }, description.box);
		result.description = [description.seen, at('b.png', 'zh', 'description').textContent, said()];
		const left = edit('b.png', 'en', 'title', 'Left');
		left.box.blur();
		result.left = at('b.png', 'en', 'title').textContent;
		edit('b.png', 'en', 'title', 'Left').box.blur();
		undo();
		result.undone = [at('b.png', 'en', 'title').textContent, at('b.png', 'zh', 'description').textContent];
		return result;
	});
	const label = (language, field) => `${messages[`language.${language}`]}${messages[`gallery.${field}`]}`;
	assert.deepEqual(page, {
		title: [['INPUT', 'One', label('en', 'title')], 'Uno', message('gallery.fieldChanged', { field: label('en', 'title') })], cancelled: 'Eins', open: true,
		description: [['TEXTAREA', '', label('zh', 'description')], 'Long', message('gallery.fieldChanged', { field: label('zh', 'description') })], left: 'Left', undone: [messages['gallery.noTitle'], 'Long'],
	});
});

test('shows one photograph with its details, and goes through them', needsChrome, async (t) => {
	const { evaluate } = await openGallery(t);
	const page = await evaluate(async () => {
		const parts = () => ['year', 'month', 'day', 'hour', 'minute', 'second', 'offset'].map((name) => part(name).value);
		const seen = () => [find('#drawer-filename').textContent, find('#drawer-counter').textContent];
		row('a.png').querySelector('.open-photo').click();
		await until(() => find('#drawer-photo-dimensions').textContent.includes('×'));
		const facts = () => ['dimensions', 'size', 'visibility', 'role', 'kind', 'path'].map((name) => find(`#drawer-photo-${name}`).textContent);
		const result = { first: seen(), parts: parts(), words: [words('zh', 'title').value, words('en', 'title').value, words('en', 'description').value], facts: facts(), alt: find('#drawer-image').alt, shown: [!find('#drawer').hidden, !find('#scrim').hidden, document.body.classList.contains('drawer-open')] };
		find('#next').click();
		await until(() => find('#drawer-photo-dimensions').textContent.includes('×'));
		result.second = [seen(), facts()[3], parts().join('')];
		key('ArrowRight');
		result.third = [seen(), facts()[2], part('year').placeholder, part('day').placeholder, part('offset').placeholder];
		key('ArrowRight');
		result.round = seen();
		key('ArrowLeft');
		result.back = seen();
		key('ArrowLeft', {}, words('en', 'title'));
		result.typing = seen();
		key('Escape');
		result.closed = [find('#drawer').hidden, find('#scrim').hidden];
		row('b.png').querySelector('.open-details').click();
		result.reopened = seen();
		find('#scrim').click();
		row('b.png').querySelector('.open-details').click();
		find('#close-drawer').click();
		result.closedAgain = find('#drawer').hidden;
		return result;
	});
	const placeholder = (value) => message('gallery.defaultValue', { value });
	assert.deepEqual(page, {
		first: ['a.png', '01 / 03'], parts: ['2026', '01', '02', '03', '04', '05', '+10:00'], words: ['Eins', 'One', 'First'],
		facts: ['1 × 1 px', '1 KB', messages['state.shown'], messages['photo.ordinary'], `PNG · ${messages['photo.square']}`, `${directory}/a.png`], alt: 'Eins', shown: [true, true, true],
		second: [['b.png', '02 / 03'], 'Cover', ''], third: [['20250607-c.png', '03 / 03'], messages['state.hidden'], placeholder('2025'), placeholder('07'), placeholder('+0')],
		round: ['a.png', '01 / 03'], back: ['20250607-c.png', '03 / 03'], typing: ['20250607-c.png', '03 / 03'], closed: [true, true], reopened: ['b.png', '02 / 03'], closedAgain: true,
	});
});

test('writes the details that were typed, and completes a date', needsChrome, async (t) => {
	const { evaluate, images } = await openGallery(t);
	const page = await evaluate(async () => {
		row('a.png').querySelector('.open-photo').click();
		const result = {};
		type(words('en', 'title'), 'Changed');
		result.changed = [said(), leaving()];
		type(words('en', 'title'), 'One');
		result.same = [said(), leaving()];
		type(words('zh', 'location'), 'Ort');
		type(part('month'), '7');
		type(part('offset'), '-5');
		type(part('second'), '');
		words('zh', 'location').focus();
		result.filled = part('second').value;
		result.saved = await saved();
		result.parts = [part('month').value, part('second').value, part('offset').value];
		find('#next').click();
		part('year').focus();
		words('zh', 'title').focus();
		result.visited = [part('year').value, leaving()];
		find('#next').click();
		type(part('year'), '26');
		result.refused = await saved();
		type(part('year'), '2026');
		type(part('hour'), 'x');
		result.refusedPart = await saved();
		type(part('hour'), '4');
		type(part('offset'), 'west');
		result.refusedOffset = await saved();
		type(part('offset'), 'Z');
		result.savedAgain = await saved();
		return result;
	});
	const name = '20250607-c.png';
	const bad = (reason) => message('gallery.badDate', { filename: name, reason });
	assert.deepEqual(page, {
		changed: [messages.unsaved, true], same: ['', false], filled: '0', saved: message('saved', { path: file }), parts: ['07', '00', '-05:00'], visited: ['', false],
		refused: bad(messages['date.yearDigits']), refusedPart: bad(message('date.partDigits', { part: messages['date.hour'] })), refusedOffset: bad(messages['date.offsetFormat']), savedAgain: message('saved', { path: file }),
	});
	const [first, second, third] = await images();
	assert.deepEqual([first.capturedAt, first.zh, second.capturedAt, third.capturedAt], ['2026-07-02T03:04:00-05:00', { title: 'Eins', location: 'Ort' }, undefined, '2026-06-07T04:00:00Z']);
});

test('leaves a date it cannot read alone', needsChrome, async (t) => {
	const { evaluate, images } = await openGallery(t, { files: { [file]: source.replace('2026-01-02T03:04:05+10:00', 'last summer') } });
	const page = await evaluate(async () => {
		row('a.png').querySelector('.open-photo').click();
		const result = [find('#date-warning').hidden, find('#date-warning').textContent, part('year').disabled, part('year').value];
		type(words('en', 'title'), 'Changed');
		await saved();
		find('#next').click();
		return [...result, find('#date-warning').hidden, part('year').disabled];
	});
	assert.deepEqual(page, [false, message('gallery.unreadableDate', { value: 'last summer', path: file }), true, '', true, false]);
	assert.deepEqual((await images())[0], { src: 'a.png', en: { title: 'Changed', description: 'First' }, zh: { title: 'Eins' }, capturedAt: 'last summer' });
});

test('adds dropped and chosen photographs, and nothing else', needsChrome, async (t) => {
	const { editor, evaluate, images } = await openGallery(t);
	const page = await evaluate(async () => {
		const list = find('#photo-list');
		const data = new DataTransfer();
		data.items.add(new File(['new'], 'a.png', { type: 'image/png' }));
		data.items.add(new File(['words'], 'notes.txt', { type: 'text/plain' }));
		drag('dragover', list, data);
		const result = { target: list.classList.contains('is-drop-target') };
		drag('drop', list, data);
		result.during = [said(), list.classList.contains('is-drop-target'), find('#save').disabled];
		await until(() => rows().length === 4);
		result.dropped = [names(), said(), row('a-2.png').querySelector('.image-size').textContent, find('#gallery-count').textContent];
		const chosen = new DataTransfer();
		chosen.items.add(new File(['more'], 'd.png', { type: 'image/png' }));
		find('#gallery-upload').files = chosen.files;
		find('#gallery-upload').dispatchEvent(new Event('change'));
		await until(() => rows().length === 5);
		undo();
		result.undone = names();
		undo(true);
		result.saved = await saved();
		return result;
	});
	assert.deepEqual(page, {
		target: true, during: [message('uploading', { filename: 'a.png' }), false, true], dropped: [['a.png', 'b.png', '20250607-c.png', 'a-2.png'], message('gallery.photosAdded', { count: 1 }), '1 KB', message('count.photographs', { count: 4 })],
		undone: ['a.png', 'b.png', '20250607-c.png', 'a-2.png'], saved: message('saved', { path: file }),
	});
	assert.deepEqual((await images()).map(({ src }) => src), ['a.png', 'b.png', '20250607-c.png', 'a-2.png', 'd.png']);
	assert.equal(await editor.read(`${directory}/a-2.png`), 'new');
});

test('deletes a photograph after asking, with what was not saved yet', needsChrome, async (t) => {
	const { editor, evaluate, images } = await openGallery(t);
	const page = await evaluate(async () => {
		row('b.png').querySelector('.open-photo').click();
		answers.push(true);
		find('#delete-image').click();
		await until(() => find('#message').style.color);
		const result = { cover: [said(), !find('#drawer').hidden, find('#save').disabled] };
		find('#next').click();
		type(words('en', 'title'), 'Gone');
		find('#previous').click();
		type(words('en', 'title'), 'Kept');
		find('#next').click();
		answers.push(false);
		find('#delete-image').click();
		result.refused = [find('#drawer-filename').textContent, rows().length];
		answers.push(true);
		find('#delete-image').click();
		await until(() => said() !== result.cover[0] && rows().length === 2 && !find('#save').disabled);
		return { ...result, deleted: [names(), said(), find('#drawer').hidden, leaving(), undo()], asked };
	});
	const question = (filename) => message('gallery.confirmDelete', { filename });
	assert.deepEqual(page, {
		cover: [messages['image-is-cover'], true, false], refused: ['20250607-c.png', 3], deleted: [['a.png', 'b.png'], message('deleted', { name: '20250607-c.png' }), true, false, false],
		asked: [question('b.png'), question('20250607-c.png'), question('20250607-c.png')],
	});
	assert.deepEqual((await images()).map(({ src, en }) => [src, en?.title]), [['a.png', 'One'], ['b.png', 'Kept']]);
	await assert.rejects(editor.read(`${directory}/20250607-c.png`), { code: 'ENOENT' });
});

test('asks before it drops a photograph that is missing, and refuses a file changed elsewhere', needsChrome, async (t) => {
	const { editor, evaluate, images } = await openGallery(t);
	await rm(path.join(editor.root, directory, 'a.png'));
	const page = await evaluate(async () => {
		answers.push(true);
		find('#gallery').value = 'collection/second';
		find('#gallery').dispatchEvent(new Event('change'));
		await until(() => names().join() === 'x.png');
		find('#gallery').value = 'collection/photos';
		find('#gallery').dispatchEvent(new Event('change'));
		await until(() => names().length === 2);
		const result = { said: said() };
		answers.length = 0;
		answers.push(false, true);
		row('b.png').querySelector('[data-move="1"]').click();
		find('#save').click();
		result.refused = [said(), leaving()];
		result.saved = await saved();
		result.source = find('#gallery-source-text').textContent.includes('a.png');
		result.asked = asked.length;
		row('b.png').querySelector('[data-move="-1"]').click();
		return result;
	});
	assert.deepEqual(page, { said: message('missing-images', { names: 'a.png' }), refused: [messages['gallery.orderChanged'], true], saved: message('saved', { path: file }), source: false, asked: 2 });
	assert.deepEqual((await images()).map(({ src }) => src), ['20250607-c.png', 'b.png']);
	await editor.write(file, '{}\n');
	assert.deepEqual(await evaluate(async () => [await saved(), leaving()]), [messages['stale-version'], true]);
	assert.equal(await editor.read(file), '{}\n');
});

test('asks before it leaves unsaved changes, and opens a gallery by its address', needsChrome, async (t) => {
	const { evaluate } = await openGallery(t, { address: '/collection/collection/second' });
	const page = await evaluate(async () => {
		const result = { opened: [names(), find('#gallery').value, find('#gallery-view').getAttribute('href')] };
		toggle(row('x.png').querySelector('.visible'), false);
		answers.push(false, false, true, true);
		find('#gallery').value = 'collection/photos';
		find('#gallery').dispatchEvent(new Event('change'));
		find('[data-workspace="project"]').click();
		result.kept = [find('#gallery').value, names()];
		find('#gallery').value = 'collection/photos';
		find('#gallery').dispatchEvent(new Event('change'));
		await until(() => names().length === 3);
		result.switched = [location.pathname, leaving(), undo()];
		find('[data-workspace="project"]').click();
		await until(() => names().join() === 'p.png');
		result.project = [[...find('#gallery').options].map((option) => option.textContent), location.pathname, find('#path').textContent, find('#gallery-view').getAttribute('href')];
		history.back();
		await until(() => names().length === 3);
		return { ...result, back: location.pathname, asked };
	});
	assert.deepEqual(page, {
		opened: [['x.png'], 'collection/second', '/collection/other/'], kept: ['collection/second', ['x.png']], switched: ['/collection/collection/photos', false, false],
		project: [['Road / Gallery'], '/project/projects/road', 'content/projects/road/gallery.jsonc', '/projects/road/gallery/'], back: '/collection/collection/photos',
		asked: [messages['gallery.confirmSwitch'], messages.confirmLeave, messages['gallery.confirmSwitch']],
	});
});

test('remembers the widths of the columns for each workspace, and of the file beside them', needsChrome, async (t) => {
	const { evaluate } = await openGallery(t);
	const page = await evaluate(async () => {
		const list = find('#photo-list');
		const width = (name) => list.style.getPropertyValue(`--gallery-${name}-width`);
		const stored = (name) => localStorage.getItem(`editor-gallery-columns-${name}`);
		const handle = (name) => find(`[data-gallery-column="${name}"]`);
		const point = (target, type, clientX) => target.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX, bubbles: true, cancelable: true }));
		const captured = new Set();
		for (const target of [handle('preview'), handle('filename'), handle('zh'), find('#gallery-source-resizer')]) Object.assign(target, { setPointerCapture: () => captured.add(target), hasPointerCapture: () => captured.has(target), releasePointerCapture: () => captured.delete(target) });
		const result = { initial: [width('preview'), width('filename'), width('zh')] };
		point(handle('preview'), 'pointerdown', 100);
		point(handle('preview'), 'pointermove', 1000);
		point(handle('preview'), 'pointerup', 1000);
		result.dragged = [width('preview'), JSON.parse(stored('collection'))];
		key('ArrowLeft', { shiftKey: true }, handle('preview'));
		key('ArrowRight', {}, handle('filename'));
		result.keys = [width('preview'), Math.round(parseFloat(width('filename')))];
		key('ArrowRight', {}, handle('zh'));
		result.zh = width('zh') !== '';
		handle('zh').dispatchEvent(new MouseEvent('dblclick'));
		handle('preview').dispatchEvent(new MouseEvent('dblclick'));
		result.reset = [width('preview'), width('zh')];
		find('[data-workspace="project"]').click();
		await until(() => names().join() === 'p.png');
		result.project = [Math.round(parseFloat(width('filename'))), stored('project')];
		const layout = find('#gallery-layout');
		const beside = () => layout.style.getPropertyValue('--gallery-source-width');
		result.source = [find('#gallery-source').classList.contains('is-collapsed'), find('#gallery-source-toggle').textContent, beside()];
		find('#gallery-source-toggle').click();
		result.unfolded = [find('#gallery-source').classList.contains('is-collapsed'), find('#gallery-source-toggle').textContent, find('#gallery-source-toggle').getAttribute('aria-expanded')];
		const resizer = find('#gallery-source-resizer');
		point(resizer, 'pointerdown', 700);
		point(resizer, 'pointermove', layout.getBoundingClientRect().right - 300);
		result.beside = beside();
		point(resizer, 'pointermove', 5000);
		point(resizer, 'pointerup', 5000);
		result.kept = [beside(), localStorage.getItem('gallerySourceWidth')];
		resizer.dispatchEvent(new MouseEvent('dblclick'));
		result.default = [beside(), localStorage.getItem('gallerySourceWidth')];
		return result;
	});
	assert.deepEqual(page, {
		initial: ['104px', '192px', ''], dragged: ['176px', { preview: 176, filename: 192, zh: null }], keys: ['152px', 200], zh: true, reset: ['104px', ''], project: [192, null],
		source: [true, messages['panel.expandSource'], '416px'], unfolded: [false, messages['panel.closeSource'], 'true'], beside: '300px', kept: ['240px', '240'], default: ['416px', '416'],
	});
});

/** Gives the page `choose(name)`, which chooses the gallery of that name. */
const allowChoosing = () => {
	window.choose = (name) => {
		const select = find('#gallery');
		select.value = [...select.options].find(({ value }) => value.endsWith(name)).value;
		select.dispatchEvent(new Event('change'));
	};
};

test('keeps to the gallery that was asked for last', needsChrome, async (t) => {
	const { evaluate } = await openGallery(t);
	await evaluate(allowHolding);
	await evaluate(allowChoosing);
	const page = await evaluate(async () => {
		const result = {};
		let release = hold('second');
		choose('second');
		choose('photos');
		await release();
		result.back = [names().length, find('#gallery').value.endsWith('photos'), location.pathname];
		release = hold('second');
		choose('second');
		find('[data-workspace="template"]').click();
		await until(() => find('#template-editor').value);
		await release();
		result.left = location.pathname;
		return result;
	});
	assert.deepEqual(page, { back: [3, true, '/collection/collection/photos'], left: '/template' });
});

test('saves, deletes and uploads in the gallery it was asked to, whichever is open by then', needsChrome, async (t) => {
	const { editor, evaluate } = await openGallery(t);
	await evaluate(allowHolding);
	await evaluate(allowChoosing);
	const page = await evaluate(async () => {
		const result = {};
		const openSecond = async () => { choose('second'); await until(() => names().join() === 'x.png' && !find('#save').disabled); };
		const openPhotos = async () => { choose('photos'); await until(() => names().includes('b.png') && !find('#save').disabled); };
		let release = hold('/api/gallery');
		find('#save').click();
		await openSecond();
		await release();
		result.afterSave = said();
		result.saved = await saved();
		await openPhotos();
		answers.push(true);
		release = hold('/api/gallery/delete');
		row('a.png').querySelector('.open-photo').click();
		find('#delete-image').click();
		await openSecond();
		await release();
		result.afterDelete = [names(), said()];
		await openPhotos();
		const files = new DataTransfer();
		for (const name of ['d.png', 'e.png']) files.items.add(new File(['new'], name, { type: 'image/png' }));
		release = hold('/api/gallery/upload');
		find('#gallery-upload').files = files.files;
		find('#gallery-upload').dispatchEvent(new Event('change'));
		await openSecond();
		await release();
		await until(() => !find('#save').disabled && !said().includes('.png'));
		result.afterUpload = [names(), said(), leaving()];
		return result;
	});
	assert.deepEqual(page, { afterSave: '', saved: message('saved', { path: 'content/collection/second/gallery.jsonc' }), afterDelete: [['x.png'], ''], afterUpload: [['x.png'], '', false] });
	for (const name of ['d.png', 'e.png']) assert.equal(await editor.read(`${directory}/${name}`), 'new');
	await assert.rejects(editor.read(`${directory}/a.png`), { code: 'ENOENT' });
});

test('the singular project workspace follows the projects section', needsChrome, async (t) => {
	const files = { 'content/site.config.jsonc': siteConfigText({ navigation: ['projects'] }) };
	const { editor, evaluate } = await openGallery(t, { files, address: '/project/projects/road' });
	const file = (await editor.get('/api/config?id=site')).body;
	assert.equal((await editor.post('/api/config', { ...file, source: siteConfigText({ navigation: [] }) })).status, 200);
	await evaluate(allowHolding);
	const states = await evaluate(async () => {
		const view = find('#gallery-view');
		const state = () => [view.hidden, view.getAttribute('href')];
		const before = state();
		const release = hold('/api/sections');
		window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
		const pending = state();
		await release();
		return [before, pending, state()];
	});
	assert.deepEqual(states, [[false, '/projects/road/gallery/'], [true, null], [true, null]]);
});

test('a disabled Collection still opens in the editor without a public gallery link', needsChrome, async (t) => {
	const { evaluate } = await openGallery(t, { files: { 'content/site.config.jsonc': siteConfigText({ navigation: [] }) } });
	assert.equal(await evaluate(() => document.querySelector('#gallery-view').hidden), true);
});
