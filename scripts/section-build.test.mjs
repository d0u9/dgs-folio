import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseJsonc } from '../src/lib/jsonc.mjs';

const example = fileURLToPath(new URL('../example/', import.meta.url));
const run = promisify(execFile);

async function journalExample(root) {
	const folder = join(root, 'content/journal/2099/990201-1200');
	await mkdir(folder, { recursive: true });
	await writeFile(join(folder, 'index.md'), '---\ndate: 2099-02-01T12:00:00+00:00\ntags: []\nimages: auto\nlink: none\n---\n');
	for (const name of ['en.md', 'zh.md']) {
		await writeFile(join(folder, name), '# A note\n\n> A nested paragraph.\n\n<p class="lead">One &amp; <a href="#two">two</a> with <em>three</em>.</p>\n\nThis paragraph must stay out.');
	}
}

async function fixture(t) {
	const framework = await realpath(await mkdtemp(join(tmpdir(), 'folio-sections-')));
	const root = join(framework, 'example');
	t.after(() => rm(framework, { recursive: true, force: true }));
	await mkdir(root);
	await symlink(join(example, 'node_modules'), join(root, 'node_modules'));
	await symlink(join(example, '../node_modules'), join(framework, 'node_modules'));
	for (const name of ['index.mjs', 'src', 'tools/gallery-editor']) {
		await cp(join(example, '..', name), join(framework, name), { recursive: true });
	}
	await writeFile(join(root, 'astro.config.mjs'), "import folio from '../index.mjs';\nexport default folio();\n");
	await mkdir(join(root, 'src'));
	await writeFile(join(root, 'src/content.config.ts'), "export { collections } from '../../src/content.config.ts';\n");
	for (const name of ['package.json', 'content']) {
		await cp(join(example, name), join(root, name), { recursive: true });
	}
	return root;
}

async function build(root, section, changes = {}) {
	const file = join(root, 'content/site.config.jsonc');
	const config = parseJsonc(await readFile(file, 'utf8'), file);
	await writeFile(file, JSON.stringify({ ...config, navigation: [section], ...changes }));
	const cli = join(root, 'node_modules/astro/bin/astro.mjs');
	await run(process.execPath, [cli, 'build'], { cwd: root });
}

for (const [closed, kept] of [['journal', 'writing'], ['writing', 'journal']]) {
	test(`a broken ${closed} translation cannot enter a ${kept} build`, async (t) => {
		const root = await fixture(t);
		if (kept === 'journal') await journalExample(root);
		// The homepage knows how to load projects and About, but neither owns any input in this build.
		await writeFile(join(root, 'content/about/about.en.json'), '{');
		const collection = join(root, 'content/collection/unfinished');
		await mkdir(collection);
		await writeFile(join(collection, 'index.md'), '---\ntitle: [unfinished\n---\n');
		await writeFile(join(collection, 'gallery.jsonc'), '{');
		const volume = join(root, 'content/projects/broken/volumes/one');
		await mkdir(volume, { recursive: true });
		await writeFile(join(volume, 'book.en.json'), '{');
		const bundle = join(root, 'content', closed, 'unfinished');
		await mkdir(bundle);
		await writeFile(join(bundle, 'en.md'), '---\ntitle: [unfinished\n---\n');
		await build(root, kept);
		const dist = join(root, 'dist');
		const outputs = await readdir(dist, { recursive: true });
		const excluded = ['projects', 'collection', 'about', closed];
		for (const name of outputs) {
			assert.ok(!name.split('/').some((part) => excluded.includes(part)), name);
			if (!/\.(html|xml|json|js|css)$/.test(name)) continue;
			const source = await readFile(join(dist, name), 'utf8');
			for (const section of excluded) assert.ok(!source.includes(`/${section}/`), `${name} links to ${section}`);
		}
		for (const prefix of ['', 'zh']) {
			const home = await readFile(join(root, 'dist', prefix, 'index.html'), 'utf8');
			assert.ok(home.includes(`/${kept}/`));
			assert.ok(!home.includes(`/${closed}/`));
			if (kept === 'journal') {
				assert.match(home, /One &amp; two with three[.]/);
				assert.doesNotMatch(home, /This paragraph must stay out/);
			}
		}
	});
}

test('the not-found page keeps its links whatever the menu holds', async (t) => {
	const root = await fixture(t);
	await build(root, 'about', { navigation: ['about', 'journal', 'writing', 'projects'] });
	for (const [file, prefix] of [['404.html', ''], ['zh/404/index.html', '/zh']]) {
		const page = await readFile(join(root, 'dist', file), 'utf8');
		const links = page.match(/<p class="links"[^>]*>([\s\S]*?)<\/p>/)[1];
		assert.deepEqual([...links.matchAll(/href="([^"]+)"/g)].map(([, href]) => href), ['/', '/writing/', '/journal/'].map((href) => prefix + href), file);
	}
});

for (const [method, result] of [['feature', '{ href: "/about/", label: "Intro", title: 42 }'], ['links', '[{ href: 42, label: "Intro" }]']]) {
	test(`the build refuses invalid ${method} results from a registered section`, async (t) => {
		const root = await fixture(t);
		const module = join(root, '../src/lib/sections/about.ts');
		const source = await readFile(module, 'utf8');
		const original = source.replace(`function ${method}(`, `function original(`);
		await writeFile(module, original + `\nexport function ${method}() { return ${result}; }\n`);
		await assert.rejects(build(root, 'about'), (error) => {
			assert.match(error.stderr, new RegExp(`Invalid about[.]${method}`));
			return true;
		});
	});
}
