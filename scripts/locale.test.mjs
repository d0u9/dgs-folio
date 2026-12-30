import assert from 'node:assert/strict';
import test from 'node:test';
import { messages as packageMessages } from '../packages/wechat-publisher/src/text.mjs';
import { messages } from './locale.mjs';
import { isScript, isTest, readSource, repositoryFiles, valueNames } from './source-rules.mjs';

const code = repositoryFiles().filter((file) => isScript(file) && !isTest(file));
const programs = [
	{ messages, files: code.filter((file) => file.startsWith('scripts/')) },
	{ messages: packageMessages, files: code.filter((file) => file.startsWith('packages/')) },
];
const ownErrors = ['scripts/new-content.mjs', 'scripts/wechat-draft.mjs', 'scripts/gallery-editor.mjs', 'packages/wechat-publisher/src/cli.mjs'];

const literal = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\[\s\S]|[^`\\])*`/g;

/**
 * What stands between the brackets of the call that opens just before `start`.
 * ponytail: skips strings, but not a regular expression or a template literal inside another; use a
 * parser if a call ever holds one with a bracket or a quote in it.
 */
const argumentsAt = (source, start) => {
	const next = new RegExp(`${literal.source}|[()]`, 'g');
	next.lastIndex = start;
	let depth = 1;
	for (let match = next.exec(source); match; match = next.exec(source)) {
		if (match[0] === '(') depth += 1;
		if (match[0] === ')') depth -= 1;
		if (depth === 0) return source.slice(start, match.index);
	}
	return source.slice(start);
};
const callsOf = (source, callee) => [...source.matchAll(new RegExp(`(?<![.\\w])(?:${callee})\\(`, 'g'))]
	.map((match) => argumentsAt(source, match.index + match[0].length));

/** Whether the whole of an argument is one lookup, with nothing before or after it. */
const isLookup = (argument) => argument.startsWith('text(') && argument.trim() === `text(${argumentsAt(argument, 'text('.length)})`;

/** Words written into the values of a lookup, other than keys of texts and what a value is compared with. */
const wordsIn = (values) => (values.replace(/\btext\('[^']*'/g, 'text(').replace(/[=!]==\s*'[^']*'/g, '').match(literal) ?? [])
	.filter((found) => /\p{L}/u.test(found.replace(/\$\{[^}]*\}|\\./g, '')));

// `text(help, ...)`: the help of the command that runs, named in the same file.
const helpKeys = (source) => [...source.matchAll(/\bhelp: '([\w-]+)'/g)].map(([, key]) => key);

/** The keys one lookup can name, and what is wrong with it. */
const checkLookup = (call, helps, catalog) => {
	const [, key, fixed, values = ''] = call.match(/^\s*('([^']*)'|[^,]*?)\s*(?:,([\s\S]*))?$/);
	const keys = fixed !== undefined ? [fixed] : key === 'help' ? helps : [];
	const object = values.trim().replace(/,$/, '').match(/^\{([\s\S]*)\}$/)?.[1];
	const names = valueNames((object ?? '').replace(literal, "''"));
	return { keys, faults: [
		...(keys.length ? [] : [`the key ${key} is not written out`]),
		...(values.trim() && object === undefined ? ['the values are not written out'] : []),
		...names.filter((name) => name.startsWith('...')).map((name) => `${name} hides which values are given`),
		...wordsIn(values).map((words) => `${words} belongs in the catalog`),
		...keys.flatMap((name) => (Object.hasOwn(catalog, name)
			? [...new Set([...catalog[name].matchAll(/\{(\w+)\}/g)].map(([, value]) => value))].filter((value) => !names.includes(value)).map((value) => `"${name}" needs ${value}`)
			: [`no text "${name}"`])),
	] };
};
const checkLookups = (source, catalog) => callsOf(source, 'text').map((call) => checkLookup(call, helpKeys(source), catalog));
const faultsOf = (source, catalog) => checkLookups(source, catalog).flatMap(({ faults }) => faults);

const printedWords = (source) => callsOf(source, 'print|printFailure').filter((argument) => !isLookup(argument));
const errorWords = (source) => callsOf(source, 'fail|new Error').filter((argument) => !isLookup(argument) && argument !== 'message');

test('recognises words outside the catalog, and values that are missing or cannot be seen', () => {
	const catalog = { plain: 'Hello', named: 'Hello {name}, {name} of {place}', 'a-help': 'Run {command}', 'b-help': 'Help' };
	for (const [source, faults] of [
		["text('plain')", []],
		["text('named', { name: f(a, 'x === y'.length), place })", ["'x === y' belongs in the catalog"]],
		["text('named', { name: kind === 'photo' ? `${text('plain')}\\n` : '', place, })", []],
		["text('named', { name: name ?? '(none)', place })", ["'(none)' belongs in the catalog"]],
		["text('named', { name: `${count} left`, place })", ['`${count} left` belongs in the catalog']],
		["text('named', { ...clock, place })", ['...clock hides which values are given', '"named" needs name']],
		["text('named', { nane, place })", ['"named" needs name']],
		["text('named', values)", ['the values are not written out', '"named" needs name', '"named" needs place']],
		["text('named')", ['"named" needs name', '"named" needs place']],
		["text('nope')", ['no text "nope"']],
		['text(key)', ['the key key is not written out']],
		["({ help: 'a-help' }); ({ help: 'b-help' }); text(help, { command })", []],
		["({ help: 'a-help' }); ({ help: 'b-help' }); text(help)", ['"a-help" needs command']],
		["({ help: 'a-help' }); text(help, { comand })", ['"a-help" needs command']],
		["({ help: 'c-help' }); text(help, { command })", ['no text "c-help"']],
	]) assert.deepEqual(faultsOf(source, catalog), faults, source);

	for (const line of ["print(text('plain'));", "printFailure(text('named', { name: ')', place: f(1) }));"]) assert.deepEqual(printedWords(line), [], line);
	for (const line of ["print('Bye');", "print(text('plain') + ' Bye');", "print('Oh. ' + text('plain'));", "printFailure(`${text('plain')} Bye`);", "print(text('plain'), 'Bye');"]) {
		assert.equal(printedWords(line).length, 1, line);
	}
	assert.deepEqual(errorWords("fail(text('plain')); throw new Error(message);"), []);
	for (const line of ["fail('Bye');", "fail(text('plain') + ' Bye');", "throw new Error(`${text('plain')} Bye`);"]) assert.equal(errorWords(line).length, 1, line);
});

test('every text a command names is in its catalog, with its values, and none is unused', () => {
	for (const program of programs) {
		const lookups = program.files.flatMap((file) => checkLookups(readSource(file), program.messages).map((lookup) => ({ file, ...lookup })));
		assert.ok(lookups.length > 10);
		assert.deepEqual(lookups.flatMap(({ file, faults }) => faults.map((fault) => `${file}: ${fault}`)), []);
		const used = new Set(lookups.flatMap(({ keys }) => keys));
		assert.deepEqual(Object.keys(program.messages).filter((key) => !used.has(key)), []);
	}
});

test('commands print only what they look up', () => {
	const printed = code.filter((file) => /^(?:scripts|packages)\//.test(file) && !file.endsWith('/output.mjs'))
		.flatMap((file) => printedWords(readSource(file)).map((argument) => `${file}: ${argument}`));
	// The stack of a fault in the build is not a text.
	assert.deepEqual(printed, ['scripts/optimize-dist.mjs: error.stack']);
});

test('the commands look up the texts of their own errors', () => {
	for (const file of ownErrors) assert.deepEqual(errorWords(readSource(file)), [], file);
});
