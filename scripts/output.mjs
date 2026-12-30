// What a command tells the person who ran it. Results go to standard output, the final error to
// standard error; neither is a log. `console` rather than `process.stdout.write`, because a reader
// that closes the pipe early must not turn a finished command into a failed one.
import process from 'node:process';

export const print = (text) => { console.log(text); };

/** Reports the error that ends the command. */
export const printFailure = (text) => {
	console.error(text);
	process.exitCode = 1;
};
