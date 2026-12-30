import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { isScript, isTest, readSource, repositoryFiles } from './source-rules.mjs';

// The output modules and the log modules: the only code that writes to the terminal or the console.
const owners = ['scripts/output.mjs', 'packages/wechat-publisher/src/output.mjs', 'tools/gallery-editor/log.mjs'];
// Any use of `console` counts, handing it on included; only the end of a sentence does not.
const direct = new RegExp([
	/\bconsole\b(?!\.\s)/,
	/\bprocess\s*\??\.\s*std(?:out|err)\b/,
	/\bstd(?:out|err)\b[^;]*?(?:=\s*process\b|from\s*['"](?:node:)?process['"])/,
	/>\s*&\s*2/,
	/\/dev\/std(?:out|err)/,
].map(({ source }) => source).join('|'));

const isCode = (file) => !isTest(file) && (isScript(file) || file.endsWith('.sh') || (!path.extname(file) && readSource(file).startsWith('#!')));

test('recognises a direct write', () => {
	for (const line of [
		'console.log(1)', 'console?.warn(1)', "console['log'](1)", 'run().catch(console.error)', 'const { log } = console;',
		'process.stderr.write(1)', 'const { stderr } = process;', "import { stdout } from 'node:process';",
		'printf x >&2', 'echo x > /dev/stderr',
	]) assert.match(line, direct);
	assert.doesNotMatch("const { stdout } = await git('status');\nimport process from 'node:process';", direct);
	assert.doesNotMatch('a human decision in the WeChat console.\n\nEXIT STATUS', direct);
});

test('only the output and log modules write to the terminal or the console', () => {
	const files = repositoryFiles().filter(isCode);
	for (const file of ['scripts/output.mjs', 'scripts/new-writing', 'src/pages/[...lang]/about/index.astro']) assert.ok(files.includes(file), `${file} was not checked`);
	const offenders = files.filter((file) => !owners.includes(file) && direct.test(readSource(file)));
	assert.deepEqual(offenders, [], 'Print results through the output module and diagnostics through the log module');
});
