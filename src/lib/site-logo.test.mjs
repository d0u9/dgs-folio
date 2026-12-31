import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveLogo } from './site-logo.mjs';

test('the header keeps the name of the site unless a picture takes its place', () => {
	const nameOnly = { src: undefined, position: 'before', showName: true };
	for (const logo of [undefined, {}, { showName: false }]) assert.deepEqual(resolveLogo(logo), nameOnly);
	assert.deepEqual(resolveLogo({ src: '/a mark.svg' }), { src: '/a%20mark.svg', position: 'before', showName: true });
	assert.deepEqual(resolveLogo({ src: '/a.svg', position: 'after', showName: false }), { src: '/a.svg', position: 'after', showName: false });
});
