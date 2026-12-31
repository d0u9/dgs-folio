import test from 'node:test';
import { readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { publishes } from './section-routes.mjs';
import { homeLayoutNames } from './homepage.mjs';
import { resolveNavigation } from './navigation.mjs';

test('an omitted menu publishes every section in the original order', () => {
	assert.deepEqual(resolveNavigation({}).sections, ['projects', 'collection', 'writing', 'journal', 'about']);
});

test('only selected sections and their shared tags get routes', () => {
	const menu = resolveNavigation({ publish: ['writing', 'projects', 'about'] });
	assert.deepEqual(menu.sections, ['writing', 'projects', 'about']);
	assert.equal(publishes(menu, '[...lang]/collection/[id]/[photo].astro'), false);
	assert.equal(publishes(menu, '[...lang]/journal/tags/[tag].astro'), false);
	assert.equal(publishes(menu, '[...lang]/writing/index.astro'), true);
	assert.equal(publishes(menu, 'demos/[...file].ts'), true);
	assert.equal(publishes(menu, '[...lang]/projects/[project]/gallery/index.astro'), true);
	assert.equal(publishes(menu, '[...lang]/tags/[tag].astro'), true);
});

test('an empty menu leaves only shared infrastructure and the homepage', () => {
	const menu = resolveNavigation({ publish: [] });
	assert.equal(publishes(menu, '[...lang]/tags/index.astro'), false);
	assert.equal(publishes(menu, '[...lang]/about/index.astro'), false);
	assert.equal(publishes(menu, '[...lang]/index.astro'), true);
	assert.equal(publishes(menu, '[...lang]/404.astro'), true);
	assert.equal(publishes(menu, 'robots.txt.ts'), true);
});

test('every menu subset publishes exactly its own sections and shared tags', () => {
	const sections = resolveNavigation({}).sections;
	for (let mask = 0; mask < 2 ** sections.length; mask++) {
		const publish = sections.filter((_, index) => mask & (1 << index)).reverse();
		const menu = resolveNavigation({ publish });
		assert.deepEqual(menu.sections, publish);
		for (const section of sections) {
			assert.equal(publishes(menu, `[...lang]/${section}/index.astro`), publish.includes(section));
		}
		assert.equal(publishes(menu, '[...lang]/tags/index.astro'), publish.some((name) => ['writing', 'journal'].includes(name)));
	}
});

test('a blog home page with every article is the only list of them', () => {
	const publish = ['about', 'writing'];
	const menu = resolveNavigation({ publish, homepage: { layout: 'blog' } });
	assert.deepEqual([menu.sections, menu.listed, menu.published, menu.tagged], [['about'], ['about'], publish, ['writing']]);
	for (const file of ['[id]', 'archive', 'tags/index', 'tags/[tag]']) assert.equal(publishes(menu, `[...lang]/writing/${file}.astro`), true, file);
	assert.equal(publishes(menu, '[...lang]/writing/index.astro'), false);
	assert.equal(publishes(menu, '[...lang]/journal/[year].astro'), false);
	assert.ok(!menu.inactiveInputs().includes('./writing-files'));
	const latest = resolveNavigation({ publish, homepage: { layout: 'blog', blog: { recentWriting: 2 } } });
	assert.deepEqual([latest.sections, latest.listed, latest.published], [['about'], publish, publish]);
	assert.equal(publishes(latest, '[...lang]/writing/index.astro'), true);
});

test('changing the home page never changes what is published', () => {
	const publish = ['about', 'writing', 'journal'];
	for (const layout of homeLayoutNames) for (const blog of [undefined, {}, { recentWriting: 1 }]) {
		assert.deepEqual(resolveNavigation({ publish, homepage: { layout, blog } }).published, publish);
	}
});

test('the Editor offers and switches the published sections, those without a place in the menu included', () => {
	const menu = resolveNavigation({ publish: ['about', 'writing'], homepage: { layout: 'blog' } });
	assert.deepEqual(menu.choices().filter(({ enabled }) => enabled).map(({ section }) => section), ['about', 'writing']);
	assert.deepEqual(menu.toggle('journal', true), ['about', 'writing', 'journal']);
	assert.deepEqual(menu.toggle('about', false), ['writing']);
});

test('settings of another home page and of a closed section are not in use', () => {
	const menu = resolveNavigation({ publish: ['writing'], homepage: { layout: 'blog' } });
	assert.equal(menu.needed, 'writing');
	for (const path of [['homepage'], ['homepage', 'description'], ['homepage', 'blog', 'recentWriting'], ['sections'], ['sections', 'writing'], ['site', 'name'], ['sections', 'unknown']]) assert.equal(menu.uses(path), true, path.join('.'));
	for (const path of [['homepage', 'photography'], ['sections', 'journal', 'recentEntries']]) assert.equal(menu.uses(path), false, path.join('.'));
	assert.equal(resolveNavigation({}).uses(['homepage', 'blog']), false);
});

test('a home page that needs pages the server lacks waits for a restart', () => {
	const closed = resolveNavigation({ publish: ['about'] });
	const open = resolveNavigation({ publish: ['about', 'writing'] });
	const complete = resolveNavigation({ publish: ['about', 'writing'], homepage: { layout: 'blog' } });
	const latest = resolveNavigation({ publish: ['about', 'writing'], homepage: { layout: 'blog', blog: { recentWriting: 1 } } });
	assert.deepEqual(complete.preview(closed), { visible: ['about'], pending: ['writing'], restart: true });
	assert.equal(complete.during(closed).layout, 'photography');
	assert.deepEqual(complete.preview(open), { visible: ['about', 'writing'], pending: [], restart: true });
	assert.deepEqual([complete.during(open).layout, complete.during(open).sections], ['blog', ['about']]);
	assert.equal(latest.preview(open).restart, false);
	// The server that started with the complete list has no page for another one.
	for (const saved of [open, latest]) {
		const { sections, listed, published } = saved.during(complete);
		assert.deepEqual([sections, listed, published], [['about'], ['about'], ['about', 'writing']]);
	}
	assert.deepEqual(open.during(latest).sections, ['about', 'writing']);
});

test('each route belongs to a section or to named shared infrastructure', () => {
	const registered = resolveNavigation({}).sections;
	assert.deepEqual(readdirSync(new URL('./sections/', import.meta.url)).sort(), registered.map((name) => `${name}.ts`).sort());
	const pages = readdirSync(new URL('../pages/', import.meta.url), { recursive: true });
	const all = resolveNavigation({});
	const none = resolveNavigation({ publish: [] });
	const routes = pages.filter((file) => /\.(astro|ts)$/.test(file));
	assert.deepEqual(routes.filter((file) => !publishes(all, file)), []);
	assert.deepEqual(routes.filter((file) => publishes(none, file)).sort(), ['[...lang]/404.astro', '[...lang]/index.astro', 'robots.txt.ts']);
	assert.equal(publishes(all, '[...lang]/unknown/index.astro'), false);
	assert.equal(publishes(none, '[...lang]/writing/preview/[slug].astro'), false);
});

test('preview exposes only section IDs available to both the saved and running site', () => {
	const saved = resolveNavigation({ publish: ['projects', 'about'] });
	const running = resolveNavigation({ publish: ['writing', 'projects'] });
	assert.deepEqual(saved.preview(running), { visible: ['projects'], pending: ['about'], restart: true });
	assert.deepEqual(saved.preview(), { visible: ['projects', 'about'], pending: [], restart: false });
	assert.equal(saved.preview(resolveNavigation({ publish: ['about', 'projects'] })).restart, false);
});
