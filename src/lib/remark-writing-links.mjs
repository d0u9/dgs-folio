import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { frontmatterField } from './frontmatter.mjs';
import { writingAddress } from './page-address.mjs';
import { writingSlug } from './writing-slug.mjs';

// Essays are drafted in Obsidian, whose relative links point at the file on disk
// (`../260709-.../zh.md`). Astro ships those straight through to the HTML, where they resolve
// against the page URL and 404. This rewrites each one to the route the target bundle actually
// builds, and throws when it cannot -- a moved or renamed bundle then fails the build instead of
// publishing a dead link.
const writingRoot = `${resolve('content/writing')}/`;

const getBundleRoute = (bundleDirectory, sourceLabel, rawUrl) => {
	const indexPath = resolve(bundleDirectory, 'index.md');
	if (!existsSync(indexPath)) {
		throw new Error(`${sourceLabel}: link \`${rawUrl}\` points outside a Writing bundle -- no index.md beside it.`);
	}
	const index = readFileSync(indexPath, 'utf8');
	if (frontmatterField(index, 'draft') === 'true') {
		throw new Error(`${sourceLabel}: link \`${rawUrl}\` points at a draft, which builds no page. Publish it or drop the link.`);
	}
	return encodeURIComponent(writingSlug(basename(bundleDirectory), frontmatterField(index, 'urlSlug')));
};

export default function remarkWritingLinks() {
	return (tree, file) => {
		const from = file?.path ?? file?.history?.[0];
		if (!from || !resolve(from).startsWith(writingRoot)) return;
		const sourceLabel = relative(process.cwd(), resolve(from));
		const sourceLanguage = basename(from) === 'zh.md' ? 'zh' : 'en';

		const rewrite = (node) => {
			const rawUrl = node.url;
			// Absolute, external, and anchor-only links are already what the author meant.
			if (!rawUrl || /^[a-z][a-z0-9+.-]*:/i.test(rawUrl) || rawUrl.startsWith('/') || rawUrl.startsWith('#')) return;

			const [path, hash = ''] = rawUrl.split('#');
			let target = resolve(dirname(from), decodeURIComponent(path));
			// Obsidian's "shortest path" setting drops the extension.
			if (!existsSync(target) && existsSync(`${target}.md`)) target = `${target}.md`;
			if (!existsSync(target)) {
				throw new Error(`${sourceLabel}: link \`${rawUrl}\` points at a file that does not exist. Did the target bundle move?`);
			}
			if (!target.endsWith('.md')) return;
			if (!target.startsWith(writingRoot)) {
				throw new Error(`${sourceLabel}: link \`${rawUrl}\` leaves content/writing/. Only Writing bundles have their own pages.`);
			}

			// index.md carries no language of its own, so a link to it stays in the language it was
			// written in; en.md and zh.md name their own.
			const name = basename(target);
			const language = name === 'zh.md' ? 'zh' : name === 'en.md' ? 'en' : sourceLanguage;
			const route = getBundleRoute(dirname(target), sourceLabel, rawUrl);
			node.url = `${writingAddress(route, language)}${hash ? `#${hash}` : ''}`;
		};

		const walk = (node) => {
			if (node.type === 'link' || node.type === 'definition') rewrite(node);
			for (const child of node.children ?? []) walk(child);
		};
		walk(tree);
	};
}
