// What the guard tests share: which files the repository holds, and how a rule is read off a source
// file. Used by tests only.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const readSource = (file) => readFileSync(path.join(root, file), 'utf8');

/** Every file git tracks or would add, without symbolic links; with the content and `public/` of the example only on request. */
export const repositoryFiles = ({ content = false } = {}) => execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
	.split('\0')
	.filter((file) => file && (content || !/^example\/(?:content|public)\//.test(file)) && existsSync(path.join(root, file)) && lstatSync(path.join(root, file)).isFile());

export const isImage = (file) => /\.(?:avif|gif|ico|jpe?g|png|webp)$/.test(file);
export const isTest = (file) => /(?:^|\/)test\/|\.test\.mjs$/.test(file);
export const isScript = (file) => /\.(?:[cm]?[jt]s|astro)$/.test(file);

/** The modules a source file names in an `import`, an `export ... from`, an `import()` or a `require()`. */
export const importsOf = (source) => [...source.matchAll(/(?:\bfrom|^\s*import)\s*(['"])([^'"\n]+)\1|\b(?:import|require)\(\s*(['"`])([^'"`\n]+)\3/gm)]
	.map(([, , fixed, , called]) => fixed ?? called);

/** The same for a file of the repository, with each relative import as a path from the root. */
export const importedBy = (file) => importsOf(readSource(file)).map((name) => (name.startsWith('.') ? path.join(path.dirname(file), name) : name));

const reads = new Set(['readFile', 'readFileSync', 'readdir', 'readdirSync', 'realpathSync', 'stat', 'existsSync']);

/** Whether a source file can change files: it names `fs` other than to import reading functions from it. */
export const canChangeFiles = (source) => {
	const mentions = source.match(/(['"`])(?:node:)?fs(?:\/promises)?\1/g) ?? [];
	const reading = [...source.matchAll(/^import\s*\{([^}]*)\}\s*from\s*(['"])(?:node:)?fs(?:\/promises)?\2/gm)]
		.filter(([, names]) => names.split(',').map((name) => name.trim()).filter(Boolean).every((name) => reads.has(name)));
	return mentions.length > reading.length;
};
export const canStartProcesses = (source) => /(['"`])(?:node:)?child_process\1/.test(source);

// Comments, strings and regular expressions, which can hold a lone backtick, and then template literals.
const token = /\/\/.*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|(?<=[(=,:!&|?[]\s*)\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/|`(?:\\[\s\S]|[^`\\])*`/g;
/** The names of the values in the source of an object literal, whatever their own source mentions. */
export const valueNames = (source) => {
	let depth = 0;
	const flat = [...source].filter((character) => {
		if (')]}'.includes(character)) depth -= 1;
		const outside = depth === 0;
		if ('([{'.includes(character)) depth += 1;
		return outside && !'()[]{}'.includes(character);
	}).join('');
	return flat.split(',').map((part) => part.split(':')[0].trim()).filter(Boolean);
};

const indentOf = (line) => line.match(/^\s*/)[0].length;
const closes = (line) => /^\s*[)}\]]/.test(line);
const isOther = (line) => !line.trim() || closes(line) || /^\s*(?:\/\/|\/?\*|(?:if|for|while|switch|try|do)\b)/.test(line);
const startsFunction = (line) => /=>|\bfunction\b/.test(line)
	|| /^\s*(?:(?:export|default|public|private|protected|async|static|get|set)\s+)*\*?\s*[#\w$]+\s*(?:<[^>]*>)?\(.*\)\s*(?::.*)?\{\s*(?:\/\/.*)?$/.test(line);
// `) {`, `}) => {` or `): Type {`, after a signature that takes several lines.
const endsSignature = (line) => /^\s*[)}\]]+.*(?:=>|\)\s*(?::.*)?\{\s*(?:\/\/.*)?$)/.test(line) || /^\s*\)\s*(?::.*)?\{/.test(line);

/**
 * The functions longer than `limit` lines, from the signature to the last line of the body.
 * ponytail: read off the indentation, which this repository keeps consistent; no parser is a direct
 * dependency. What is unclear counts as part of the function, so a mistake is a false alarm.
 */
export const longFunctions = (source, limit) => {
	// The text of a template literal has an indentation of its own, which says nothing here.
	const lines = source.replace(token, (text) => (text.startsWith('`') ? text.replaceAll('\n', `\n${'\t'.repeat(99)}`) : text)).split('\n');
	const found = [];
	for (const [start, line] of lines.entries()) {
		if (isOther(line)) continue;
		const level = indentOf(line);
		let isFunction = startsFunction(line);
		let last = start;
		for (let next = start + 1; next < lines.length; next += 1) {
			if (!lines[next].trim()) continue;
			const indent = indentOf(lines[next]);
			if (indent < level || (indent === level && !closes(lines[next]))) break;
			if (indent === level && endsSignature(lines[next])) isFunction = true;
			last = next;
		}
		if (isFunction && last - start + 1 > limit) found.push(`line ${start + 1}: ${last - start + 1} lines`);
	}
	return found;
};

const eastAsian = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
// These are written in their own language by design.
const authored = /(?:^|\/)locales\/|^example\/templates\/\w+\/zh\.md$|^packages\/[^/]+\/examples\//;

/** How many lines of a file hold Chinese or Japanese. A document may quote a label in backticks. */
export const foreignLines = (file) => {
	if (isTest(file) || authored.test(file)) return 0;
	const source = readSource(file);
	const text = file.endsWith('.md') ? source.replace(/```[\s\S]*?```|`[^`]*`/g, '') : source;
	return text.split('\n').filter((line) => eastAsian.test(line)).length;
};

/** The files among `files` that hold Chinese or Japanese outside the places made for it, with their line counts. */
export const foreignFiles = (files) => Object.fromEntries(files
	.filter((file) => !isImage(file))
	.map((file) => [file, foreignLines(file)])
	.filter(([, count]) => count > 0));
