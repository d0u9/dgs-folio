import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { frontmatterList } from '../../src/lib/frontmatter.mjs';
import { publishedTag } from '../../src/lib/published-tags.mjs';
import { parseTyped } from './jsonc-source.mjs';

// Journal entries and the `tags` selectors in project.jsonc are written in this repository
// rather than in a vault, so they carry no prefix and every tag they name is published.
const isWritingFile = (file) => file.split(path.sep).includes('writing');

export const listTags = async (root) => {
	const tags = new Set();
	// The picker offers published tags only, under the names the site uses. A vault-private tag
	// must never be suggested here: added from this panel it would look like a tag and publish
	// nothing.
	const addTags = (values, prefixed) => {
		for (const value of values) {
			const tag = prefixed ? publishedTag(value.trim()) : value.trim();
			if (tag) tags.add(tag);
		}
	};
	const visitValue = (value) => {
		if (Array.isArray(value)) return value.forEach(visitValue);
		if (!value || typeof value !== 'object') return;
		for (const [key, child] of Object.entries(value)) {
			if (key === 'tags' && Array.isArray(child)) addTags(child.filter((tag) => typeof tag === 'string'), false);
			visitValue(child);
		}
	};
	const visitDirectory = async (directory) => {
		for (const entry of await readdir(directory, { withFileTypes: true })) {
			const file = path.join(directory, entry.name);
			if (entry.isDirectory()) await visitDirectory(file);
			else if (entry.name.endsWith('.md')) {
				const markdown = await readFile(file, 'utf8');
				addTags(frontmatterList(markdown, 'tags'), isWritingFile(file));
			} else if (entry.name.endsWith('.jsonc')) {
				visitValue(parseTyped(await readFile(file, 'utf8')));
			}
		}
	};
	// Tags live in both framework-side JSONC/Markdown and the real content bundles. Scanning both
	// roots makes the picker reflect what authors have already typed, which is precisely where a
	// spelling variant needs to be caught before it becomes a second tag.
	await Promise.all([visitDirectory(path.join(root, 'src')), visitDirectory(path.join(root, 'content'))]);
	return [...tags].filter(Boolean).sort((a, b) => a.localeCompare(b));
};
