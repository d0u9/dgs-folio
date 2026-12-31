import assert from 'node:assert/strict';
import test from 'node:test';
import { needsChrome, openPage } from '../../../scripts/test-chrome.mjs';
import { readSource, repositoryFiles, valueNames } from '../../../scripts/source-rules.mjs';
import { provenanceValues } from '../../../src/lib/provenance.mjs';
import { homeLayoutNames } from '../../../src/lib/homepage.mjs';
import { resolveNavigation } from '../../../src/lib/navigation.mjs';
import { siteProblemCodes } from '../../../src/lib/site-schema.mjs';
import { startEditor } from './harness.mjs';

const read = (file) => readSource(`tools/gallery-editor/${file}`);
const messages = JSON.parse(read('locales/zh.json'));
const html = read('index.html');
// Every script of the page, and below it every module of the server, so that a new one is read too.
const page = [read('app.js'), ...repositoryFiles().filter((file) => file.startsWith('tools/gallery-editor/page/')).map(readSource)].join('\n');
const server = repositoryFiles().filter((file) => /^tools\/gallery-editor\/[\w-]+\.mjs$/.test(file)).map(readSource).join('\n');
const store = readSource('src/lib/file-store.mjs');
const placeholdersOf = (key) => [...messages[key].matchAll(/\{(\w+)\}/g)].map(([, name]) => name);

// The keys the page puts together, by the way it writes them.
const sections = resolveNavigation({}).published;
const composed = {
	'`home.${layout}`': homeLayoutNames.map((layout) => `home.${layout}`),
	'`home.${layout}.help`': homeLayoutNames.map((layout) => `home.${layout}.help`),
	'`home.${name}.help`': homeLayoutNames.map((layout) => `home.${layout}.help`),
	'`home.${menu.layout}.${section}`': homeLayoutNames.flatMap((layout) => sections.map((section) => `home.${layout}.${section}`)),
	'`setting.publish.${section}`': sections.map((section) => `setting.publish.${section}`),
	'`date.${key}`': ['year', 'month', 'day', 'hour', 'minute', 'second', 'offset'].map((part) => `date.${part}`),
	'`provenance.${value}`': provenanceValues.map((value) => `provenance.${value}`),
	'`setting.${name}`': Object.keys(messages).filter((key) => /^setting\.(?!.*\.help$)/.test(key)),
	'`setting.${name}.help`': Object.keys(messages).filter((key) => /^setting\.(?!.*\.help$)/.test(key)).map((key) => `${key}.help`),
	'`template.${language}`': ['index', 'zh', 'en'].map((language) => `template.${language}`),
	'`template.${language}Detail`': ['index', 'zh', 'en'].map((language) => `template.${language}Detail`),
	'`template.${this.#file.id}`': ['writing', 'journal'].flatMap((type) => ['index', 'zh', 'en'].map((language) => `template.${type}-${language}`)),
};

/** Each `text(...)` of the page: the keys it can name, and the source of the values it passes. */
const lookups = [...page.matchAll(/\btext\(([^()`]*?)(?:,\s*\{((?:[^{}]|\{[^{}]*\})*)\})?\)/g)]
	.map(([, choice, values = '']) => ({ names: valueNames(values), keys: [...choice.replace(/[=!]==\s*'[^']*'/g, '').matchAll(/'([^']+)'/g)].map(([, key]) => key) }))
	.filter(({ keys }) => keys.length > 0);
/** Each refusal and notice of the server: its code, and the names of the values that come with it. */
const refusals = [...siteProblemCodes.map((code) => ({ code, names: ['path', 'choices'] })), ...[server, store].flatMap((source) => [...source.matchAll(/(?:EditorError\(\d+, |refusal\(|\{ code: )(['`])([a-z$][^'`]*)\1([^;]*);/g)])
	.flatMap(([, , code, rest]) => {
		const names = valueNames(rest.match(/,\s*(?:values: )?\{((?:[^{}]|\{[^{}]*\})*)\}[\s})]*$/)?.[1] ?? '');
		return (code.includes('${type}') ? ['writing', 'journal'] : ['']).map((type) => ({ code: code.replace('${type}', type), names }));
	})];

test('every text the page and the server name is in the catalog, with its values', () => {
	assert.ok(lookups.length > 300 && refusals.length > 40, `${lookups.length} lookups, ${refusals.length} refusals`);
	for (const { keys, names } of lookups) for (const key of keys) {
		assert.ok(Object.hasOwn(messages, key), `No text "${key}"`);
		for (const name of placeholdersOf(key)) assert.ok(names.includes(name), `"${key}" needs a value for {${name}}`);
	}
	for (const { code, names } of refusals) {
		assert.ok(Object.hasOwn(messages, code), `No text for the refusal "${code}"`);
		for (const name of placeholdersOf(code).filter((placeholder) => placeholder !== 'detail')) assert.ok(names.includes(name), `"${code}" needs a value for {${name}}`);
	}
	for (const [, key] of html.matchAll(/\{\{([\w.-]+)\}\}/g)) assert.ok(['siteName', 'logLevel'].includes(key) || Object.hasOwn(messages, key), `No text "${key}"`);
	assert.deepEqual([...new Set([...page.matchAll(/\btext\((`[^`]*`)/g)].map(([, key]) => key))].sort(), Object.keys(composed).sort());
	assert.deepEqual(Object.values(composed).flat().filter((key) => !Object.hasOwn(messages, key)), []);
});

test('the catalog holds nothing unused', () => {
	const named = new Set([...Object.values(composed).flat(), ...lookups.flatMap(({ keys }) => keys), ...refusals.map(({ code }) => code), ...[...html.matchAll(/\{\{([\w.-]+)\}\}/g)].map(([, key]) => key)]);
	assert.deepEqual(Object.keys(messages).filter((key) => !named.has(key)), []);
});

test('the server refuses with a code, never with bare words', () => {
	const bare = [...server.matchAll(/sendJson\(response, [45]\d\d, [^\n]*/g)].map(([line]) => line);
	assert.deepEqual(bare, ["sendJson(response, 404, { error: 'Not found' })) => {"], 'Throw an EditorError');
});

test('no variable of the page hides the function that looks texts up', () => {
	assert.doesNotMatch(page, /^\s+(?:const|let)\s+(?:text|\{[^}=]*\btext\b[^}=]*\})\s*=/m);
	for (const [, parameters, body] of page.matchAll(/\(((?:[^()]|\([^()]*\))*\btext\b(?:[^()]|\([^()]*\))*)\) => ([^\n]*(?:\n\t[^\n]*)*)/g)) assert.doesNotMatch(body, /\btext\(/, parameters);
});

test('explains a refusal with its values, and fills the page before sending it', async (t) => {
	const editor = await startEditor(t);
	const refused = await editor.post('/api/content/delete-image', { type: 'writing', id: '260101-first', filename: 'none.jpg' });
	assert.deepEqual([refused.status, refused.body.code, refused.body.values], [404, 'image-not-found', { filename: 'none.jpg' }]);
	const sent = await (await editor.request('/writing')).text();
	assert.doesNotMatch(sent, /\{\{/);
	assert.ok(sent.includes(messages['page.publish']));
});

test('shows the texts in the page, the ones of the style sheet included', needsChrome, async (t) => {
	const editor = await startEditor(t);
	await editor.write('.git/info/exclude', 'node_modules\ntools\n');
	const evaluate = await openPage(t, `${editor.origin}/collection`);
	const shown = await evaluate(async () => {
		const until = async (check) => { for (let attempt = 0; attempt < 500 && !check(); attempt += 1) await new Promise((resolve) => { setTimeout(resolve, 10); }); };
		await until(() => document.querySelector('.photo-row'));
		const row = document.querySelector('.photo-row');
		const hint = getComputedStyle(row.querySelector('.summary-lang'), '::after').content;
		document.querySelector('[data-workspace="config"]').click();
		await until(() => document.querySelector('.config-field'));
		return { hint, count: document.querySelector('#gallery-count').textContent, title: row.querySelector('.summary-title').textContent, form: document.querySelector('#config-form-title').textContent };
	});
	assert.deepEqual(shown, {
		hint: `" · ${messages['page.editHint']}"`, count: messages['count.photographs'].replace('{count}', 2),
		title: messages['gallery.noTitle'], form: messages['config.siteLabel'],
	});
});
