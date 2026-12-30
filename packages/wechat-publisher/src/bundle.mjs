// Support for articles that live as a folder rather than a single file.
//
//   my-article/
//   ├── index.md      shared, language-independent metadata — the cover in particular
//   ├── zh.md         title and description, which are per-language by nature
//   ├── en.md
//   └── images/
//       └── cover.jpg
//
// Point the CLI at the folder and it publishes one translation; point it at a translation and it
// still picks up the `index.md` beside it. Nothing here is required: a lone Markdown file that
// declares its own cover works exactly as before.

import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { exists } from './files.mjs';
import { parseFrontmatter } from './markdown.mjs';

export const BUNDLE_INDEX = 'index.md';
const COVER_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.avif'];

const fail = (message) => {
	throw new Error(message);
};

const isDirectory = async (path) => {
	try {
		return (await stat(path)).isDirectory();
	} catch (error) {
		if (error?.code === 'ENOENT') fail(`No such file or folder: ${path}`);
		throw error;
	}
};

const readFrontmatter = async (path) => (await exists(path))
	? parseFrontmatter(await readFile(path, 'utf8')).frontmatter
	: {};

/** Translations in a bundle, by name: every `*.md` except the shared index. */
export const listTranslations = async (directory) => (await readdir(directory))
	.filter((name) => extname(name).toLowerCase() === '.md' && name !== BUNDLE_INDEX)
	.map((name) => basename(name, extname(name)))
	.sort();

/**
 * Work out which Markdown file to publish, where its images live, and what metadata it shares with
 * its siblings. Accepts a bundle folder or a single file, and reports which it found so a caller
 * can explain itself.
 */
export const resolveArticle = async (input, { lang } = {}) => {
	const path = resolve(input);
	if (!(await isDirectory(path))) {
		const baseDir = dirname(path);
		return {
			markdownPath: path,
			baseDir,
			// A translation inside a bundle still shares that bundle's index.md.
			shared: basename(path) === BUNDLE_INDEX ? {} : await readFrontmatter(join(baseDir, BUNDLE_INDEX)),
			isBundle: false,
		};
	}

	const translations = await listTranslations(path);
	if (translations.length === 0) fail(`No Markdown file to publish in ${path}`);
	let chosen = lang;
	if (!chosen) {
		if (translations.length > 1) {
			fail(`${basename(path)} holds several translations (${translations.join(', ')}). Choose one with --lang.`);
		}
		[chosen] = translations;
	}
	if (!translations.includes(chosen)) {
		fail(`${basename(path)} has no ${chosen}.md. It holds: ${translations.join(', ')}.`);
	}
	return {
		markdownPath: join(path, `${chosen}.md`),
		baseDir: path,
		shared: await readFrontmatter(join(path, BUNDLE_INDEX)),
		isBundle: true,
		translations,
		lang: chosen,
	};
};

/**
 * The cover, in the order a writer would expect: what they passed on the command line, what the
 * article itself declares, what the bundle declares for every translation, then the conventional
 * file. Returns undefined when none of them exist, so the caller can say so in its own words. A
 * declared cover that is missing is an error with the code `cover-not-found`, its `path`, and
 * `declaredIn`: `article` or `shared`.
 */
export const findCover = async ({ baseDir, override, articleCover, sharedCover }) => {
	// Typed at a shell, so relative to where it was typed.
	if (override) return resolve(override);
	for (const [declaredIn, declared] of [['article', articleCover], ['shared', sharedCover]]) {
		if (!declared) continue;
		const path = resolve(baseDir, declared);
		if (!(await exists(path))) throw Object.assign(new Error(`Cover image not found: ${path}`), { code: 'cover-not-found', path, declaredIn });
		return path;
	}
	for (const extension of COVER_EXTENSIONS) {
		const path = join(baseDir, 'images', `cover${extension}`);
		if (await exists(path)) return path;
	}
	return undefined;
};
