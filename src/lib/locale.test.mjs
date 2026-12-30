import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { localeTag, textsFor } from './locale.mjs';
import { provenanceValues } from './provenance.mjs';

const sourceDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = async (name) => JSON.parse(await readFile(path.join(sourceDirectory, 'locales', `${name}.json`), 'utf8'));
const han = /\p{Script=Han}/u;

// Texts the site shows in one language on both versions of a page: a brand that is written in Chinese.
// The list only shrinks.
const chineseOnly = ['about.xiaohongshu'];

test('fills in values and picks the plural form', () => {
	const [en, zh] = [textsFor('en'), textsFor('zh')];
	assert.deepEqual([0, 1, 2].map((count) => en('count.writings', { count })), ['0 writings', '1 writing', '2 writings']);
	assert.deepEqual([1, 2].map((count) => zh('count.writings', { count })), ['1 篇文章', '2 篇文章']);
	assert.equal(en('tag.description', { tag: '$& {tag}' }), 'Content tagged “$& {tag}”');
	assert.deepEqual([localeTag('en'), localeTag('zh')], ['en-AU', 'zh-CN']);
	assert.throws(() => en('missing'), /No text "missing" in the en catalog/);
	assert.throws(() => en('count.writings'), /needs a value for \{count\}/);
});

test('both catalogs hold the same texts, each in its own language', async () => {
	const [en, zh] = [await catalog('en'), await catalog('zh')];
	const without = (one, other) => Object.keys(one).filter((key) => !Object.hasOwn(other, key)).sort();
	assert.deepEqual(without(en, zh), []);
	assert.deepEqual(without(zh, en), chineseOnly);
	const placeholders = (message) => [...new Set(JSON.stringify(message).match(/\{\w+\}/g))].sort();
	for (const key of Object.keys(en).filter((name) => Object.hasOwn(zh, name))) assert.deepEqual(placeholders(en[key]), placeholders(zh[key]), key);
	for (const name of ['en', 'style-guide.en']) assert.doesNotMatch(JSON.stringify(await catalog(name)), han, name);
	const shape = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value).map(([key, inner]) => [key, shape(inner)]) : typeof value);
	assert.deepEqual(shape(await catalog('style-guide.en')), shape(await catalog('style-guide.zh')));
});

const files = (await readdir(sourceDirectory, { recursive: true })).filter((name) => /\.(?:astro|ts|mjs)$/.test(name) && !name.endsWith('.test.mjs'));
const sources = new Map(await Promise.all(files.map(async (name) => [name, await readFile(path.join(sourceDirectory, name), 'utf8')])));

const string = /(?:'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)/.source;
// `'zh'` and `'/zh'` are a language and an address, not a text.
const choice = new RegExp([
	`(?:isChinese|[!=]==\\s*['"](?:zh|en)['"])\\s*\\)?\\s*(?:\\?\\s*(?!(['"])/?(?:zh|en)?\\1)${string}\\s*:\\s*${string}|&&\\s*${string})`,
	`\\{\\s*(?:en|zh):\\s*${string}\\s*,\\s*(?:en|zh):\\s*${string}`,
].join('|'));

/** The words written straight into the markup of a component. `:::` starts the name of a block. */
const wordsInMarkup = (source) => {
	const markup = source.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/<(style|script)\b[\s\S]*?<\/\1>|\{\/\*[\s\S]*?\*\/\}|&#?\w+;/g, '');
	const texts = [...markup.matchAll(/>([^<>{}=&;[\]]*)(?=[<{])/g), ...markup.matchAll(/\s(?:aria-label|title|alt|label|placeholder|description)=["']([^"']*)/g)];
	return texts.map(([, text]) => text.trim()).filter((text) => /\p{L}{2}/u.test(text) && !text.startsWith(':::'));
};

test('recognises a text written into a page', () => {
	for (const line of [
		"isChinese ? '日记' : 'Journal'", `lang === 'zh' ? "It's" : 'It is'`, "lang !== 'zh' ? 'Journal' : 'Diary'", '(lang === "en") ? `a ${b}` : `c`',
		"{ en: 'Journal', zh: 'Diary' }[lang]", "isChinese && 'Journal'",
	]) assert.match(line, choice);
	for (const line of ["isChinese ? 'zh' : 'en'", "lang === 'zh' ? '/zh' : ''", "isChinese ? 'page' : undefined", 'isChinese ? a.zhTitle : a.title']) assert.doesNotMatch(line, choice);
	assert.deepEqual(wordsInMarkup("---\nconst a = '<p>No</p>';\n---\n<p title=\"One\">Two {a > 0 && <b>{t('x')}</b>}</p><i>&larr;</i><style>p > a { top: 0 }</style>").sort(), ['One', 'Two']);
});

test('every page exists in both languages, in the language it is asked for', () => {
	const pages = [...sources].filter(([name]) => name.startsWith(`pages${path.sep}`) && name.endsWith('.astro'));
	assert.ok(pages.length > 15);
	for (const [name, source] of pages) {
		assert.ok(name.startsWith(path.join('pages', '[...lang]') + path.sep), `${name}: put it below [...lang]/`);
		assert.match(source, /^export const getStaticPaths = inBothLanguages\(/m, `${name}: use inBothLanguages`);
		assert.doesNotMatch(source, /\shref="\/(?!\/)|\blang="(?:en|zh)"/, `${name}: links or renders in one language only`);
	}
});

test('pages look every text up, and use every text', async () => {
	const written = [...sources].flatMap(([name, source]) => [
		...(choice.test(source) ? [`${name}: ${source.match(choice)[0]}`] : []),
		...(name.endsWith('.astro') ? wordsInMarkup(source).map((words) => `${name}: ${words}`) : []),
	]);
	assert.deepEqual(written, [], 'Put the text in src/locales/ and look it up with textsFor');
	const all = [...sources.values()].join('\n');
	const keys = Object.keys({ ...await catalog('en'), ...await catalog('zh') });
	const notes = provenanceValues.filter((value) => value !== 'original').map((value) => `provenance.${value}`);
	assert.deepEqual(keys.filter((key) => key.startsWith('provenance.')).sort(), notes.sort());
	assert.deepEqual(keys.filter((key) => !notes.includes(key) && !all.includes(`'${key}'`)), []);
});

test('no component falls back to a language, so a forgotten one stops the build', () => {
	for (const [name, source] of sources) if (name.endsWith('.astro')) {
		assert.doesNotMatch(source, /\blang\s*=\s*[^,;{}]*\}?[^;]*= Astro\.props|^\s*lang\?:/m, name);
	}
});
