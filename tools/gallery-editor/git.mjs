import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** The only place the Editor starts a process. Every function runs git in `root`. */
export const createGit = (root) => {
	const git = async (...args) => (await execFileAsync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 20_000_000 })).stdout.trimEnd();
	const gitBuffer = async (...args) => (await execFileAsync('git', args, { cwd: root, encoding: 'buffer', maxBuffer: 80_000_000 })).stdout;
	// Git exits 1 to answer "no" and with anything else when the command itself failed.
	const gitAgrees = async (...args) => {
		try {
			await git(...args);
			return true;
		} catch (error) {
			if (error.code === 1) return false;
			throw error;
		}
	};
	const revisionExists = (revision) => gitAgrees('rev-parse', '--verify', '--quiet', revision);
	return { git, gitBuffer, gitAgrees, revisionExists };
};
