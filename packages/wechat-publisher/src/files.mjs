import { stat } from 'node:fs/promises';

/** Whether something is at `path`. A failure other than its absence still reaches the caller. */
export const exists = async (path) => {
	try {
		await stat(path);
		return true;
	} catch (error) {
		if (error?.code === 'ENOENT') return false;
		throw error;
	}
};
