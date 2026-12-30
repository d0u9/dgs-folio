import assert from 'node:assert/strict';
import test from 'node:test';
import { requestJson } from '../src/api.mjs';

const url = 'https://api.example.com/';
const answer = (t, body, init) => t.mock.method(globalThis, 'fetch', async () => new Response(body, init));

test('says when the answer is not JSON, whatever the status', async (t) => {
	answer(t, '<html>Sign in</html>', { status: 200, statusText: 'OK' });
	await assert.rejects(requestJson(url), { message: 'WeChat API request failed: the response is not JSON (HTTP 200 OK)' });
	answer(t, 'Bad gateway', { status: 502 });
	await assert.rejects(requestJson(url), { message: 'WeChat API request failed: the response is not JSON (HTTP 502)' });
});

test('repeats the error WeChat gives, and returns any other answer', async (t) => {
	answer(t, '{"errcode":40013,"errmsg":"invalid appid"}');
	await assert.rejects(requestJson(url), { message: 'WeChat API request failed: {"errcode":40013,"errmsg":"invalid appid"}' });
	answer(t, 'null');
	await assert.rejects(requestJson(url), { message: 'WeChat API request failed: null' });
	answer(t, '{"errcode":0,"url":"x"}');
	assert.deepEqual(await requestJson(url), { errcode: 0, url: 'x' });
});

test('passes on a connection that breaks while the answer is read', async (t) => {
	t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({ start: (stream) => stream.error(new TypeError('terminated')) })));
	await assert.rejects(requestJson(url), { message: 'terminated' });
});
