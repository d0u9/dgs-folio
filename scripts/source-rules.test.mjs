import assert from 'node:assert/strict';
import test from 'node:test';
import {
	canChangeFiles, canStartProcesses, foreignFiles, importedBy, importsOf, isImage, isScript, isTest, longFunctions, readSource, repositoryFiles,
} from './source-rules.mjs';

// The Editor checks its own files, in tools/gallery-editor/test/owners.test.mjs. doc/ belongs to it.
const files = repositoryFiles().filter((file) => !/^(?:tools|doc)\//.test(file));
const scripts = files.filter(isScript);
const code = scripts.filter((file) => !isTest(file));
const publicPackage = 'packages/wechat-publisher';

test('finds a long function however it is written', () => {
	const body = '\tstep();\n'.repeat(3);
	const inner = body.replaceAll('\t', '\t\t');
	for (const source of [
		`const a = () => {\n${body}};`, `const a = () => { // why\n${body}};`, `const a = (): string => {\n${body}};`,
		`function a(): void {\n${body}}`, `function* a() {\n${body}}`, `function a(\n\tb: string,\n): void {\n${body}}`,
		`export const a = async ({\n\tb,\n}) => {\n${body}};`, `run(\n\tb,\n) {\n${body}}`,
		`\tstatic a(b) {\n${inner}\t}`, `\ta(b: string): Promise<void> {\n${inner}\t}`, `\tasync *a() {\n${inner}\t}`,
		`const a = (b) => run(\n${body});`, `const a = () =>\n${body}\tlast();`, `const a = () => list\n${body}\t.last();`,
		`run('x', async (t) => {\n${body}});`, `const a = () => {\n\tconst b = \`\n}\n\`;\n${body}};`,
	]) assert.equal(longFunctions(source, 4).length, 1, source);
	assert.deepEqual(longFunctions(`const a = () => {\n${body}};`, 5), []);
	assert.deepEqual(longFunctions(`const a = () => /[\`]/.test(b);\n${'step();\n'.repeat(9)}`, 4), []);
	for (const source of [`if (a) {\n${body}}`, `const b = {\n${body}};`, `class A {\n${body}}`, `for (const a of b) {\n${body}}`]) assert.deepEqual(longFunctions(source, 4), [], source);
});

test('finds what a file imports, and whether it can change files', () => {
	assert.deepEqual(importsOf("import a from 'a';\nimport {\n\tb,\n} from \"b\";\nimport 'c';\nexport * from 'd';\nawait import('e');\nconst from = 'f';\nrequire(`g`);"), ['a', 'b', 'c', 'd', 'e', 'g']);
	for (const source of ["import { readFile, writeFile } from 'node:fs/promises';", "import fs, { readFile } from 'fs';", "import * as fs from 'node:fs';", "const { rm } = await import('node:fs/promises');", "require('fs').rmSync(a);"]) assert.ok(canChangeFiles(source), source);
	assert.ok(!canChangeFiles("import { existsSync } from 'node:fs';\nimport {\n\treadFile,\n\tstat,\n} from 'node:fs/promises';"));
});

test('keeps functions within 60 lines', () => {
	assert.ok(scripts.includes('src/pages/[...lang]/index.astro'));
	assert.deepEqual(scripts.flatMap((file) => longFunctions(readSource(file), 60).map((found) => `${file} ${found}`)), []);
});

test('keeps text in English outside the locale catalogs', () => {
	assert.deepEqual(foreignFiles(files), {}, 'New text goes in a locale catalog');
});

const importers = (matches) => code.filter((file) => importedBy(file).some((name) => matches(name, file)));

test('keeps the website, the tools and the WeChat package apart', () => {
	assert.deepEqual(importers((name, file) => file.startsWith('src/') && /^(?:tools|scripts|packages)\/|wechat-publisher/.test(name)), []);
	assert.deepEqual(importers((name) => /wechat-publisher|^packages\//.test(name)).filter((file) => !file.startsWith('packages/')), ['scripts/wechat-draft.mjs']);
	assert.deepEqual(importers((name) => name === 'scripts/wechat-draft.mjs'), []);
	// The launcher of the Editor.
	assert.deepEqual(importers((name, file) => file.startsWith('scripts/') && name.startsWith('tools/')), ['scripts/gallery-editor.mjs']);
	assert.deepEqual(importers((name) => name === 'src/lib/file-store.mjs'), ['scripts/new-content.mjs', 'scripts/wechat-draft.mjs'], 'The website changes no files');
	assert.deepEqual(importers((name, file) => file.startsWith('packages/') && /^(?:src|scripts|tools|content)\//.test(name)), []);
	assert.deepEqual(importsOf(readSource(`${publicPackage}/src/converter.mjs`)), []);
});

test("only the schema says where the site's configuration is", () => {
	// Vite needs the path written out in the import, and the Editor's page shows the name of the file.
	const named = repositoryFiles().filter((file) => isScript(file) && !isTest(file) && !/\/test\//.test(file))
		.filter((file) => /([\x22\x27\x60])[^\x22\x27\x60\s]*site\.config\.jsonc(?:\?raw)?\1/.test(readSource(file)));
	assert.deepEqual(named.sort(), ['src/lib/site-config.ts', 'src/lib/site-schema.mjs', 'tools/gallery-editor/page/config-workspace.js']);
});

test('changes files and starts processes only where that is owned', () => {
	const helpers = ['scripts/source-rules.mjs', 'scripts/test-chrome.mjs'];
	const owned = code.filter((file) => !helpers.includes(file));
	assert.deepEqual(owned.filter((file) => canChangeFiles(readSource(file))), ['scripts/optimize-dist.mjs', 'src/lib/file-store.mjs']);
	assert.deepEqual(owned.filter((file) => canStartProcesses(readSource(file))), []);
});

// Matched by form: a list of the real values would be the leak it looks for.
const privateForms = [/\/users\/\w/i, /\/home\/\w/i, /-----BEGIN [A-Z ]*PRIVATE KEY/, /\b(?:gh[pousr]_|github_pat_|sk-|AKIA|xox[abprs]-)\w{12,}/];
const addresses = (source) => (source.match(/\b[\w.+-]+@[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z]{2,}\b/gi) ?? [])
	.filter((address) => !/@(?:[\w-]+\.)*(?:example\.(?:com|net|org)|test|github\.com)$/i.test(address) && address !== 'a@b.com');
const looksPrivate = (source) => privateForms.some((form) => form.test(source)) || addresses(source).length > 0;

test('holds nothing private', () => {
	for (const source of ['/Us' + 'ers/alice/x', '/ho' + 'me/bob', 'alice@mail' + '.invented.io', `gh${'p_'}${'a'.repeat(36)}`]) assert.ok(looksPrivate(source), source);
	for (const source of ['alice@example.com', 'git@github.com:OWNER/x.git', "import '@astrojs/sitemap@3.7.3'"]) assert.ok(!looksPrivate(source), source);
	const all = repositoryFiles({ content: true }).filter((file) => !isImage(file) && file !== 'pnpm-lock.yaml');
	assert.ok(all.includes('example/content/site.config.jsonc'));
	assert.deepEqual(all.filter((file) => looksPrivate(readSource(file))), []);
});

test('ignores the site a developer keeps here', () => {
	assert.ok(readSource('.gitignore').split('\n').includes('/site/'));
});

test('the WeChat package names no caller', () => {
	const published = files.filter((file) => file.startsWith(`${publicPackage}/`) && !isImage(file));
	assert.ok(published.includes(`${publicPackage}/README.md`));
	assert.deepEqual(published.filter((file) => /gallery-editor|dgs-folio/i.test(readSource(file))), []);
});

test('AGENTS.md names only guards that exist, and CLAUDE.md only imports it', () => {
	const named = [...new Set(readSource('AGENTS.md').match(/[\w./-]+\.test\.mjs/g))];
	assert.ok(named.length > 0);
	const all = repositoryFiles();
	assert.deepEqual(named.filter((file) => !all.includes(file)), []);
	// A symbolic link is not among them.
	assert.ok(all.includes('CLAUDE.md'));
	assert.equal(readSource('CLAUDE.md'), '@AGENTS.md\n');
});

const exportsName = (source, name) => new RegExp(`^export (?:async )?(?:const|function|class) ${name}\\b`, 'm').test(source);

/** The owners a table names that do not exist: a file, or a name that the file does not declare with `export`. */
const missingOwners = (table, exists, read) => table.split('\n')
	.filter((line) => line.startsWith('| ') && !/^\| (?:To|---) \|/.test(line))
	.flatMap((line) => {
		const cell = [...line.split(' | ')[1].matchAll(/`([^`]+)`/g)].map(([, name]) => name);
		if (!cell[0]?.includes('/')) return [line];
		let file;
		return cell.filter((name) => {
			if (!name.includes('/')) return !exportsName(read(file), name);
			file = name;
			return !exists(file);
		});
	});

test('the ownership table names only owners that exist', () => {
	const row = (owner) => missingOwners(`| To | Use | Not |\n| --- | --- | --- |\n| do | ${owner} | x |`, (file) => file === 'a/b.mjs', () => 'export const known = (hidden) => hidden;');
	assert.deepEqual(row('`a/b.mjs` `known`'), []);
	assert.deepEqual(row('`a/b.mjs` `hidden`'), ['hidden']);
	assert.deepEqual(row('`a/c.mjs`'), ['a/c.mjs']);
	assert.equal(row('nothing').length, 1);
	const all = repositoryFiles();
	const table = readSource('doc/ownership.md');
	assert.ok(table.includes('`src/lib/images.ts`'));
	assert.deepEqual(missingOwners(table, (file) => all.includes(file), (file) => (all.includes(file) ? readSource(file) : '')), []);
});
