import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveHomepage } from './homepage.mjs';

test('a home page setting that leaves something out is complete', () => {
	const photography = { layout: 'photography', index: undefined, limit: undefined, complete: undefined };
	assert.deepEqual(resolveHomepage(), photography);
	assert.deepEqual(resolveHomepage({ layout: 'blog' }), { layout: 'blog', index: 'writing', limit: undefined, complete: 'writing' });
	assert.deepEqual(resolveHomepage({ layout: 'blog', blog: { recentWriting: 3 } }), { layout: 'blog', index: 'writing', limit: 3, complete: undefined });
});
