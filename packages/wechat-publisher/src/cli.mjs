#!/usr/bin/env node

// A standalone CLI, so the package is useful without any host application: point it at a Markdown
// file and the article lands in the WeChat draft box for review.

import { existsSync, realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { findCover, resolveArticle } from './bundle.mjs';
import { wechatPublisher } from './converter.mjs';
import { assertSelfContained, renderMarkdown } from './markdown.mjs';
import { print, printFailure } from './output.mjs';
import { checkDraft, saveDraft } from './publish.mjs';
import { text } from './text.mjs';

const VALUE_OPTIONS = ['--cover', '--title', '--digest', '--author', '--lang', '--base'];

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
		else if (VALUE_OPTIONS.includes(argument)) {
			const value = argv[index + 1];
			if (value === undefined || value.startsWith('--')) fail(text('noValue', { argument }));
			options[argument.slice(2)] = value;
			index += 1;
		} else if (argument.startsWith('--')) fail(text('unknownOption', { argument }));
		else positional.push(argument);
	}
	if (options.help) return options;
	if (positional.length !== 1) fail(text('oneFile', { help: text('help') }));
	if (options.lang && !['zh', 'en'].includes(options.lang)) fail(text('badLanguage'));
	options.input = positional[0];
	return options;
};

const written = (value) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined);

// Options beat frontmatter, frontmatter beats the environment; nothing is invented.
const buildArticle = async (options) => {
	const input = resolve(options.input);
	const isHtml = extname(input).toLowerCase() === '.html';
	// Rendered HTML is always a single file. Markdown may be one file or a bundle folder, and even a
	// single translation picks up the shared index.md sitting beside it.
	const located = isHtml
		? { markdownPath: input, baseDir: dirname(input), shared: {} }
		: await resolveArticle(input, { lang: options.lang });

	const source = await readFile(located.markdownPath, 'utf8');
	const { frontmatter, html } = isHtml
		? { frontmatter: {}, html: source }
		: await renderMarkdown(source);

	// A bundle names its translations after languages, but only where that name is one the
	// typography knows; `notes.md` in a folder is a filename, not a language.
	const bundleLang = ['zh', 'en'].includes(located.lang) ? located.lang : undefined;
	const lang = options.lang ?? bundleLang ?? written(frontmatter.lang) ?? 'zh';
	if (!['zh', 'en'].includes(lang)) fail(text('unsupportedLanguage', { lang }));

	const wechatHtml = wechatPublisher.toWechatHtml(html, { lang });
	assertSelfContained(wechatHtml);

	const title = written(options.title) ?? written(frontmatter.title);
	const digest = written(options.digest) ?? written(frontmatter.description);
	if (!title) fail(text('noTitle'));
	if (!digest) fail(text('noDigest'));

	const base = options.base ? resolve(options.base) : located.baseDir;
	const coverPath = await findCover({
		baseDir: base,
		override: written(options.cover),
		articleCover: written(frontmatter.cover),
		sharedCover: written(located.shared.cover),
	});
	if (!coverPath) {
		fail(text('noCover'));
	}

	return {
		html: wechatHtml,
		title,
		digest,
		author: written(options.author) ?? written(frontmatter.author) ?? written(located.shared.author) ?? written(process.env.WECHAT_AUTHOR),
		coverPath,
		resolveImage: (value) => resolve(base, decodeURIComponent(value)),
		lang,
		source: located.markdownPath,
	};
};

const main = async () => {
	const options = parseArguments(process.argv.slice(2));
	if (options.help) {
		print(text('help'));
		return;
	}
	const article = await buildArticle(options);
	if (options.dryRun) {
		const checked = await checkDraft(article);
		print(text('validated', { title: checked.title }));
		print(text('checkedDetails', { lang: article.lang, author: checked.author ?? text('noAuthor'), images: checked.imageCount }));
		print(text('cover', { path: checked.cover }));
		print(text('dryRun'));
		return;
	}
	const result = await saveDraft(article);
	print(text('saved', { title: result.title }));
	print(text('savedDetails', { lang: article.lang, author: result.author ?? text('noAuthor'), images: result.imageCount }));
	print(text('mediaId', { id: result.mediaId }));
	print(text('notPublished'));
};

// npm starts an installed command through a symbolic link, so the real paths are compared. Where this
// module is imported instead, the first argument need not be a file.
if (existsSync(process.argv[1] ?? '') && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
	main().catch((error) => {
		printFailure(text('failed', { message: error.message }));
	});
}
