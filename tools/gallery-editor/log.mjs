// The Editor's log, for the server and for the page: the only place that knows how and where a
// record is written. It takes what nobody foresaw, not what the page already explains.
const levels = ['debug', 'info', 'warn', 'error'];

/** One function per level. Records below `level` are dropped; `write` gets the others. */
export const createLog = ({ level, write }) => {
	const lowest = levels.indexOf(level);
	if (lowest < 0) throw new Error(`Unknown log level: ${level}. Use ${levels.join(', ')}.`);
	return Object.fromEntries(levels.map((name, rank) => [name, (message, fields = {}) => {
		if (rank >= lowest) write(name, message, fields);
	}]));
};

/** One JSON object a line on standard error, so records never mix into a program's output. */
export const toStandardError = (level, message, fields) => {
	console.error(JSON.stringify({ time: new Date().toISOString(), level, message, ...fields }));
};
export const toBrowserConsole = (level, message, fields) => { console[level](message, fields); };

/**
 * Whether an error is one nobody foresaw. Refusals, git and the file system fail with a plain
 * `Error` or an `EditorError`, whose text says it all; the language's own types (`TypeError`, a
 * failed `fetch` included) mean a fault.
 */
export const isFault = (error) => !['Error', 'EditorError'].includes(error?.constructor?.name);

/** What a fault leaves behind. Its text stays out: it can quote a request or a file. */
export const faultFields = (error) => {
	const frames = String(error?.stack ?? '').replace(String(error?.message), '');
	return {
		type: error?.name ?? typeof error,
		code: error?.code,
		cause: error?.cause?.code,
		at: frames.split('\n').map((line) => line.trim()).filter((line) => line.startsWith('at ')),
	};
};
