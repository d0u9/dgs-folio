import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { homeLayoutNames } from '../src/lib/homepage.mjs';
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
	for (const name of ['package.json', 'content', 'public']) {
		await cp(join(example, name), join(root, name), { recursive: true });
	}
	return root;
}

async function build(root, section, changes = {}) {
	const file = join(root, 'content/site.config.jsonc');
	const config = parseJsonc(await readFile(file, 'utf8'), file);
	await writeFile(file, JSON.stringify({ ...config, publish: [section], ...changes }));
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

// What each home page of the example leads with, and the entries that follow, in order.
const homePages = {
	photography: { lead: /<a class="stage"[^>]* href="\/collection\/encounters\/"[^>]*>\s*<img[^>]* fetchpriority="high"/, entries: ['/projects/mock-project/', '/journal/2026/#2026/260831-0830'] },
	blog: { lead: /<a class="entry-link"[^>]* href="\/writing\/toc-longform-test\/"/, entries: ['/projects/mock-project/', '/collection/encounters/', '/journal/2026/#2026/260831-0830', '/about/'] },
};

const unindexed = ['404.html', 'writing/archive/index.html', 'writing/style-guide/index.html', 'zh/404/index.html', 'zh/writing/archive/index.html', 'zh/writing/style-guide/index.html'];

/** Search engines are kept from these pages alone, and the sitemap names every other one. */
async function assertSitemapFollowsPages(dist) {
	const pages = (await readdir(dist, { recursive: true })).filter((name) => name.endsWith('.html') && !name.startsWith('demos/'));
	const sources = await Promise.all(pages.map((name) => readFile(join(dist, name), 'utf8')));
	const kept = pages.filter((name, index) => sources[index].includes('<meta name="robots" content="noindex, nofollow">'));
	assert.deepEqual(kept.sort(), unindexed);
	const sitemap = [...(await readFile(join(dist, 'sitemap-0.xml'), 'utf8')).matchAll(/<loc>([^<]+)<\/loc>/g)]
		.map(([, url]) => `${decodeURIComponent(new URL(url).pathname)}index.html`.slice(1));
	assert.deepEqual(sitemap.sort(), pages.filter((name) => !kept.includes(name)).sort());
}

test('every home page a site can choose shows its own content', async (t) => {
	assert.deepEqual(Object.keys(homePages), homeLayoutNames, 'Say what a new home page shows');
	for (const [layout, { lead, entries }] of Object.entries(homePages)) {
		const root = await fixture(t);
		await build(root, 'writing', { publish: ['projects', 'collection', 'writing', 'journal', 'about'], homepage: { layout } });
		const home = await readFile(join(root, 'dist/index.html'), 'utf8');
		const main = home.slice(home.indexOf('<main'), home.indexOf('</main>')).replaceAll(/ data-astro-cid-\w+/g, '');
		assert.match(main, lead, layout);
		const others = main.slice(main.lastIndexOf('<ul'));
		assert.deepEqual([...others.matchAll(/<a [^>]*href="([^"]+)"/g)].map(([, href]) => href), entries, layout);
		await assertSitemapFollowsPages(join(root, 'dist'));
	}
});

test('the blog home page lists the latest articles, then the other sections', async (t) => {
	const root = await fixture(t);
	await build(root, 'writing', { publish: ['about', 'writing'], homepage: { layout: 'blog', blog: { recentWriting: 2 } } });
	for (const prefix of ['', '/zh']) {
		const home = await readFile(join(root, 'dist', prefix, 'index.html'), 'utf8');
		const main = home.slice(home.indexOf('<main'), home.indexOf('</main>'));
		const articles = [...main.matchAll(/class="entry-link" href="([^"]+)"/g)].map(([, href]) => href);
		assert.deepEqual(articles, [`${prefix}/writing/toc-longform-test/`, `${prefix}/writing/editing-the-field-notes/`]);
		assert.ok(main.includes(`href="${prefix}/writing/"`));
		const menu = home.slice(home.indexOf('<header'), home.indexOf('</header>'));
		assert.ok(menu.includes(`href="${prefix}/about/"`));
		assert.ok(!menu.includes(`href="${prefix}/writing/"`), 'the home page is the way to the articles');
		await readFile(join(root, 'dist', prefix, 'writing/index.html'));
		assert.ok(main.includes(`href="${prefix}/about/"`));
		assert.ok(!main.includes('<img'));
	}
});

// Only what the site says itself: no job, and the name alone, unless the configuration has them.
test('the header and the author are what the site says', async (t) => {
	const { site } = parseJsonc(await readFile(join(example, 'content/site.config.jsonc'), 'utf8'), 'the example');
	const { jobTitle, logo, ...plain } = site;
	const cases = [
		[plain, { en: undefined, zh: undefined }, /^<span class="site-name-primary">Mock<\/span> *<span class="site-name-secondary">Photography<\/span>$/],
		[{ ...plain, jobTitle: { en: 'Engineer' }, logo: { src: '/logo.svg', position: 'after', showName: false } }, { en: 'Engineer', zh: undefined }, /^<img class="site-logo site-logo--after" src="\/logo\.svg" alt="">$/],
	];
	for (const [settings, jobs, name] of cases) {
		const root = await fixture(t);
		await build(root, 'about', { site: settings, homepage: {} });
		for (const [lang, prefix] of [['en', ''], ['zh', 'zh']]) {
			const page = await readFile(join(root, 'dist', prefix, 'about/index.html'), 'utf8');
			assert.match(page.match(/<a class="site-name"[^>]*>(.*?)<\/a>/s)[1].replaceAll(/\s+/g, ' ').trim(), name);
			const graph = JSON.parse(page.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)[1])['@graph'];
			assert.equal(graph.find((node) => node['@type'] === 'Person').jobTitle, jobs[lang]);
		}
	}
});

test('publishes the examples of an essay as they are, and none of a draft', async (t) => {
	const root = await fixture(t);
	const bundles = join(root, 'content/writing');
	const essay = join(bundles, '260829-markdown-demo');
	await mkdir(join(essay, 'demos/wave/images'));
	await writeFile(join(essay, 'demos/wave/images/raw.png'), 'not an image to be processed');
	await writeFile(join(essay, 'demos/wave/index.md'), 'Not an essay');
	const draft = join(bundles, '260101-unfinished');
	await cp(essay, draft, { recursive: true });
	const index = await readFile(join(draft, 'index.md'), 'utf8');
	await writeFile(join(draft, 'index.md'), index.replace('draft: false', 'draft: true').replace(/^urlSlug: .*$/m, 'urlSlug: auto'));
	await build(root, 'writing');
	const dist = join(root, 'dist');
	assert.deepEqual(await readdir(join(dist, 'demos')), ['markdown-demo']);
	for (const name of ['index.html', 'script.js', 'assets/dot.svg', 'images/raw.png']) {
		assert.deepEqual(await readFile(join(dist, 'demos/markdown-demo/wave', name)), await readFile(join(essay, 'demos/wave', name)), name);
	}
	for (const [prefix, lang] of [['', 'en'], ['zh', 'zh']]) {
		const page = await readFile(join(dist, prefix, 'writing/markdown-demo/index.html'), 'utf8');
		assert.match(page, new RegExp(`<iframe src="/demos/markdown-demo/wave/index\\.html\\?lang=${lang}"[^>]* sandbox="allow-scripts allow-forms"`));
	}
	assert.doesNotMatch(await readFile(join(dist, 'sitemap-0.xml'), 'utf8'), /demos/);
});

test('a blog home page that lists every article is the only list of them', async (t) => {
	const root = await fixture(t);
	await build(root, 'about', { publish: ['about', 'writing'], homepage: { layout: 'blog' } });
	const dist = join(root, 'dist');
	const outputs = await readdir(dist, { recursive: true });
	for (const prefix of ['', 'zh/']) {
		const home = await readFile(join(dist, prefix, 'index.html'), 'utf8');
		assert.equal(home.match(/class="entry-link"/g).length, 7);
		assert.ok(home.includes(`href="/${prefix}writing/archive/"`));
		for (const page of ['toc-longform-test', 'archive', 'tags']) assert.ok(outputs.includes(join(prefix, 'writing', page, 'index.html')), page);
		assert.ok(!outputs.includes(join(prefix, 'writing/index.html')));
		assert.ok((await readFile(join(dist, prefix, 'writing/toc-longform-test/index.html'), 'utf8')).includes(`class="page-toolbar-back" href="/${prefix}"`));
	}
	for (const name of outputs.filter((file) => /\.(?:html|xml)$/.test(file))) {
		assert.doesNotMatch(await readFile(join(dist, name), 'utf8'), /(?:["'>]|example\.com)(?:\/zh)?\/writing\/["'<]/, `${name} links to a page that does not exist`);
	}
});

test('a site without contacts or a Journal setting builds both pages, with every entry', async (t) => {
	const root = await fixture(t);
	const page = (name) => readFile(join(root, 'dist', name, 'index.html'), 'utf8');
	const entries = (html) => new Set(html.match(/\/journal\/\d{4}\/#[^"]+/g)).size;
	await build(root, 'journal', { publish: ['journal', 'about'], sections: { journal: { recentEntries: 1 } } });
	assert.match(await page('about'), /<span data-email-address/);
	assert.equal(entries(await page('journal')), 1);
	await build(root, 'journal', { publish: ['journal', 'about'], contact: undefined, sections: undefined });
	assert.doesNotMatch(await page('about'), /<span data-email-address/);
	assert.ok(entries(await page('journal')) > 1);
});

test('the build refuses an unknown home page', async (t) => {
	const root = await fixture(t);
	await assert.rejects(build(root, 'about', { homepage: { layout: 'magazine' } }), (error) => {
		assert.match(error.stderr, /homepage[.]layout must be one of photography, blog[.]\n.*mise run content:edit/);
		return true;
	});
});

test('the build refuses a blog home page without room for an article', async (t) => {
	const root = await fixture(t);
	await assert.rejects(build(root, 'writing', { homepage: { layout: 'blog', blog: { recentWriting: 0 } } }), (error) => {
		assert.match(error.stderr, /homepage[.]blog[.]recentWriting must be a whole number of at least 1/);
		return true;
	});
});

test('the build refuses a blog home page without articles', async (t) => {
	const root = await fixture(t);
	await assert.rejects(build(root, 'about', { homepage: { layout: 'blog' } }), ({ stderr }) => /publish must hold the section .*: writing/.test(stderr));
});

test('a section enabled after the start stays out of the site until a restart', async (t) => {
	const root = await fixture(t);
	// The configuration changes once Astro has its routes, as when the Editor saves it.
	await writeFile(join(root, 'astro.config.mjs'), `import { readFileSync, writeFileSync } from 'node:fs';
import folio from '../index.mjs';
const config = folio();
const file = 'content/site.config.jsonc';
writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), publish: ['about', 'writing'] }));
export default config;
`);
	await build(root, 'writing');
	const home = await readFile(join(root, 'dist/index.html'), 'utf8');
	assert.ok(home.includes('/writing/'));
	assert.ok(!home.includes('/about/'));
});

test('the photography home page keeps its order when one of its sections is closed', async (t) => {
	const pages = { collection: '/collection/encounters/', projects: '/projects/mock-project/', journal: '/journal/2026/#2026/260831-0830' };
	for (const closed of Object.keys(pages)) {
		const root = await fixture(t);
		await build(root, 'about', { publish: ['about', 'journal', 'writing', 'projects', 'collection'].filter((section) => section !== closed) });
		const [lead, ...others] = Object.keys(pages).filter((section) => section !== closed).map((section) => pages[section]);
		for (const prefix of ['', '/zh']) {
			const home = await readFile(join(root, 'dist', prefix, 'index.html'), 'utf8');
			const main = home.slice(home.indexOf('<main'), home.indexOf('</main>'));
			const links = [...main.matchAll(/<a class="(stage|entry)\b[^>]* href="([^"]+)"/g)].map(([, kind, href]) => [kind, href]);
			assert.deepEqual(links, [['stage', prefix + lead], ...others.map((href) => ['entry', prefix + href])], `${prefix}/ without ${closed}`);
		}
	}
});

test('the not-found page keeps its links whatever the order of the menu, without those of closed sections', async (t) => {
	for (const [publish, expected] of [
		[['about', 'journal', 'writing', 'collection', 'projects'], ['/', '/collection/', '/writing/', '/journal/']],
		[['about', 'journal', 'writing', 'projects'], ['/', '/writing/', '/journal/']],
	]) {
		const root = await fixture(t);
		await build(root, 'about', { publish });
		for (const [file, prefix] of [['404.html', ''], ['zh/404/index.html', '/zh']]) {
			const page = await readFile(join(root, 'dist', file), 'utf8');
			const links = page.match(/<p class="links"[^>]*>([\s\S]*?)<\/p>/)[1];
			assert.deepEqual([...links.matchAll(/href="([^"]+)"/g)].map(([, href]) => href), expected.map((href) => prefix + href), file);
		}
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
