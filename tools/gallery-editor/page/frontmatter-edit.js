import { frontmatterField, replaceField } from '../lib/frontmatter.mjs';

// Frontmatter edits are surgical: rewrite one key's line (and its list items), revive the
// commented-out template line, or insert before the closing `---`. Nothing else is reformatted,
// so the explanatory comments the templates ship with survive every edit the form makes.
const keyLine = (key) => new RegExp(`^${key}:`, 'm');
const keyBlock = (key) => new RegExp(`^${key}:[^\\n]*(?:\\n(?:(?:[ \\t]*\\n)*[ \\t]+-[^\\n]*(?:\\n|$))*)?`, 'm');
const commentedKey = (key) => new RegExp(`^#[ \\t]*${key}:[^\\n]*$`, 'm');
const insertBeforeClose = (markdown, block) => markdown.replace(/\n---(?:\n|$)/, `\n${block}---\n`);
// index.md is frontmatter all the way down, but a language file is frontmatter followed by prose,
// and a line of prose can look exactly like a key. Every edit to zh.md or en.md therefore runs
// against the frontmatter block alone, and the body is put back untouched.
const frontmatterPattern = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/;
export const frontmatterOf = (markdown) => markdown.match(frontmatterPattern)?.[0] ?? '';
export const editFrontmatter = (markdown, edit) => {
	const head = frontmatterOf(markdown);
	return head ? edit(head) + markdown.slice(head.length) : `${edit('---\n---\n')}\n${markdown}`;
};
// YAML reads an unquoted value as structure the moment it carries the wrong punctuation, so a
// title with a colon in it has to be quoted. Anything plainly safe is left alone and the file keeps
// reading like the template it came from.
export const yamlScalar = (value) => (/^[^\s"'#&*!|>%@`[\]{}?:,-][^:#\n]*$/.test(value) && !/\s$/.test(value) ? value : JSON.stringify(value));

export const readScalar = (markdown, key) => frontmatterField(markdown, key) ?? '';
// `value === null` removes the key, which is how an optional field is cleared.
export const writeScalar = (markdown, key, value) => {
	if (keyLine(key).test(markdown)) return value === null ? markdown.replace(keyBlock(key), '') : replaceField(markdown, key, value);
	if (value === null) return markdown;
	if (commentedKey(key).test(markdown)) return markdown.replace(commentedKey(key), `${key}: ${value}`);
	return insertBeforeClose(markdown, `${key}: ${value}\n`);
};

// Clearing an optional field writes the template's placeholder -- `none`, `auto`, `default` -- but
// only when the key is actually declared. A file that never mentioned the key keeps not mentioning
// it, so passing through an empty field cannot add a line to a file nobody edited.
export const writeOptional = (markdown, key, value, placeholder) => (value || keyLine(key).test(markdown)
	? writeScalar(markdown, key, value || placeholder)
	: markdown);

// `values === null` removes the key; an empty array writes `key: []`, which is not the same thing.
export const writeList = (markdown, key, values) => {
	const block = values === null ? '' : values.length ? `${key}:\n${values.map((value) => `  - ${JSON.stringify(value)}`).join('\n')}\n` : `${key}: []\n`;
	if (keyLine(key).test(markdown)) return markdown.replace(keyBlock(key), block);
	if (values === null) return markdown;
	if (commentedKey(key).test(markdown)) return markdown.replace(commentedKey(key), block.trimEnd());
	return insertBeforeClose(markdown, block);
};
