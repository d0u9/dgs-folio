// Everything in this module talks to the WeChat Official Account API or prepares bytes for it.
// It knows nothing about Markdown, content directories, or how a host application stores articles.

import { readFile } from 'node:fs/promises';
import process from 'node:process';
import sharp from 'sharp';

export const API_ROOT = 'https://api.weixin.qq.com';

const fail = (message) => {
	throw new Error(message);
};

const readJson = async (response) => {
	const body = await response.text();
	try {
		return JSON.parse(body);
	} catch {
		// The body stays out of the message: it can be a whole HTML page.
		fail(`WeChat API request failed: the response is not JSON (HTTP ${`${response.status} ${response.statusText}`.trim()})`);
	}
};

export const requestJson = async (url, options = {}) => {
	const response = await fetch(url, options);
	const payload = await readJson(response);
	if (!response.ok || !payload || payload.errcode) fail(`WeChat API request failed: ${JSON.stringify(payload)}`);
	return payload;
};

// Credentials are passed in so the module never reads a host application's .env by itself. The
// environment fallback keeps the documented WECHAT_APP_ID / WECHAT_APP_SECRET workflow working.
export const getAccessToken = async ({ appId, appSecret } = {}) => {
	const appid = appId ?? process.env.WECHAT_APP_ID;
	const secret = appSecret ?? process.env.WECHAT_APP_SECRET;
	if (!appid || !secret) fail('WECHAT_APP_ID and WECHAT_APP_SECRET must be set in .env.');
	const payload = await requestJson(`${API_ROOT}/cgi-bin/stable_token`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ grant_type: 'client_credential', appid, secret, force_refresh: false }),
	});
	if (!payload.access_token) fail('WeChat did not return an access token.');
	return payload.access_token;
};

export const uploadFormImage = async ({ token, endpoint, fieldName = 'media', bytes, filename, type }) => {
	const form = new FormData();
	form.append(fieldName, new Blob([bytes], { type }), filename);
	const separator = endpoint.includes('?') ? '&' : '?';
	return requestJson(`${API_ROOT}${endpoint}${separator}access_token=${encodeURIComponent(token)}`, {
		method: 'POST',
		body: form,
	});
};

// WeChat rejects article images above 1 MB, so step the quality down until the bytes fit.
export const prepareBodyImage = async (bytes, label) => {
	let prepared = bytes;
	for (const quality of [88, 78, 68, 58]) {
		prepared = await sharp(bytes)
			.rotate()
			.resize({ width: 1920, withoutEnlargement: true })
			.flatten({ background: '#ffffff' })
			.jpeg({ quality, mozjpeg: true })
			.toBuffer();
		if (prepared.length <= 1024 * 1024) return prepared;
	}
	fail(`Article image is still larger than 1 MB after compression: ${label}`);
};

export const uploadBodyImage = async (token, imagePath) => {
	let bytes;
	if (/^https?:\/\//i.test(imagePath)) {
		const response = await fetch(imagePath);
		if (!response.ok) fail(`Could not download article image: ${imagePath}`);
		bytes = Buffer.from(await response.arrayBuffer());
	} else {
		bytes = await readFile(imagePath);
	}
	bytes = await prepareBodyImage(bytes, imagePath);
	const payload = await uploadFormImage({ token, endpoint: '/cgi-bin/media/uploadimg', bytes, filename: 'image.jpg', type: 'image/jpeg' });
	if (!payload.url) fail(`WeChat did not return a URL for article image: ${imagePath}`);
	return payload.url;
};

// Thumbnails have a much harder 64 KB ceiling than article images.
export const prepareCover = async (path) => {
	for (const quality of [82, 72, 62, 52, 42]) {
		const bytes = await sharp(path)
			.rotate()
			.resize({ width: 900, height: 500, fit: 'cover', withoutEnlargement: true })
			.flatten({ background: '#ffffff' })
			.jpeg({ quality, mozjpeg: true })
			.toBuffer();
		if (bytes.length <= 64 * 1024) return bytes;
	}
	fail('Cover could not be compressed below WeChat\'s 64 KB thumbnail limit.');
};

export const uploadCover = async (token, path) => {
	const bytes = await prepareCover(path);
	const payload = await uploadFormImage({
		token,
		endpoint: '/cgi-bin/material/add_material?type=thumb',
		bytes,
		filename: 'cover.jpg',
		type: 'image/jpeg',
	});
	if (!payload.media_id) fail('WeChat did not return a media_id for the cover.');
	return payload.media_id;
};

// This workflow deliberately ends in the draft box. Never add freepublish or mass-send here.
export const createDraft = async (token, article) => requestJson(
	`${API_ROOT}/cgi-bin/draft/add?access_token=${encodeURIComponent(token)}`,
	{
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ articles: [article] }),
	},
);
