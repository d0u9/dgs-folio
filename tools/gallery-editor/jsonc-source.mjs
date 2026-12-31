// JSON with comments as someone types it: read as far as it goes, and told apart when it is broken.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createScanner, findNodeAtLocation, parse, parseTree, SyntaxKind } from 'jsonc-parser';
import { unlessMissing } from '../../src/lib/file-store.mjs';
import { siteConfigFile } from '../../src/lib/site-schema.mjs';

/** The value of what was typed, as far as it can be read. */
export const parseTyped = (source) => parse(source, undefined, { allowTrailingComma: true });

export const jsoncErrors = (source) => {
	const errors = [];
	parse(source, errors, { allowTrailingComma: true });
	return errors;
};

// Reads what it can of a broken file: the Editor has to start for the file to be repaired in it.
// `sendBrokenConfigs` is what tells the reader.
export const readJsonc = async (file) => {
	const source = await unlessMissing(readFile(file, 'utf8'));
	return source ? parseTyped(source) ?? {} : {};
};

/** The configuration of the site in `root` as it is saved, which can be broken: it has passed no check. */
export const readSite = (root) => readJsonc(path.join(root, siteConfigFile));

// The comma belongs to the position. A comment after it on the same line describes the
// preceding value, while a separate introductory line belongs to the following value.
function itemEnd(source, node, limit) {
	const start = node.offset + node.length;
	const scanner = createScanner(source.slice(start, limit));
	let end = start;
	let comma;
	let onLine = true;
	let lineComment = false;
	for (let kind = scanner.scan(); kind !== SyntaxKind.EOF; kind = scanner.scan()) {
		const offset = start + scanner.getTokenOffset();
		if (kind === SyntaxKind.LineBreakTrivia) onLine = false;
		if (kind === SyntaxKind.CommaToken) {
			comma = offset;
			end = offset + 1;
		}
		if (onLine && (kind === SyntaxKind.LineCommentTrivia || kind === SyntaxKind.BlockCommentTrivia)) {
			end = offset + scanner.getTokenLength();
			lineComment = kind === SyntaxKind.LineCommentTrivia;
		}
	}
	return { end, comma, lineComment };
}

const replaceRange = (text, from, to, value) => text.slice(0, from) + value + text.slice(to);

function piecesOf(source, array) {
	const nodes = array.children;
	let start = array.offset + 1;
	const closing = array.offset + array.length - 1;
	const items = nodes.map((node, index) => {
		const { end, comma, lineComment } = itemEnd(source, node, nodes[index + 1]?.offset ?? closing);
		const before = source.slice(start, node.offset);
		const token = source.slice(node.offset, node.offset + node.length);
		const left = source.slice(node.offset + node.length, comma ?? node.offset + node.length);
		const right = source.slice(comma === undefined ? node.offset + node.length : comma + 1, end);
		start = end;
		return { name: node.value, token, before, left, right, lineComment, comma };
	});
	return { items, end: start };
}

/** Move original tokens, including comments, leaving the surrounding document intact.
 * Closing a section removes just its name and the necessary delimiter. Its notes stay.
 */
export function editSectionList(source, path, next) {
	const tree = parseTree(source, [], { allowTrailingComma: true });
	const array = findNodeAtLocation(tree, path);
	if (array?.type !== 'array') return;
	const { items, end } = piecesOf(source, array);
	const start = array.offset + 1;
	const trailing = items.at(-1)?.comma !== undefined;
	const byName = new Map(items.map((item) => [item.name, item]));
	const keep = new Set(next);
	const newline = source.includes('\r\n') ? '\r\n' : '\n';
	const indent = items[0]?.before.match(/\r?\n[ \t]*$/)?.[0] ?? (items.length ? ' ' : '');
	let body = '';
	let needsBreak = false;
	for (const [index, name] of next.entries()) {
		const item = byName.get(name);
		const gap = item?.before ?? indent;
		if (needsBreak && !gap.startsWith('\n') && !gap.startsWith('\r')) body += newline;
		body += gap + (item?.token ?? JSON.stringify(name)) + (item?.left ?? '');
		if (trailing || index + 1 < next.length) body += ',';
		body += item?.right ?? '';
		needsBreak = item?.lineComment;
	}
	for (const item of items) {
		if (keep.has(item.name)) continue;
		const notes = item.before + item.left + item.right;
		if (!notes.trim()) continue;
		if (needsBreak) body += newline;
		body += notes;
		needsBreak = item.lineComment;
	}
	if (needsBreak && !['\r', '\n'].includes(source[end])) body += newline;
	return replaceRange(source, start, end, body);
}
