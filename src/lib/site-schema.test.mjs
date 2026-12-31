import assert from 'node:assert/strict';
import test from 'node:test';
import { readSource } from '../../scripts/source-rules.mjs';
import { siteConfig, siteConfigText } from '../../scripts/test-site.mjs';
import { homeLayoutNames } from './homepage.mjs';
import { parseSiteConfig, siteProblemCodes, siteProblems } from './site-schema.mjs';

const site = siteConfig().site;
const found = (changes) => siteProblems(siteConfig(changes)).map(({ code, values }) => [code, values.path]);

test('accepts the example, and a site that says only what it must', () => {
	assert.equal(parseSiteConfig(readSource('example/content/site.config.jsonc')).schemaVersion, 2);
	assert.deepEqual(parseSiteConfig(siteConfigText()), siteConfig());
	for (const layout of homeLayoutNames) assert.deepEqual(found({ homepage: { layout, blog: { recentWriting: 1 } } }), []);
	for (const layout of homeLayoutNames) assert.deepEqual(found({ homepage: { [layout]: { invented: 1 } } }), [['setting-unknown', `homepage.${layout}.invented`]]);
	assert.deepEqual(found({ publish: [], contact: {}, homepage: { blog: {} }, sections: { collection: {}, writing: {}, journal: {} }, analytics: {} }), []);
});

test('names every setting that is wrong, and what is wrong with it', () => {
	const cases = [
		[{ hompage: {} }, 'setting-unknown', 'hompage'],
		[{ analytics: { providers: [{ provider: 'google', site: '1' }] } }, 'setting-unknown', 'analytics.providers.0.site'],
		[{ schemaVersion: undefined }, 'setting-missing', 'schemaVersion'],
		[{ schemaVersion: 1, navigation: [], journal: {} }, 'setting-version', 'schemaVersion'],
		[{ schemaVersion: '2' }, 'setting-choice', 'schemaVersion'],
		[{ publish: ['about'], homepage: { layout: 'blog' } }, 'home-needs-section', 'publish'],
		[{ sections: { about: {} } }, 'setting-unknown', 'sections.about'],
		[{ homepage: { recentWriting: 1 } }, 'setting-unknown', 'homepage.recentWriting'],
		[{ site: { ...site, name: '' } }, 'setting-empty', 'site.name'],
		[{ sections: { collection: { featured: '' } } }, 'setting-empty', 'sections.collection.featured'],
		[{ site: { ...site, wordmark: ['A', 'B', 'C'] } }, 'setting-bad-wordmark', 'site.wordmark'],
		[{ site: { ...site, url: 'example.com' } }, 'setting-bad-url', 'site.url'],
		[{ site: { ...site, timezone: 'Australia/Sidney' } }, 'setting-bad-timezone', 'site.timezone'],
		[{ site: { ...site, timezone: 5 } }, 'setting-not-string', 'site.timezone'],
		[{ contact: { contacts: {} } }, 'setting-not-array', 'contact.contacts'],
		[{ analytics: { enabledInDev: 'no' } }, 'setting-not-boolean', 'analytics.enabledInDev'],
		[{ analytics: { providers: [{ provider: 'custom', attributes: 1 }] } }, 'setting-not-object', 'analytics.providers.0.attributes'],
		...[null, 'blog', []].map((homepage) => [{ homepage }, 'setting-not-object', 'homepage']),
		...['magazine', '', null, 1, 'toString'].map((layout) => [{ homepage: { layout } }, 'setting-choice', 'homepage.layout']),
		...[0, 1.5, '5', null].map((recentWriting) => [{ homepage: { blog: { recentWriting } } }, 'setting-not-count', 'homepage.blog.recentWriting']),
		...[[['about']], ['unknown'], ['about', 'about'], 'writing', null].map((publish) => [{ publish }, 'invalid-publish', 'publish']),
	];
	for (const [changes, code, path] of cases) assert.deepEqual(found(changes), [[code, path]], JSON.stringify(changes));
	assert.deepEqual([...new Set(cases.map(([, code]) => code))].sort(), [...siteProblemCodes].sort());
});

test('puts a misspelled name before the setting that is missing for it', () => {
	const { name, ...rest } = site;
	assert.deepEqual(found({ site: { ...rest, nmae: name } }), [['setting-unknown', 'site.nmae'], ['setting-missing', 'site.name']]);
});

test('refuses a file with an error that names it and everything to correct', () => {
	assert.throws(() => parseSiteConfig('{ oops'), /Invalid JSONC in content\/site\.config\.jsonc/);
	for (const source of ['null', '[]']) assert.throws(() => parseSiteConfig(source), /must be a group of settings/);
	assert.throws(() => parseSiteConfig(siteConfigText({ homepage: { layout: 'magazine', blog: { recentWriting: 0 } } })), ({ message }) => {
		assert.match(message, /^content\/site\.config\.jsonc has settings/);
		assert.match(message, /homepage\.layout must be one of photography, blog/);
		assert.match(message, /homepage\.blog\.recentWriting must be a whole number of at least 1/);
		return true;
	});
	assert.throws(() => parseSiteConfig(siteConfigText({ schemaVersion: 1 })), /schemaVersion belongs to another version .*CHANGELOG\.md.* version 2\./);
	assert.throws(() => parseSiteConfig(siteConfigText({ publish: [], homepage: { layout: 'blog' } })), /publish must hold the section .*: writing\./);
});
