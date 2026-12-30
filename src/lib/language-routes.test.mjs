import assert from 'node:assert/strict';
import test from 'node:test';
import { inBothLanguages } from './language-routes.mjs';

test('gives a page one route per language, English without a prefix', async () => {
	assert.deepEqual(await inBothLanguages()(), [
		{ params: { lang: undefined }, props: { lang: 'en' } },
		{ params: { lang: 'zh' }, props: { lang: 'zh' } },
	]);
});

test('gives every route of a page in both languages, with what it carries', async () => {
	const routes = await inBothLanguages(async () => [{ params: { id: 'a' }, props: { entry: 1 } }, { params: { id: 'b' } }])();
	assert.deepEqual(routes.map(({ params, props }) => [params.lang, params.id, props.lang, props.entry]), [
		[undefined, 'a', 'en', 1], [undefined, 'b', 'en', undefined], ['zh', 'a', 'zh', 1], ['zh', 'b', 'zh', undefined],
	]);
	assert.deepEqual(await inBothLanguages(() => [])(), []);
});
