import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveHomepage } from './homepage.mjs';

test('an omitted home page setting is complete', () => {
	assert.deepEqual(resolveHomepage(), { layout: 'photography', recentWriting: 10, index: undefined });
	assert.deepEqual(resolveHomepage({ layout: 'blog' }), { layout: 'blog', recentWriting: 10, index: 'writing' });
});
