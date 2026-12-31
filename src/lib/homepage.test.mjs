import assert from 'node:assert/strict';
import test from 'node:test';
import { homeLayoutNames, homepageProblem, homepageProblems, resolveHomepage } from './homepage.mjs';

test('an omitted home page setting is complete', () => {
	assert.deepEqual(resolveHomepage(), { layout: 'photography', recentWriting: 10, index: undefined });
	assert.deepEqual(resolveHomepage({ layout: 'blog' }), { layout: 'blog', recentWriting: 10, index: 'writing' });
	for (const layout of homeLayoutNames) assert.equal(homepageProblem({ layout, recentWriting: 1 }), undefined);
});

test('a wrong home page setting is named and refused', () => {
	const wrong = { homepage: [null, 'blog', []], layout: [{ layout: 'magazine' }, { layout: null }, { layout: 'toString' }], recentWriting: [{ recentWriting: 0 }, { recentWriting: 1.5 }, { recentWriting: '5' }, { recentWriting: null }] };
	assert.deepEqual(Object.keys(wrong), homepageProblems);
	for (const [problem, settings] of Object.entries(wrong)) {
		for (const homepage of settings) {
			assert.equal(homepageProblem(homepage), problem, JSON.stringify(homepage));
			assert.throws(() => resolveHomepage(homepage), /homepage/);
		}
	}
});
