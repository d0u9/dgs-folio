// Markdown support, so the CLI is useful without a host application.
//
// The converter itself takes HTML and knows nothing about Markdown; this module is the optional
// front half of the pipeline. A host application that already renders Markdown should keep its own
// renderer and skip this entirely — it only has to emit the class vocabulary from README.md.

import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { load as parseYaml } from 'js-yaml';
import rehypeStringify from 'rehype-stringify';
import remarkDirective from 'remark-directive';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkSmartypants from 'remark-smartypants';
import { unified } from 'unified';
import remarkWechatBlocks from './blocks.mjs';
import { wechatPublisher } from './converter.mjs';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.bmp']);
const REMOTE = /^https?:\/\//i;
// Addresses that point at a person or a service rather than a file travel with the article.
const PORTABLE_SCHEME = /^(?:mailto|tel):/i;

const fail = (message) => {
	throw new Error(message);
};

// Raw HTML is deliberately not carried through: `remark-rehype` drops it by default, which keeps
// scripts, iframes, forms, and remote stylesheets out of a draft without extra sanitising.
const processor = unified()
	.use(remarkParse)
	.use(remarkGfm)
	.use(remarkDirective)
	// Before smartypants, so text this plugin restores from a mis-parsed directive still gets the
	// same typographic treatment as the prose around it.
	.use(remarkWechatBlocks)
	// Curly quotes and proper dashes matter more in a WeChat article than in most Markdown output,
	// because the text sits in a reading app rather than a code-adjacent context.
	.use(remarkSmartypants)
	.use(remarkRehype)
	.use(rehypeStringify);

export const parseFrontmatter = (source) => {
	const match = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source);
	if (!match) return { frontmatter: {}, content: source };
	let frontmatter;
	try {
		frontmatter = parseYaml(match[1]) ?? {};
	} catch (error) {
		fail(`Could not parse the frontmatter: ${error.message}`);
	}
	if (typeof frontmatter !== 'object' || Array.isArray(frontmatter)) fail('Frontmatter must be a mapping of keys to values.');
	return { frontmatter, content: source.slice(match[0].length) };
};

export const renderMarkdown = async (source) => {
	const { frontmatter, content } = parseFrontmatter(source);
	return { frontmatter, html: String(await processor.process(content)) };
};

/**
 * A publishable article has to stand on its own. Images are the one thing it may point at on disk,
 * because they are uploaded to WeChat and rewritten; anything else — a sibling Markdown file, a
 * stylesheet, a download — becomes a dead link the moment the draft leaves this machine.
 *
 * Returns a list of human-readable problems, empty when the document is self-contained.
 */
// Percent-encoded paths are unreadable in an error message, and the author wrote the plain form.
const readable = (value) => {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
};

export const findForeignReferences = (html) => {
	const problems = [];
	for (const [, attribute, raw] of html.matchAll(/\s(src|href)="([^"]*)"/gi)) {
		if (REMOTE.test(raw)) continue;
		const value = readable(raw);
		if (attribute === 'href') {
			if (PORTABLE_SCHEME.test(value)) continue;
			// Heading ids are website details the converter strips, so an in-page link is already
			// dead by the time the draft reaches WeChat.
			if (value.startsWith('#')) {
				problems.push(`in-page link to "${value}" — WeChat articles have no heading anchors`);
				continue;
			}
			problems.push(`link to "${value}" — only images may point at local files`);
			continue;
		}
		if (value.startsWith('data:')) {
			problems.push('an embedded data: image — use an image file instead');
			continue;
		}
		if (!IMAGE_EXTENSIONS.has(extname(value).toLowerCase())) {
			problems.push(`image source "${value}" is not a supported image file`);
		}
	}
	return [...new Set(problems)];
};

export const assertSelfContained = (html) => {
	const problems = findForeignReferences(html);
	if (problems.length === 0) return;
	fail(`This article references things other than images, so it cannot be published on its own:\n${
		problems.map((problem) => `  - ${problem}`).join('\n')
	}\nKeep every reference either an image file or an absolute http(s) address.`);
};

/** The whole front half in one call: Markdown in, WeChat-ready HTML and frontmatter out. */
export const renderForWechat = async (source, { lang = 'zh' } = {}) => {
	const { frontmatter, html } = await renderMarkdown(source);
	return { frontmatter, html: wechatPublisher.toWechatHtml(html, { lang }) };
};

export const readMarkdownFile = async (path) => {
	const source = await readFile(resolve(path), 'utf8');
	return renderMarkdown(source);
};
