import assert from 'node:assert/strict';
import test from 'node:test';
import { needsChrome } from '../../../scripts/test-chrome.mjs';
import { readSource } from '../../../scripts/source-rules.mjs';
import { message, messages, openContent, second } from './content-page.mjs';

const template = (type, name) => readSource(`example/templates/${type}/${name}.md`);
const summer = 'content/journal/2025/250601-1200';

test('writes each shared setting into its own line, and takes it back to its default', needsChrome, async (t) => {
	const { evaluate } = await openContent(t, '/writing/260102-second/settings', { [`${second}/index.md`]: template('writing', 'index') });
	const page = await evaluate((labels) => {
		const source = editor.value;
		const control = (label) => fieldOf(label).querySelector('input, select, textarea');
		const reset = (label) => fieldOf(label).querySelector('.reset-default');
		const set = (label, value, name) => {
			const before = reset(label)?.hidden;
			change(control(label), value);
			const written = lineOf(name);
			const offered = !reset(label)?.hidden;
			reset(label)?.click();
			return [before, written, offered, lineOf(name), reset(label)?.hidden];
		};
		const result = { labels: [...document.querySelectorAll('#index-fields > *')].map((field) => field.querySelector('strong').textContent), untouched: [said(), leaving()] };
		change(control(labels.author), '');
		change(control(labels.link), '');
		result.visited = [editor.value === source, said()];
		result.draft = set(labels.draft, false, 'draft');
		result.archived = set(labels.archived, true, 'archived');
		result.slug = set(labels.urlSlug, 'chosen-one', 'urlSlug');
		result.layout = set(labels.layout, 'photoessay', 'layout');
		result.cover = set(labels.cover, './images/2.jpg', 'cover');
		result.showCover = set(labels.showCover, false, 'showCover');
		result.author = set(labels.author, 'alice', 'author');
		result.link = set(labels.link, 'https://example.com/a', 'link');
		result.back = editor.value === source;
		change(control(labels.urlSlug), 'Not Good');
		change(control(labels.link), 'example.com');
		result.errors = [labels.urlSlug, labels.link].map((label) => [...fieldOf(label).querySelectorAll('.warn')].filter(({ hidden }) => !hidden).map(({ textContent }) => textContent).join());
		result.same = editor.value === source;
		result.help = [fieldOf(labels.draft).querySelector('.index-help-tooltip').textContent, fieldOf(labels.draft).querySelector('.hint-toggle').getAttribute('aria-describedby') === fieldOf(labels.draft).querySelector('.index-help-tooltip').id];
		return result;
	}, Object.fromEntries(['draft', 'archived', 'urlSlug', 'layout', 'cover', 'showCover', 'author', 'link'].map((name) => [name, messages[`field.${name}`]])));
	const setting = (name, value, initial) => [true, `${name}: ${value}`, true, `${name}: ${initial}`, true];
	assert.deepEqual(page, {
		labels: ['date', 'createdAt', 'draft', 'archived', 'urlSlug', 'tags', 'layout', 'cover', 'showCover', 'author', 'link'].map((name) => (name === 'tags' ? 'Tags' : messages[`field.${name}`])), untouched: ['', false], visited: [true, ''],
		draft: setting('draft', 'false', 'true'), archived: setting('archived', 'true', 'false'), slug: setting('urlSlug', 'chosen-one', 'auto'), layout: setting('layout', 'photoessay', 'classic'), cover: setting('cover', './images/2.jpg', 'default'),
		showCover: setting('showCover', 'false', 'true'), author: setting('author', 'alice', 'none'), link: setting('link', 'https://example.com/a', 'none'), back: true, errors: [messages['field.slugFormat'], messages['field.linkFormat']], same: true,
		help: [messages['field.draftHelp'], true],
	});
});

test('writes a date from its parts, and clears only one that may be missing', needsChrome, async (t) => {
	const { evaluate } = await openContent(t, '/writing/260102-second/settings', { [`${second}/index.md`]: '---\ndate: 2026-01-02T03:04:05+09:00\ncreatedAt: someday\n---\n' });
	const page = await evaluate(async (dateLabel, createdLabel) => {
		const boxes = (label) => [...fieldOf(label).querySelectorAll('.index-datetime input')];
		const fill = (label, values) => { boxes(label).forEach((box, index) => { box.value = values[index] ?? ''; }); change(boxes(label)[0], boxes(label)[0].value); };
		const warnings = (label) => [...fieldOf(label).querySelectorAll('.warn')].filter(({ hidden }) => !hidden).map(({ textContent }) => textContent);
		const result = { parts: boxes(dateLabel).map(({ value }) => value), unread: [boxes(createdLabel).map(({ value }) => value).join(''), warnings(createdLabel)] };
		fill(dateLabel, ['2026', '7', '8', '9']);
		result.date = lineOf('date');
		fill(dateLabel, ['26']);
		result.bad = [warnings(dateLabel), lineOf('date')];
		fill(createdLabel, ['2025', '12']);
		result.created = lineOf('createdAt');
		fill(createdLabel, []);
		result.cleared = lineOf('createdAt');
		type(editor, '---\ndate: 2020-02-03T04:05:06Z\n---\n');
		result.followed = boxes(dateLabel).map(({ value }) => value);
		return result;
	}, messages['field.date'], messages['field.createdAt']);
	assert.deepEqual(page, {
		parts: ['2026', '01', '02', '03', '04', '05', '+09:00'], unread: ['', [message('field.unparsed', { value: 'someday' })]], date: 'date: 2026-07-08T09:04:05+09:00', bad: [[messages['date.yearDigits']], 'date: 2026-07-08T09:04:05+09:00'],
		created: 'createdAt: 2025-12-01T00:00:00+09:00', cleared: 'createdAt: none', followed: ['2020', '02', '03', '04', '05', '06', 'Z'],
	});
});

test('writes the settings of one language into its frontmatter and leaves the body alone', needsChrome, async (t) => {
	const body = '\ntitle: not a setting\n';
	const { evaluate } = await openContent(t, '/writing/260102-second/en', { [`${second}/en.md`]: `${template('writing', 'en').match(/^---\n[\s\S]*?\n---\n/)[0]}${body}`, [`${second}/zh.md`]: 'No frontmatter\n' });
	const page = await evaluate((labels) => {
		const control = (label) => fieldOf(label).querySelector('input, select, textarea');
		const start = editor.value;
		const result = { labels: [...document.querySelectorAll('#index-fields strong')].map(({ textContent }) => textContent) };
		change(control(labels.title), 'One: two');
		change(control(labels.description), 'Two\nlines');
		result.words = [lineOf('title'), lineOf('description'), control(labels.title).value];
		change(control(labels.title), '');
		result.empty = lineOf('title');
		undo();
		undo();
		undo();
		result.undone = editor.value === start;
		const set = (label, value, name) => { change(control(label), value); const written = lineOf(name); fieldOf(label).querySelector('.reset-default').click(); return [written, lineOf(name)]; };
		result.cover = set(labels.cover, './images/1.jpg', 'cover');
		result.author = set(labels.author, 'bob', 'author');
		result.link = set(labels.link, 'http://example.com', 'link');
		result.provenance = set(labels.provenance, 'reposted', 'provenance');
		result.back = editor.value === start;
		type(editor, start.replace(/^provenance: .*$/m, 'provenance: invented').replace(/^cover: .*$/m, 'cover: ./images/none.jpg'));
		result.warnings = [...document.querySelectorAll('#index-fields .warn')].filter(({ hidden }) => !hidden).map(({ textContent }) => textContent);
		result.body = editor.value.endsWith('\ntitle: not a setting\n');
		tab('zh').click();
		change(control(labels.titleZh), 'Neu');
		result.added = editor.value;
		return result;
	}, {
		title: message('language.title', { language: 'English' }), titleZh: message('language.title', { language: messages['language.zh'] }), description: message('language.description', { language: 'English' }),
		cover: messages['field.cover'], author: messages['field.author'], link: messages['language.link'], provenance: messages['language.provenance'],
	});
	const inherits = (name, value) => [`${name}: ${value}`, `${name}: none`];
	assert.deepEqual(page, {
		labels: [message('language.title', { language: 'English' }), message('language.description', { language: 'English' }), messages['language.date'], messages['field.createdAt'], messages['field.cover'], messages['field.author'], messages['language.link'], messages['language.provenance']],
		words: ['title: "One: two"', 'description: "Two\\nlines"', 'One: two'], empty: 'title: ""', undone: true, cover: inherits('cover', './images/1.jpg'), author: inherits('author', 'bob'), link: inherits('link', 'http://example.com'), provenance: ['provenance: reposted', 'provenance: original'], back: true,
		warnings: [message('field.notInImages', { value: './images/none.jpg' }), message('language.notAnOption', { value: 'invented' })], body: true, added: '---\ntitle: Neu\n---\n\nNo frontmatter\n',
	});
});

test('chooses the images of a Journal entry and their order', needsChrome, async (t) => {
	const { evaluate } = await openContent(t, '/journal/2025/250601-1200/settings');
	const page = await evaluate((label) => {
		const mode = () => fieldOf(label).querySelector('select');
		const list = () => editor.value.match(/^images:.*(?:\n {2}- .*)*/m)[0];
		const buttons = (index) => fieldOf(label).querySelectorAll('.picked .row')[index].querySelectorAll('button');
		const result = { start: [mode().value, fieldOf(label).querySelector('.reset-default').hidden] };
		change(mode(), 'manual');
		result.manual = [list(), [...fieldOf(label).querySelectorAll('.picked .row span')].map(({ textContent }) => textContent)];
		buttons(1)[0].click();
		result.moved = list();
		buttons(1)[1].click();
		result.stuck = list();
		buttons(0)[2].click();
		result.removed = [list(), [...fieldOf(label).querySelectorAll('.available-tag')].map(({ textContent }) => textContent)];
		fieldOf(label).querySelector('.available-tag').click();
		result.added = list();
		change(mode(), 'none');
		result.none = [list(), mode().value];
		fieldOf(label).querySelector('.reset-default').click();
		result.auto = list();
		return result;
	}, messages['field.images']);
	const listed = (...names) => `images:${names.map((name) => `\n  - "./images/${name}.jpg"`).join('')}`;
	assert.deepEqual(page, { start: ['auto', true], manual: [listed('a', 'b'), ['01 a.jpg', '02 b.jpg']], moved: listed('b', 'a'), stuck: listed('b', 'a'), removed: [listed('a'), ['+ b.jpg']], added: listed('a', 'b'), none: ['images: []', 'none'], auto: 'images: auto' });
});

test('edits tags by the names the site shows and keeps the private ones', needsChrome, async (t) => {
	const { editor, evaluate } = await openContent(t, '/writing/260102-second/settings', { [`${summer}/index.md`]: '---\ndate: 2025-06-01T12:00:00+09:00\ntags: [summer, travel, light]\n---\n' });
	const page = await evaluate(async () => {
		const chosen = () => [...document.querySelectorAll('.tag-chip')].map(({ textContent }) => textContent);
		const offered = () => [...document.querySelectorAll('#available-tags .available-tag')].map(({ textContent }) => textContent);
		const tags = () => editor.value.match(/^tags:.*(?:\n {2}- .*)*/m)[0];
		const result = { start: [chosen(), offered(), find('#tag-available-count').textContent, [...find('#tag-options').options].map(({ value }) => value)] };
		find('#available-tags .available-tag').click();
		result.added = [chosen(), tags(), said()];
		find('#tag-input').value = ' new, travel ，other';
		key('Enter', {}, find('#tag-input'));
		result.typed = [chosen(), find('#tag-input').value, offered()];
		document.querySelector('.tag-chip').click();
		result.removed = [chosen(), tags(), offered()];
		type(find('#tag-filter'), 'SUM');
		result.filtered = [offered(), find('#tag-available-count').textContent, find('#tag-available-empty').hidden];
		type(find('#tag-filter'), 'none');
		result.none = [offered(), find('#tag-available-empty').hidden];
		type(editor, editor.value.replace(/^tags:.*(?:\n {2}- .*)*/m, 'tags: [pub/one]'));
		result.followed = chosen();
		find('#save-content').click();
		await until(() => !leaving());
		answers.push(true);
		return result;
	});
	const quoted = (...names) => `tags:${names.map((name) => `\n  - "${name}"`).join('')}`;
	assert.deepEqual(page, {
		start: [['travel ×'], ['+ light', '+ summer'], message('tags.available', { count: 2 }), ['light', 'summer']], added: [['travel ×', 'light ×'], quoted('pub/travel', 'pub/light', 'private'), messages.unsaved],
		typed: [['travel ×', 'light ×', 'new ×', 'other ×'], '', ['+ summer']], removed: [['light ×', 'new ×', 'other ×'], quoted('pub/light', 'pub/new', 'pub/other', 'private'), ['+ summer', '+ travel']],
		filtered: [['+ summer'], '1 / 2', true], none: [[], false], followed: ['one ×'],
	});
	assert.match(await editor.read(`${second}/index.md`), /^tags: \[pub\/one\]$/m);
});
