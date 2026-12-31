import assert from 'node:assert/strict';
import test from 'node:test';
import { readSource } from '../../scripts/source-rules.mjs';
import { siteConfig, siteConfigText } from '../../scripts/test-site.mjs';
import { homeLayoutNames } from './homepage.mjs';
import { parseSiteConfig, siteProblemCodes, siteProblems } from './site-schema.mjs';

const site = siteConfig().site;
const found = (changes) => siteProblems(siteConfig(changes)).map(({ code, values }) => [code, values.path]);

test('accepts the example, and a site that says only what it must', () => {
	assert.equal(parseSiteConfig(readSource('example/content/site.config.jsonc')).schemaVersion, 1);
	assert.deepEqual(parseSiteConfig(siteConfigText()), siteConfig());
	for (const layout of homeLayoutNames) assert.deepEqual(found({ homepage: { layout, recentWriting: 1 } }), []);
	assert.deepEqual(found({ navigation: [], contact: {}, journal: {}, writing: {}, homepage: {}, sections: {}, analytics: {} }), []);
});

test('names every setting that is wrong, and what is wrong with it', () => {
	const cases = [
		[{ hompage: {} }, 'setting-unknown', 'hompage'],
		[{ analytics: { providers: [{ provider: 'google', site: '1' }] } }, 'setting-unknown', 'analytics.providers.0.site'],
		[{ schemaVersion: undefined }, 'setting-missing', 'schemaVersion'],
		[{ schemaVersion: 3 }, 'setting-choice', 'schemaVersion'],
		[{ site: { ...site, name: '' } }, 'setting-empty', 'site.name'],
		[{ site: { ...site, wordmark: ['A', 'B', 'C'] } }, 'setting-bad-wordmark', 'site.wordmark'],
		[{ site: { ...site, url: 'example.com' } }, 'setting-bad-url', 'site.url'],
		[{ site: { ...site, timezone: 'Australia/Sidney' } }, 'setting-bad-timezone', 'site.timezone'],
		[{ site: { ...site, timezone: 5 } }, 'setting-not-string', 'site.timezone'],
		[{ contact: { contacts: {} } }, 'setting-not-array', 'contact.contacts'],
		[{ analytics: { enabledInDev: 'no' } }, 'setting-not-boolean', 'analytics.enabledInDev'],
		[{ analytics: { providers: [{ provider: 'custom', attributes: 1 }] } }, 'setting-not-object', 'analytics.providers.0.attributes'],
		...[null, 'blog', []].map((homepage) => [{ homepage }, 'setting-not-object', 'homepage']),
		...['magazine', '', null, 1, 'toString'].map((layout) => [{ homepage: { layout } }, 'setting-choice', 'homepage.layout']),
		...[0, 1.5, '5', null].map((recentWriting) => [{ homepage: { recentWriting } }, 'setting-not-count', 'homepage.recentWriting']),
		...[[['about']], ['unknown'], ['about', 'about'], 'writing', null].map((navigation) => [{ navigation }, 'invalid-navigation', 'navigation']),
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
	assert.throws(() => parseSiteConfig(siteConfigText({ homepage: { layout: 'magazine', recentWriting: 0 } })), ({ message }) => {
		assert.match(message, /^content\/site\.config\.jsonc has settings/);
		assert.match(message, /homepage\.layout must be one of photography, blog/);
		assert.match(message, /homepage\.recentWriting must be a whole number of at least 1/);
		return true;
	});
});
