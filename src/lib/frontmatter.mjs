// Reading a bundle's index.md where the collection schema is not available: in a remark plugin while
// Markdown is being compiled, and in the Editor, which also loads this file in the browser.
// This is deliberately a lookup for single scalar fields, not a YAML parser: a block value loses its
// final line break, and a folded one the extra indentation of its lines.
const escapes = { n: '\n', t: '\t' };

// A `#` starts a comment only outside quotes, and only at the start or after a space.
const scalarValue = (raw) => {
	const double = raw.match(/^"((?:[^"\\]|\\.)*)"/);
	if (double) return double[1].replace(/\\(.)/g, (match, character) => escapes[character] ?? character);
	const single = raw.match(/^'((?:[^']|'')*)'/);
	if (single) return single[1].replaceAll("''", "'");
	return raw.replace(/(^|\s)#.*$/, '').trim();
};

const closedQuote = /^(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*')/;

// Where `field` stands in `text`: what follows its colon, and the indented lines that belong to it.
const fieldSpan = (text, field) => {
	const line = text.match(new RegExp(`^${field}:[ \\t]*(.*)$`, 'm'));
	if (!line) return undefined;
	const first = line[1].trim();
	const after = line.index + line[0].length;
	const isPlain = first !== '' && !/^[|>"'#[{]/.test(first);
	const isComplete = closedQuote.test(first) || (isPlain && /\s#/.test(first));
	// A comment ends a plain value; inside every other kind a `#` may be text.
	const following = isPlain ? /^(?:(?:\r?\n[ \t]*)*\r?\n[ \t]+[^\s#].*)*/ : /^(?:(?:\r?\n[ \t]*)*\r?\n[ \t]+\S.*)*/;
	const rest = isComplete ? '' : text.slice(after).match(following)[0];
	return { first, rest, start: line.index, end: after + rest.length };
};

// Folding joins lines with a space; each blank line between them stays a line break.
const folded = (lines) => lines.map((line) => line.trim()).join('\n').replace(/\n(\n*)/g, (match, blank) => blank || ' ');

const spanValue = ({ first, rest }) => {
	const lines = rest.split(/\r?\n/).slice(1);
	if (/^[|>]/.test(first) && lines.length) {
		if (first.startsWith('>')) return folded(lines).trim();
		const indent = lines.find((line) => line.trim()).match(/^[ \t]*/)[0].length;
		return lines.map((line) => line.slice(indent)).join('\n').trimEnd();
	}
	// Nothing beside the key means a list or a map below it, which is not a scalar.
	return scalarValue(first === '' || first.startsWith('#') ? first : folded([first, ...lines]));
};

/** The value `field` has in the frontmatter of `source`, or `undefined` when it is not stated there. */
export const frontmatterField = (source, field) => {
	const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	const span = frontmatter && fieldSpan(frontmatter[1], field);
	return span ? spanValue(span) : undefined;
};

/** The items `field` lists in `source`, one to a line or in brackets, without their quotes. */
export const frontmatterList = (source, field) => {
	const block = source.match(new RegExp(`^${field}:\\s*\\n((?:(?:[ \\t]*\\r?\\n)*[ \\t]+-[^\\n]*(?:\\n|$))*)`, 'm'))?.[1];
	const items = block
		? [...block.matchAll(/^[ \t]+-\s*(.+?)\s*$/gm)].map(([, item]) => item)
		: source.match(new RegExp(`^${field}:[ \\t]*\\[([^\\]]*)\\]`, 'm'))?.[1].split(',') ?? [];
	return items.map((item) => item.trim().replace(/^['"]|['"]$/g, '').trim()).filter(Boolean);
};

/** `text` with everything `field` holds, on however many lines, replaced by the YAML `value`. */
export const replaceField = (text, field, value) => {
	const span = fieldSpan(text, field);
	return span ? `${text.slice(0, span.start)}${field}: ${value}${text.slice(span.end)}` : text;
};
