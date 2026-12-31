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
	assert.deepEqual(saved.preview(running), { visible: ['projects'], restart: true });
	assert.deepEqual(saved.preview(), { visible: ['projects', 'about'], restart: false });
	assert.equal(saved.preview(resolveNavigation({ navigation: ['about', 'projects'] })).restart, false);
});
