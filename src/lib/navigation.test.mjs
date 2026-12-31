import test from 'node:test';
import { readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { publishes } from './section-routes.mjs';
import { resolveNavigation } from './navigation.mjs';

test('an omitted menu publishes every section in the original order', () => {
	assert.deepEqual(resolveNavigation({}).sections, ['projects', 'collection', 'writing', 'journal', 'about']);
});

test('only selected sections and their shared tags get routes', () => {
	const menu = resolveNavigation({ navigation: ['writing', 'projects', 'about'] });
	assert.deepEqual(menu.sections, ['writing', 'projects', 'about']);
	assert.equal(publishes(menu, '[...lang]/collection/[id]/[photo].astro'), false);
	assert.equal(publishes(menu, '[...lang]/journal/tags/[tag].astro'), false);
	assert.equal(publishes(menu, '[...lang]/writing/index.astro'), true);
	assert.equal(publishes(menu, 'demos/[...file].ts'), true);
	assert.equal(publishes(menu, '[...lang]/projects/[project]/gallery/index.astro'), true);
	assert.equal(publishes(menu, '[...lang]/tags/[tag].astro'), true);
});

test('an empty menu leaves only shared infrastructure and the homepage', () => {
	const menu = resolveNavigation({ navigation: [] });
	assert.equal(publishes(menu, '[...lang]/tags/index.astro'), false);
	assert.equal(publishes(menu, '[...lang]/about/index.astro'), false);
	assert.equal(publishes(menu, '[...lang]/index.astro'), true);
	assert.equal(publishes(menu, '[...lang]/404.astro'), true);
	assert.equal(publishes(menu, 'robots.txt.ts'), true);
});

test('every menu subset publishes exactly its own sections and shared tags', () => {
	const sections = resolveNavigation({}).sections;
	for (let mask = 0; mask < 2 ** sections.length; mask++) {
		const navigation = sections.filter((_, index) => mask & (1 << index)).reverse();
		const menu = resolveNavigation({ navigation });
		assert.deepEqual(menu.sections, navigation);
		for (const section of sections) {
			assert.equal(publishes(menu, `[...lang]/${section}/index.astro`), navigation.includes(section));
		}
		assert.equal(publishes(menu, '[...lang]/tags/index.astro'), navigation.some((name) => ['writing', 'journal'].includes(name)));
	}
});

test('a misspelled, repeated or malformed section list fails the build', () => {
	for (const navigation of [[['about']], ['unknown'], ['about', 'about'], 'writing', null]) {
		assert.throws(() => resolveNavigation({ navigation }), /navigation/);
	}
});

test('the blog home page publishes the articles without a listing page or a menu entry', () => {
	const homepage = { layout: 'blog' };
	const menu = resolveNavigation({ navigation: ['about'], homepage });
	assert.deepEqual([menu.sections, menu.published, menu.tagged], [['about'], ['about', 'writing'], ['writing']]);
	for (const file of ['[id]', 'archive', 'tags/index', 'tags/[tag]']) assert.equal(publishes(menu, `[...lang]/writing/${file}.astro`), true, file);
	assert.equal(publishes(menu, '[...lang]/writing/index.astro'), false);
	assert.equal(publishes(menu, '[...lang]/journal/[year].astro'), false);
	assert.ok(!menu.inactiveInputs().includes('./writing-files'));
	const both = resolveNavigation({ navigation: ['writing', 'about'], homepage });
	assert.deepEqual(both.published, ['writing', 'about']);
	assert.equal(publishes(both, '[...lang]/writing/index.astro'), true);
	for (const layout of ['magazine', '', null, 1]) assert.throws(() => resolveNavigation({ homepage: { layout } }), /homepage[.]layout/);
});

test('a home page that needs sections the server lacks waits for a restart', () => {
	const blog = resolveNavigation({ navigation: ['about'], homepage: { layout: 'blog' } });
	const closed = resolveNavigation({ navigation: ['about'] });
	const open = resolveNavigation({ navigation: ['about', 'writing'] });
	assert.deepEqual(blog.preview(closed), { visible: ['about'], pending: ['writing'], restart: true });
	assert.equal(blog.during(closed).layout, 'photography');
	assert.deepEqual(blog.preview(open), { visible: ['about', 'writing'], pending: [], restart: true });
	assert.deepEqual([blog.during(open).layout, blog.during(open).sections], ['blog', ['about']]);
	assert.equal(resolveNavigation({ navigation: ['about', 'writing'], homepage: { layout: 'blog' } }).preview(open).restart, false);
	assert.deepEqual(open.during(blog).sections, ['about']);
});

test('each route belongs to a section or to named shared infrastructure', () => {
	const registered = resolveNavigation({}).sections;
	assert.deepEqual(readdirSync(new URL('./sections/', import.meta.url)).sort(), registered.map((name) => `${name}.ts`).sort());
	const pages = readdirSync(new URL('../pages/', import.meta.url), { recursive: true });
	const all = resolveNavigation({});
	const none = resolveNavigation({ navigation: [] });
	const routes = pages.filter((file) => /\.(astro|ts)$/.test(file));
	assert.deepEqual(routes.filter((file) => !publishes(all, file)), []);
	assert.deepEqual(routes.filter((file) => publishes(none, file)).sort(), ['[...lang]/404.astro', '[...lang]/index.astro', 'robots.txt.ts']);
	assert.equal(publishes(all, '[...lang]/unknown/index.astro'), false);
	assert.equal(publishes(none, '[...lang]/writing/preview/[slug].astro'), false);
});

test('preview exposes only section IDs available to both the saved and running site', () => {
	const saved = resolveNavigation({ navigation: ['projects', 'about'] });
	const running = resolveNavigation({ navigation: ['writing', 'projects'] });
	assert.deepEqual(saved.preview(running), { visible: ['projects'], pending: ['about'], restart: true });
	assert.deepEqual(saved.preview(), { visible: ['projects', 'about'], pending: [], restart: false });
	assert.equal(saved.preview(resolveNavigation({ navigation: ['about', 'projects'] })).restart, false);
});
