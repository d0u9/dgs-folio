import { request, text } from './server.js';

/** Says in every workspace which files the Editor could only read in part. */
export const showBrokenConfigs = async () => {
	const notice = document.querySelector('#broken-configs');
	try {
		const files = await request('/api/configs/broken');
		notice.hidden = files.length === 0;
		notice.textContent = files.length ? text('broken-configs', { names: files.join('、') }) : '';
	} catch (error) {
		notice.hidden = false;
		notice.textContent = error.message;
	}
};
