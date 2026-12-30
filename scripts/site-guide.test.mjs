import assert from 'node:assert/strict';
import test from 'node:test';
import { createCommands, siteGuide } from './site-guide.mjs';
import { readSource, repositoryFiles } from './source-rules.mjs';

// test/site.test.mjs runs the guide for real; these need no network and run with every `pnpm test`.
const scriptsOf = (file) => Object.keys(JSON.parse(readSource(file)).scripts);

test('the example brings what a site needs outside this repository', () => {
	const ignored = readSource('example/.gitignore').split('\n');
	for (const name of ['node_modules/', 'dist/', '.astro/', '.env', '.env.*', '!.env.example']) assert.ok(ignored.includes(name), name);
	const workspace = readSource('example/pnpm-workspace.yaml');
	for (const setting of [/^packages:\n {2}- \.$/m, /^ {2}esbuild: true$/m, /^ {2}sharp: true$/m]) assert.match(workspace, setting);
});

test('the owner of a site is given only commands of mise, and each one exists', () => {
	const tasks = [...readSource('example/mise.toml').matchAll(/^\[tasks\."?([\w:-]+)"?\]$/gm)].map(([, name]) => name);
	const guides = {
		// The one command that is typed on the page of the host.
		'README.md': siteGuide().replace('the build command is `pnpm build`', ''),
		// The last command there is for developers of the WeChat package.
		'doc/wechat-drafts.md': readSource('doc/wechat-drafts.md').replace('`pnpm test:wechat`', ''),
	};
	for (const file of ['doc/configuration.md', 'doc/content-publishing.md', ...repositoryFiles().filter((name) => /^example\/templates\/.*README\.md$/.test(name))]) guides[file] = readSource(file);
	assert.ok(Object.keys(guides).length >= 6);
	for (const [file, text] of Object.entries(guides)) {
		assert.doesNotMatch(text, /\b(?:pnpm|npm|npx|curl)\b|(?<!\.)\.\/scripts\//, file);
		assert.deepEqual([...text.matchAll(/mise run ([\w:-]+)/g)].map(([, name]) => name).filter((name) => !tasks.includes(name)), [], file);
	}
});

test('the shortcuts of mise run only commands that exist', () => {
	for (const directory of ['', 'example/']) {
		const known = [...scriptsOf(`${directory}package.json`), 'install', 'pkg', 'update', '--dir'];
		const called = [...readSource(`${directory}mise.toml`).matchAll(/\bpnpm ([\w:-]+)/g)].map(([, name]) => name);
		assert.ok(called.length >= 5);
		assert.deepEqual(called.filter((name) => !known.includes(name)), [], `${directory}mise.toml`);
	}
});

test('a site is created with three commands, and the guide leaves out what is for developers', () => {
	assert.equal(createCommands(), 'git clone --depth 1 -b example https://github.com/d0u9/dgs-folio.git my-site\ncd my-site\nmise run setup\n');
	assert.doesNotMatch(siteGuide(), /dev:site|`site\/`/);
	assert.ok(scriptsOf('package.json').includes('dev:site'));
});
