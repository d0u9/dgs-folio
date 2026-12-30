import test from 'node:test';
import assert from 'node:assert/strict';
import { swipeDirection } from './gallery-navigation.mjs';

test('short drags and vertical scrolling leave the photograph unchanged', () => {
	for (const [x, y] of [[0, 0], [49, 0], [-49, 0], [80, 120], [-80, -120], [70, 70]]) {
		assert.equal(swipeDirection(x, y), null);
	}
});

test('horizontal swipes follow the same direction as the photograph tap zones', () => {
	assert.equal(swipeDirection(-50, 0), 'next');
	assert.equal(swipeDirection(50, 0), 'previous');
	assert.equal(swipeDirection(-140, 35), 'next');
	assert.equal(swipeDirection(140, -35), 'previous');
});
