import { parse, printParseErrorCode } from 'jsonc-parser';

/**
 * Parse a raw JSONC file and report every syntax error with its byte offset.
 *
 * @template T
 * @param {string} source
 * @param {string} filename
 * @returns {T}
 */
export const parseJsonc = (source, filename) => {
	/** @type {import('jsonc-parser').ParseError[]} */
	const errors = [];
	const value = parse(source, errors, { allowTrailingComma: true });
	if (errors.length > 0) {
		const details = errors
			.map(({ error, offset }) => `${printParseErrorCode(error)} at offset ${offset}`)
			.join(', ');
		throw new Error(`Invalid JSONC in ${filename}: ${details}`);
	}
	return value;
};
