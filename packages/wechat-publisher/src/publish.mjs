// Orchestration: take an already-rendered article, put it in the WeChat draft box.
//
// Everything that varies between host applications arrives as an argument. In particular this
// module never resolves a content directory: the caller supplies `resolveImage`, which maps an
// `<img src>` from the HTML to a local file path or an http(s) URL.

import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import {
	createDraft,
	getAccessToken,
	prepareBodyImage,
	prepareCover,
	uploadBodyImage,
	uploadCover,
} from './api.mjs';
import { exists } from './files.mjs';

const fail = (message) => {
	throw new Error(message);
};

const imageSources = (html) => [...new Set(
	[...html.matchAll(/<img\b[^>]*?\bsrc="([^"]+)"[^>]*>/gi)].map((match) => match[1]),
)];

const isRemote = (value) => /^https?:\/\//i.test(value);

const requireArticle = async ({ html, title, digest, coverPath }) => {
	if (!html) fail('The article HTML is empty.');
	if (!title) fail('The article needs a title.');
	if (!digest) fail('The article needs a digest.');
	if (!coverPath) fail('The article needs a cover image.');
	// Checked here so a wrong path reads as a wrong path, rather than as an image-decoding failure
	// from deep inside sharp.
	if (!(await exists(coverPath))) fail(`Cover image not found: ${coverPath}`);
};

/**
 * Validate an article without contacting WeChat: compress the cover, resolve every inline image,
 * and confirm each one survives WeChat's size limits.
 */
export const checkDraft = async ({ html, title, digest, author, coverPath, resolveImage }) => {
	await requireArticle({ html, title, digest, coverPath });
	await prepareCover(coverPath);
	const sources = imageSources(html);
	let remoteImageCount = 0;
	for (const source of sources) {
		if (isRemote(source)) {
			remoteImageCount += 1;
			continue;
		}
		if (source.startsWith('data:')) fail('Embedded data URL images are not supported. Use an image file instead.');
		const imagePath = await resolveImage(source);
		if (!(await exists(imagePath))) fail(`Article image not found: ${imagePath}`);
		await prepareBodyImage(await readFile(imagePath), imagePath);
	}
	return {
		title,
		digest,
		author,
		html,
		cover: coverPath,
		coverFilename: basename(coverPath),
		imageCount: sources.length,
		remoteImageCount,
	};
};

const replaceImageSources = async (html, resolveImage, upload) => {
	const replacements = new Map();
	for (const source of imageSources(html)) {
		if (source.startsWith('data:')) fail('Embedded data URL images are not supported. Use an image file instead.');
		const imagePath = isRemote(source) ? source : await resolveImage(source);
		if (!isRemote(imagePath) && !(await exists(imagePath))) fail(`Article image not found: ${imagePath}`);
		replacements.set(source, await upload(imagePath));
	}
	for (const [source, replacement] of replacements) html = html.replaceAll(`src="${source}"`, `src="${replacement}"`);
	return { html, imageCount: replacements.size };
};

/**
 * Upload the images and save the article to the draft box. The article is never published or sent
 * to followers; a human reviews it in the WeChat draft box afterwards.
 */
export const saveDraft = async ({ html, title, digest, author, coverPath, resolveImage, credentials }) => {
	await requireArticle({ html, title, digest, coverPath });
	const token = await getAccessToken(credentials);
	const uploaded = await replaceImageSources(html, resolveImage, (imagePath) => uploadBodyImage(token, imagePath));
	const thumbMediaId = await uploadCover(token, coverPath);
	const result = await createDraft(token, {
		article_type: 'news',
		title,
		author,
		digest,
		content: uploaded.html,
		content_source_url: '',
		thumb_media_id: thumbMediaId,
		need_open_comment: 0,
		only_fans_can_comment: 0,
	});
	return { title, author, imageCount: uploaded.imageCount, mediaId: result.media_id };
};
