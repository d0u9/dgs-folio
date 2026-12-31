// Runs what README.md promises, with the framework as it is in this directory: someone creates a site and a
// host builds it, and a developer keeps that site in `site/`. Needs the network, so `pnpm test` leaves it out.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { createCommands } from '../scripts/site-guide.mjs';
import { repositoryFiles, root } from '../scripts/source-rules.mjs';

// What Cloudflare builds with unless a site says otherwise; the oldest pnpm the guide promises to work.
const hostPnpm = 'pnpm@9.10.0';

const person = { GIT_AUTHOR_NAME: 'Alice', GIT_AUTHOR_EMAIL: 'alice@example.com', GIT_COMMITTER_NAME: 'Alice', GIT_COMMITTER_EMAIL: 'alice@example.com' };
const { NODE_TEST_CONTEXT, ...inherited } = process.env;
const env = { ...inherited, ...person, GIT_CONFIG_GLOBAL: '/dev/null' };

/** Runs a command to its end and returns what it printed; a failure carries all of it. */
const run = async (cwd, command, ...args) => {
	const running = promisify(execFile)(command, args, { cwd, env, maxBuffer: 2 ** 26 });
	running.child.stdin.end();
	const { stdout } = await running.catch((error) => { throw new Error(`${command} ${args.join(' ')}\n${error.stdout}\n${error.stderr}`); });
	return stdout.trim();
};
const changes = (directory) => run(directory, 'git', 'status', '--porcelain', '--untracked-files=all');

const freePort = () => new Promise((resolve) => {
	const server = createServer().listen(0, () => { const { port } = server.address(); server.close(() => resolve(port)); });
});

/** The body of a page once `wanted` accepts it, or a failure after half a minute. */
const pageWith = async (url, wanted) => {
	let body = '';
	for (let attempt = 0; attempt < 60; attempt += 1) {
		body = await fetch(url).then((response) => (response.ok ? response.text() : ''), () => '');
		if (body && wanted(body)) return body;
		await sleep(500);
	}
	throw new Error(`${url} never showed what was expected: ${body.slice(0, 200)}`);
};

const temporary = realpathSync(mkdtempSync(path.join(tmpdir(), 'folio-site-')));
const framework = path.join(temporary, 'dgs-folio-master');
const archive = path.join(temporary, 'master.tar.gz');
const site = path.join(temporary, 'my-site');
test.after(() => rmSync(temporary, { recursive: true, force: true }));

test('the framework offers its example as a branch of its own', async () => {
	for (const file of repositoryFiles({ content: true })) {
		mkdirSync(path.dirname(path.join(framework, file)), { recursive: true });
		copyFileSync(path.join(root, file), path.join(framework, file));
	}
	await run(temporary, 'tar', '-czf', archive, 'dgs-folio-master');
	// The site takes the framework from the archive instead of GitHub. Its lockfile names it `../master.tar.gz`,
	// which has to exist for `site/` too.
	copyFileSync(archive, path.join(framework, 'master.tar.gz'));
	const tasks = path.join(framework, 'example/mise.toml');
	const [before, after, ...rest] = readFileSync(tasks, 'utf8').split('github:d0u9/dgs-folio#master');
	assert.ok(after && rest.length === 0);
	writeFileSync(tasks, `${before}file:${archive}${after}`);
	await run(framework, 'git', 'init', '--quiet');
	await run(framework, 'git', 'add', '.');
	await run(framework, 'git', 'commit', '--quiet', '-m', 'Framework');
	const [, renew] = readFileSync(path.join(root, '.github/workflows/example.yml'), 'utf8').match(/\$\((git subtree split .*)\)/);
	await run(framework, 'git', 'branch', 'example', await run(framework, 'sh', '-c', renew));
});

test('three commands create a site that belongs to its owner', async () => {
	await run(temporary, 'sh', '-ec', createCommands().replace('https://github.com/d0u9/dgs-folio.git', `file://${framework}`));
	assert.equal(await run(site, 'git', 'remote'), '');
	assert.equal(JSON.parse(readFileSync(path.join(site, 'package.json'), 'utf8')).name, 'my-site');
	assert.match(readFileSync(path.join(site, 'wrangler.jsonc'), 'utf8'), /"name": "my-site"/);
	await run(site, 'git', 'add', '.');
	await run(site, 'git', 'commit', '-m', 'My site');
	await run(site, 'mise', 'run', 'setup');
	assert.equal(await changes(site), '');
	const tracked = (await run(site, 'git', 'ls-files')).split('\n');
	for (const file of ['pnpm-lock.yaml', 'pnpm-workspace.yaml', '.gitignore', 'mise.toml', 'content/site.config.jsonc']) assert.ok(tracked.includes(file), file);
	assert.deepEqual(tracked.filter((file) => /^(?:node_modules|dist|\.astro|tools|packages|scripts|example)\/|^\.env$|^src\/(?!content\.config\.ts$)/.test(file)), []);
});

test('git leaves out the credentials of a site', async () => {
	writeFileSync(path.join(site, '.env'), 'WECHAT_APP_SECRET=invented\n');
	assert.equal(await changes(site), '');
});

test('the commands of the handbooks create content', async () => {
	await run(site, 'mise', 'run', 'new:journal', '260818-1735');
	await run(site, 'mise', 'run', 'new:writing', 'notes-on-printing', '260818-1805');
	await run(site, 'mise', 'run', 'new:writing', 'the-space', '260712-1200', 'photoessay');
	const created = await changes(site);
	for (const file of ['journal/2026/260818-1735', 'writing/260818-notes-on-printing', 'writing/260712-the-space']) assert.ok(created.includes(`content/${file}/index.md`), file);
	assert.match(readFileSync(path.join(site, 'content/writing/260712-the-space/index.md'), 'utf8'), /^layout: photoessay$/m);
	await run(site, 'git', 'add', '.');
	await run(site, 'git', 'commit', '-m', 'Add content');
});

test('the owner sees the finished site with one command', async (t) => {
	const address = `http://localhost:${await freePort()}`;
	const preview = spawn('mise', ['run', 'preview', '--port', new URL(address).port], { cwd: site, env, stdio: 'ignore', detached: true });
	// Astro moves the server to the background where a coding agent runs it, and then only Astro can stop it.
	t.after(async () => {
		await run(site, 'pnpm', 'astro', 'preview', 'stop').catch(() => {});
		if (preview.exitCode === null) process.kill(-preview.pid);
	});
	await pageWith(`${address}/zh/`, () => true);
	assert.equal((await fetch(`${address}/editor/`)).status, 404);
});

test('a host builds what was pushed, without the Editor', async () => {
	const host = path.join(temporary, 'host');
	await run(temporary, 'git', 'clone', '--quiet', site, host);
	await run(host, 'npx', '--yes', hostPnpm, 'install', '--frozen-lockfile');
	await run(host, 'npx', '--yes', hostPnpm, 'build');
	for (const page of ['index.html', 'zh/index.html', 'writing/index.html', 'sitemap-index.xml']) assert.ok(existsSync(path.join(host, 'dist', page)), page);
	assert.ok(!existsSync(path.join(host, 'dist/editor')));
	assert.equal(await changes(host), '');
});

test('a developer works on the framework with a site in site/', async (t) => {
	const inside = path.join(framework, 'site');
	await run(framework, 'git', 'clone', '--quiet', site, 'site');
	await run(framework, 'mise', 'run', 'setup');
	const linked = () => readlinkSync(path.join(inside, 'node_modules/dgs-folio')) === '../..';
	assert.ok(!linked());

	const address = `http://localhost:${await freePort()}`;
	t.after(() => run(inside, 'pnpm', 'astro', 'dev', 'stop').catch(() => {}));
	await run(framework, 'pnpm', 'dev:site', '--background', '--port', new URL(address).port);
	assert.ok(linked());
	await pageWith(`${address}/zh/`, () => true);
	await pageWith(`${address}/editor/`, () => true);
	const fonts = realpathSync(path.join(framework, 'node_modules/@fontsource-variable/manrope'));
	for (const file of [path.join(framework, 'src/styles/site.css'), path.join(fonts, 'files/manrope-latin-wght-normal.woff2')]) {
		assert.equal((await fetch(`${address}/@fs${file}`)).status, 200, file);
	}

	const texts = path.join(framework, 'src/locales/en.json');
	const label = JSON.parse(readFileSync(texts, 'utf8'))['home.featuredCollection'];
	await pageWith(address, (body) => body.includes(label));
	writeFileSync(texts, readFileSync(texts, 'utf8').replace(label, 'Changed in the framework'));
	await pageWith(address, (body) => body.includes('Changed in the framework'));
	writeFileSync(path.join(inside, 'content/note.txt'), 'x');
	assert.equal(await changes(framework), 'M src/locales/en.json');
	assert.equal(await changes(inside), '?? content/note.txt');

	await run(inside, 'pnpm', 'astro', 'dev', 'stop');
	await run(inside, 'pnpm', 'install', '--force');
	assert.ok(!linked(), 'The published framework is back');
});
