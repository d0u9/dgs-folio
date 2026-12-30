// What the page asks the server for, and the texts it shows.
import { textsFrom } from '../lib/texts.mjs';

// Resolve API paths against the mount point, so the editor works at `/` and at `/editor/`.
// The server serves every editor URL with a <base> tag pointing at the mount, so a deep entry
// address such as /editor/writing/260825-wechat-style-demo still resolves app.js and the API.
export const base = new URL(document.baseURI).pathname;
export const endpoint = (route) => `${base}${route.replace(/^\//, '')}`;
// Every text the page shows, by key. Loaded before anything is drawn.
export const messages = await (await fetch(endpoint('/locales/zh.json'))).json();
export const text = textsFrom(messages, { tag: 'zh-CN', name: 'locales/zh.json' });
export const languageName = (language) => text(language === 'zh' ? 'language.zh' : 'language.en');

/** Sends a request and gives the answer. A refusal is thrown in the words of the catalog. */
export const request = async (url, options) => {
	const response = await fetch(endpoint(url), options);
	const contentType = response.headers.get('content-type') ?? '';
	if (!contentType.includes('application/json')) {
		const body = await response.text();
		const receivedHtml = /^\s*<!doctype html|^\s*<html/i.test(body);
		const restartCommand = base === '/' ? 'pnpm content:edit' : 'pnpm dev';
		throw new Error(receivedHtml
			? text('request.unknownEndpoint', { command: restartCommand })
			: text('request.notJson', { status: response.status }));
	}
	const value = await response.json();
	if (!response.ok) throw new Error(Object.hasOwn(messages, value.code) ? text(value.code, { detail: value.error, ...value.values }) : value.error || `HTTP ${response.status}`);
	return value;
};

/** Sends `body` as JSON, and gives the answer as `request` does. */
export const post = (url, body) => request(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
