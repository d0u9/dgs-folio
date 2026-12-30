import assert from 'node:assert/strict';
import test from 'node:test';
import {
	canChangeFiles, canStartProcesses, foreignFiles, importedBy, isScript, isTest, longFunctions, readSource, repositoryFiles,
} from '../../../scripts/source-rules.mjs';

// The Editor's code and the handbooks. scripts/source-rules.test.mjs checks the rest.
const files = repositoryFiles().filter((file) => /^(?:tools|doc)\//.test(file));
const code = files.filter((file) => isScript(file) && !isTest(file));

test('changes files only through the file store, and only git.mjs starts processes', () => {
	assert.deepEqual(code.filter((file) => canChangeFiles(readSource(file))), []);
	assert.deepEqual(code.filter((file) => canStartProcesses(readSource(file))), ['tools/gallery-editor/git.mjs']);
});

test('takes from the website only its shared rules, and WeChat only when it is asked for', () => {
	const adapter = 'scripts/wechat-draft.mjs';
	const outside = code.flatMap((file) => importedBy(file)
		.filter((name) => !/^(?:tools\/|node:|src\/lib\/[\w-]+\.mjs$|jsonc-parser$)/.test(name))
		.map((name) => `${file}: ${name}`));
	assert.deepEqual(outside, [`tools/gallery-editor/wechat-routes.mjs: ${adapter}`]);
	assert.match(readSource('tools/gallery-editor/wechat-routes.mjs'), /await import\('[./]*scripts\/wechat-draft\.mjs'\)/);
});

test('keeps no state at the top of a module', () => {
	const modules = files.filter((file) => /^tools\/gallery-editor\/(?:page\/.*|[\w-]+)\.m?js$/.test(file));
	assert.ok(modules.length > 40);
	assert.deepEqual(modules.filter((file) => /^(?:export )?(?:let|var)\b/m.test(readSource(file))), [], 'State belongs in the value that a constructor or a handler builds');
});

test('keeps functions within 60 lines', () => {
	const scripts = files.filter(isScript);
	assert.ok(scripts.includes('tools/gallery-editor/app.js'));
	assert.deepEqual(scripts.flatMap((file) => longFunctions(readSource(file), 60).map((found) => `${file} ${found}`)), []);
});

test('keeps text in English outside the locale catalog', () => {
	assert.deepEqual(foreignFiles(files), {}, 'New text goes in locales/zh.json');
});
