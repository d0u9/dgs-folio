// JSON with comments as someone types it: read as far as it goes, and told apart when it is broken.
import { readFile } from 'node:fs/promises';
import { parse } from 'jsonc-parser';
import { unlessMissing } from '../../src/lib/file-store.mjs';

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
