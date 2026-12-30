import assert from 'node:assert/strict';
import test from 'node:test';
import { needsChrome, openPage } from '../../../scripts/test-chrome.mjs';
import { startEditor } from './harness.mjs';

const bundle = 'content/writing/260101-first';
const config = 'content/site.config.jsonc';

test('dates a new bundle in the time zone the site is configured with', async (t) => {
	const editor = await startEditor(t);
	const created = await editor.post('/api/content/create', { type: 'writing', slug: 'tokyo' });
	assert.match(created.body.index, /^date: \S+\+09:00$/m);
	assert.equal(created.body.timeZone, 'Asia/Tokyo');
	await editor.write(config, (await editor.read(config)).replace('Asia/Tokyo', 'Asia/Kolkata'));
	const later = await editor.post('/api/content/create', { type: 'writing', slug: 'kolkata' });
	assert.match(later.body.index, /^createdAt: \S+\+05:30$/m);
});

test('creates nothing when the site has no usable time zone', async (t) => {
	const editor = await startEditor(t);
	for (const [site, code] of [['{}', 'missing-timezone'], ['{ "timezone": "Australia/Sidney" }', 'invalid-timezone'], ['{ "timezone": 5 }', 'invalid-timezone']]) {
		await editor.write(config, `{ "site": ${site} }\n`);
		const { status, body } = await editor.post('/api/content/create', { type: 'writing', slug: 'second' });
		assert.deepEqual([status, body.code], [409, code]);
		assert.equal((await editor.get('/api/content?type=writing')).body.length, 1);
		const existing = await editor.get('/api/content/item?type=writing&id=260101-first');
		assert.deepEqual([existing.status, existing.body.timeZone], [200, ''], 'what exists still opens');
	}
});

test('lists a bundle by its frontmatter, as the site reads it', async (t) => {
	const editor = await startEditor(t);
	await editor.write(`${bundle}/index.md`, '---\ndraft: true # later\n---\n\narchived: true\n');
	const [entry] = (await editor.get('/api/content?type=writing')).body;
	assert.deepEqual([entry.draft, entry.archived], [true, false]);
	await editor.write('content/collection/example/index.md', '---\ntitle: Example\nurlSlug: chosen # kept\n---\n');
	assert.equal((await editor.get('/api/gallery?id=collection/example')).body.publicPath, '/collection/chosen/');
});

test('offers the tags the site shows, however a file lists them', async (t) => {
	const editor = await startEditor(t);
	await editor.write(`${bundle}/index.md`, '---\ntags:\n\n  - pub/one\n  - private\n  - "pub/two"\n---\n');
	await editor.write('content/journal/2026/260102-0304/index.md', "---\ntags: [three, 'four']\n---\n");
	assert.deepEqual((await editor.get('/api/tags')).body, ['four', 'one', 'three', 'two']);
});

test('opens a Journal entry on the page of its year, in the language it is edited in', needsChrome, async (t) => {
	const editor = await startEditor(t);
	const evaluate = await openPage(t, `${editor.origin}/journal/2026/260102-0304`);
	const seen = await evaluate(async () => {
		const view = document.querySelector('#content-view');
		for (let attempt = 0; attempt < 500 && !view.getAttribute('href')?.includes('260102'); attempt += 1) await new Promise((resolve) => { setTimeout(resolve, 10); });
		return view.getAttribute('href');
	});
	assert.equal(seen, '/journal/2026/#2026/260102-0304');
});

test('shows the address, the draft state and the offset the site would use', needsChrome, async (t) => {
	const editor = await startEditor(t);
	await editor.write(`${bundle}/index.md`, '---\ndate: 2026-01-01T00:00:00+10:00\ndraft: false # done\nurlSlug: auto\n---\n');
	const evaluate = await openPage(t, `${editor.origin}/writing/260101-first/index`);
	const seen = await evaluate(async () => {
		const until = async (check) => {
			for (let attempt = 0; attempt < 500; attempt += 1) {
				if (check()) return;
				await new Promise((resolve) => { setTimeout(resolve, 10); });
			}
			throw new Error(`Timed out: ${check}`);
		};
		const message = () => document.querySelector('#content-message').textContent;
		const view = document.querySelector('#content-view');
		await until(() => view.getAttribute('href')?.includes('first'));
		const result = { address: view.getAttribute('href'), hidden: view.hidden, offset: document.querySelector('.index-datetime .wide input').placeholder };
		for (const [name, id] of [['moved', '260101-second'], ['kept', '260102-second']]) {
			window.prompt = () => id;
			document.querySelector('#rename-content').click();
			await until(() => message().includes(id));
			result[name] = message();
		}
		return result;
	});
	assert.match(seen.address, /\/writing\/first\/$/);
	assert.deepEqual([seen.hidden, seen.offset], [false, '+09:00']);
	assert.match(seen.moved, /变为 \/writing\/second\//);
	assert.match(seen.kept, /仍是 \/writing\/second\//);
});

test('gives a date typed without an offset the one in force on that date', needsChrome, async (t) => {
	const editor = await startEditor(t);
	await editor.write(config, '{ "site": { "timezone": "Australia/Sydney" } }\n');
	await editor.write(`${bundle}/index.md`, '---\ndate: 2026-01-01T00:00:00+11:00\ncreatedAt: none\ndraft: true\nurlSlug: auto\n---\n');
	const evaluate = await openPage(t, `${editor.origin}/writing/260101-first/index`);
	const written = await evaluate(async () => {
		const createdAt = () => document.querySelectorAll('.index-datetime')[1]?.querySelectorAll('input');
		for (let attempt = 0; attempt < 500 && !createdAt(); attempt += 1) await new Promise((resolve) => { setTimeout(resolve, 10); });
		return [['2026', '7', '1', '12'], ['2026', '1', '1', '12']].map((values) => {
			const inputs = createdAt();
			values.forEach((value, index) => { inputs[index].value = value; });
			inputs[0].dispatchEvent(new Event('change'));
			const [line] = [...document.querySelectorAll('textarea')].map(({ value }) => value.match(/^createdAt: .*$/m)?.[0]).filter(Boolean);
			return [line, inputs[6].placeholder];
		});
	});
	assert.deepEqual(written, [['createdAt: 2026-07-01T12:00:00+10:00', '+10:00'], ['createdAt: 2026-01-01T12:00:00+11:00', '+11:00']]);
});

test('shows and replaces the whole of a value written over several lines', needsChrome, async (t) => {
	const editor = await startEditor(t);
	await editor.write(`${bundle}/index.md`, '---\ndate: 2026-01-01T00:00:00+10:00\ndraft: true\n---\n');
	await editor.write(`${bundle}/en.md`, '---\ntitle: T\ndescription: |-\n  Old line one\n  old line two\nlink: none\n---\n\nBody\n');
	const evaluate = await openPage(t, `${editor.origin}/writing/260101-first/en`);
	const { shown, sources } = await evaluate(async () => {
		const find = () => [...document.querySelectorAll('textarea')].find(({ value }) => value.startsWith('Old line'));
		for (let attempt = 0; attempt < 500 && !find(); attempt += 1) await new Promise((resolve) => { setTimeout(resolve, 10); });
		const box = find();
		const source = [...document.querySelectorAll('textarea')].find(({ value }) => value.startsWith('---'));
		return { shown: box.value, sources: ['New text', 'Two\nlines'].map((value) => {
			box.value = value;
			box.dispatchEvent(new Event('change'));
			return source.value;
		}) };
	});
	assert.equal(shown, 'Old line one\nold line two');
	assert.deepEqual(sources, ['New text', '"Two\\nlines"'].map((value) => `---\ntitle: T\ndescription: ${value}\nlink: none\n---\n\nBody\n`));
});
