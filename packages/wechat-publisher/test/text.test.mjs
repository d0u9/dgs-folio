import assert from 'node:assert/strict';
import test from 'node:test';
import { messages, text } from '../src/text.mjs';

test('fills in the values of a text, and refuses a missing key or value', () => {
	assert.equal(text('unknownOption', { argument: '--$&' }), 'Unknown option: --$&');
	assert.throws(() => text('nope'), { message: 'No text "nope"' });
	assert.throws(() => text('unknownOption'), /needs a value for \{argument\}/);
	assert.equal(text('help'), messages.help);
	assert.doesNotMatch(messages.help, /\n$/);
});
