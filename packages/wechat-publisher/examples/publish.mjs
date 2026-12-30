#!/usr/bin/env node

// Programmatic use, for when the CLI's assumptions do not fit: articles that live in a database,
// metadata that comes from somewhere else, images stored under a different layout.
//
//   node examples/publish.mjs            # validate only, nothing is sent
//   node examples/publish.mjs --send     # create the draft
//
// Needs WECHAT_APP_ID and WECHAT_APP_SECRET when sending.

import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSelfContained, renderForWechat } from '../src/markdown.mjs';
import { print } from '../src/output.mjs';
import { checkDraft, saveDraft } from '../src/publish.mjs';
import { text } from '../src/text.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const articleDir = resolve(here, 'hello-wechat');

// 1. Markdown in, WeChat-ready HTML out. `frontmatter` is whatever the file declared.
const source = await readFile(resolve(articleDir, 'article.md'), 'utf8');
const { frontmatter, html } = await renderForWechat(source, { lang: 'zh' });

// 2. Refuse anything that would not survive leaving this machine. Skip this call if you would
//    rather publish an article with links to local files and fix them in the draft box by hand.
assertSelfContained(html);

// 3. Describe the article. `resolveImage` is how the package turns an `<img src>` from the HTML
//    into something it can upload — a path on disk here, but it could hit object storage instead.
const article = {
	html,
	title: frontmatter.title,
	digest: frontmatter.description,
	author: frontmatter.author,
	coverPath: resolve(articleDir, frontmatter.cover),
	resolveImage: (src) => resolve(articleDir, decodeURIComponent(src)),
	// credentials: { appId, appSecret },  // omit to read WECHAT_APP_ID / WECHAT_APP_SECRET
};

if (!process.argv.includes('--send')) {
	// Compresses the cover and every inline image to prove they fit WeChat's limits, offline.
	const checked = await checkDraft(article);
	print(text('example.ok', { title: checked.title }));
	print(text('example.images', { count: checked.imageCount, cover: checked.coverFilename }));
	print(text('example.dryRun'));
} else {
	const result = await saveDraft(article);
	print(text('example.saved', { title: result.title, id: result.mediaId }));
	print(text('example.notPublished'));
}
