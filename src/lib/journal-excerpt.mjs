import { raw } from 'hast-util-raw';
import { resolve, sep } from 'node:path';

/** Visible prose only. Links contribute their labels, never their addresses or markup. */
function inlineText(node) {
	if (node.type === 'text') return node.value;
	if (node.tagName === 'br') return ' ';
	if (!node.children || ['script', 'style', 'template'].includes(node.tagName)) return '';
	return node.children.map(inlineText).join('');
}

/** Keep the first nonempty paragraph alongside the title when Astro renders a translation.
 * At this point entities are already decoded. Astro escapes the text once on the homepage.
 */
export default function journalExcerpt() {
	return (tree, file) => {
		const directory = resolve('content/journal') + sep;
		if (!file.path || !resolve(file.path).startsWith(directory)) return;
		const metadata = file.data.astro.frontmatter;
		delete metadata.journalExcerpt;
		// Astro runs its raw HTML pass after user plugins. Parse a separate tree for the
		// excerpt so image processing and page rendering still receive the original.
		const document = raw(tree, { file });
		for (const node of document.children) {
			if (node.tagName !== 'p') continue;
			const excerpt = inlineText(node).replace(/\s+/gu, ' ').trim();
			if (!excerpt) continue;
			metadata.journalExcerpt = excerpt;
			return;
		}
	};
}
