#!/usr/bin/env node

// Site adapter for the WeChat publisher.
//
// Everything on this side is a website concern: the Writing bundle layout, which translation to
// read, and where covers live. Everything WeChat — rendering Markdown for WeChat, the typography,
// the uploads — belongs to the package, so the two can be adjusted independently.
//
// Deleting this file and `packages/wechat-publisher/` removes WeChat support entirely without
// touching how the website renders.

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { findCover } from '#wechat-publisher/bundle';
import { parseFrontmatter, renderForWechat } from '#wechat-publisher/markdown';
import { checkDraft, saveDraft } from '#wechat-publisher/publish';
import { unlessMissing } from '../src/lib/file-store.mjs';
import { parseJsonc } from '../src/lib/jsonc.mjs';
import { text } from './locale.mjs';
import { print, printFailure } from './output.mjs';

const siteConfig = 'content/site.config.jsonc';

// The last-resort author name. Read from the site config so this adapter carries no name of its
// own, and only when it is needed, so a broken file stops nobody who names an author.
const siteName = (root) => parseJsonc(readFileSync(join(root, siteConfig), 'utf8'), siteConfig)?.site?.name ?? '';

/**
 * The author shown on a draft, when the caller has not chosen one. WECHAT_AUTHOR in .env sets the
 * account-wide default; the Editor and `--author` override it per draft. `root` is the site's directory.
 */
export const defaultAuthor = (root) => process.env.WECHAT_AUTHOR?.trim() || siteName(root);

const fail = (message) => {
	throw new Error(message);
};

const parseArguments = (argv) => {
	const options = { dryRun: false };
	const positional = [];
	for (let index = 0; index < argv.length; index += 1) {
		const argument = argv[index];
		if (argument === '--') continue;
		if (argument === '--help' || argument === '-h') options.help = true;
		else if (argument === '--dry-run') options.dryRun = true;
		else if (argument === '--lang' || argument === '--cover' || argument === '--author') {
			const value = argv[index + 1];
			if (!value || value.startsWith('--')) fail(text('draft.noValue', { argument }));
			options[argument.slice(2)] = value;
			index += 1;
		} else if (argument.startsWith('--')) fail(text('draft.unknownOption', { argument }));
		else positional.push(argument);
	}
	if (!options.help && !options.lang) fail(text('draft.chooseLanguage'));
	if (options.lang && !['zh', 'en'].includes(options.lang)) fail(text('draft.badLanguage'));
	if (positional.length > 1) fail(text('draft.onePath'));
	options.input = positional[0];
	return options;
};

const exists = async (path) => Boolean(await unlessMissing(stat(path)));

// Rendering for WeChat is a separate pipeline from rendering for the website, even though both
// start from the same Markdown. The website's renderer emits things that exist only for the web —
// the caption `figure`, the `--essay-block-height` custom property — which the converter would then
// have to undo. The package's renderer never emits them, and the two are free to diverge as the
// WeChat layout keeps needing its own decisions.
export const convert = (markdownSource, { lang = 'zh' } = {}) => renderForWechat(markdownSource, { lang });

const resolveBundle = async (input, lang) => {
	if (!input) fail(text('draft.noPath', { help: text('wechat-draft-help') }));
	const candidates = [resolve(input), resolve('content/writing', input)];
	for (const candidate of candidates) {
		if (!(await exists(candidate))) continue;
		const info = await stat(candidate);
		const markdownPath = info.isDirectory() ? join(candidate, `${lang}.md`) : candidate;
		if (!(await exists(markdownPath))) fail(text('draft.noTranslation', { path: markdownPath }));
		return { bundleDirectory: dirname(markdownPath), markdownPath };
	}
	fail(text('draft.noWriting', { input }));
};

// What the translations share. The Editor passes its own text, which may not be saved yet.
const readShared = async (bundleDirectory, indexSource) =>
	parseFrontmatter(indexSource || (await unlessMissing(readFile(join(bundleDirectory, 'index.md'), 'utf8')) ?? '')).frontmatter;

const sentinel = (value) => {
	const written = typeof value === 'string' ? value.trim() : '';
	return written && written !== 'none' && written !== 'default' ? written : undefined;
};

// The package knows the order in which covers count. A cover named as an option is read from the
// bundle, and what is missing is said in this command's words.
const resolveCover = async (bundleDirectory, option, languageCover, sharedCover) => {
	const override = option && resolve(bundleDirectory, option);
	if (override && !(await exists(override))) fail(text('draft.noCoverFile', { path: override }));
	try {
		return await findCover({ baseDir: bundleDirectory, override, articleCover: languageCover, sharedCover }) ?? fail(text('draft.noCover'));
	} catch (error) {
		if (error?.code !== 'cover-not-found') throw error;
		const origin = { article: text('draft.languageFile'), shared: 'index.md' }[error.declaredIn];
		return fail(text('draft.noDeclaredCover', { origin, path: error.path }));
	}
};

// Who to credit, same shape: the option, this language, the bundle, the environment.
const resolveAuthor = (root, ...named) => named.map(sentinel).find(Boolean) ?? defaultAuthor(root);

// Turn a Writing bundle into the article shape the package expects.
const buildArticle = async ({ root, bundleDirectory, lang, markdownSource, indexSource, cover, author }) => {
	if (!['zh', 'en'].includes(lang)) fail(text('draft.languageNeeded'));
	const markdownPath = join(bundleDirectory, `${lang}.md`);
	const source = markdownSource === undefined ? await readFile(markdownPath, 'utf8') : markdownSource;
	const converted = await convert(source, { lang });
	if (!converted.frontmatter.title || !converted.frontmatter.description) fail(text('draft.noTitle', { lang }));
	const shared = await readShared(bundleDirectory, indexSource);
	return {
		html: converted.html,
		title: converted.frontmatter.title,
		digest: converted.frontmatter.description,
		author: resolveAuthor(root, author, converted.frontmatter.author, shared.author),
		coverPath: await resolveCover(bundleDirectory, cover, sentinel(converted.frontmatter.cover), sentinel(shared.cover)),
		// Inline image sources are authored relative to the bundle the article lives in.
		resolveImage: (source) => resolve(bundleDirectory, decodeURIComponent(source)),
	};
};

export const checkWechatDraft = async (options) => {
	const checked = await checkDraft(await buildArticle(options));
	return { ...checked, lang: options.lang };
};

export const saveWechatDraft = async (options) => {
	const result = await saveDraft(await buildArticle(options));
	return { ...result, lang: options.lang };
};

const main = async () => {
	const options = parseArguments(process.argv.slice(2));
	if (options.help) {
		print(text('wechat-draft-help'));
		return;
	}
	const { bundleDirectory } = await resolveBundle(options.input, options.lang);
	if (options.dryRun) {
		const checked = await checkWechatDraft({ root: process.cwd(), bundleDirectory, lang: options.lang, cover: options.cover, author: options.author });
		print(text('draft.validated', { title: checked.title }));
		print(text('draft.checkedDetails', { lang: checked.lang, author: checked.author, images: checked.imageCount, cover: checked.cover }));
		print(text('draft.dryRun'));
		return;
	}
	const result = await saveWechatDraft({ root: process.cwd(), bundleDirectory, lang: options.lang, cover: options.cover, author: options.author });
	print(text('draft.saved', { title: result.title }));
	print(text('draft.savedDetails', { lang: result.lang, author: result.author, images: result.imageCount }));
	print(text('draft.mediaId', { id: result.mediaId }));
	print(text('draft.notPublished'));
};

// The path it is started by can hold a symbolic link, so the real paths are compared. A program that
// imports this module can have any other word there, or none.
if (existsSync(process.argv[1] ?? '') && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
	main().catch((error) => {
		printFailure(text('draft.failed', { message: error.message }));
	});
}
