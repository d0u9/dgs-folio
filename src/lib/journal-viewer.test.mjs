import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import test from 'node:test';
import { needsChrome, openPage } from '../../scripts/test-chrome.mjs';

const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"/>')}`;
const button = (alt) => `<button data-journal-image-button data-viewer-srcset="${image} 300w"><img src="${image}" width="300" height="200" alt="${alt}"></button>`;
const page = `<!doctype html><div class="journal-stream">${button('One')}${button('Two')}
	<dialog data-journal-viewer style="width:600px;height:500px;padding:50px">
		<button data-viewer-close>Close</button><div data-viewer-photo style="width:400px;height:400px"></div>
	</dialog></div>
	<script type="module">
		import { bindJournalViewers } from '/journal-viewer.mjs';
		bindJournalViewers();
		bindJournalViewers();
		document.documentElement.dataset.ready = '';
	</script>`;

const open = async (t) => {
	const server = createServer(async (request, response) => {
		const script = request.url.endsWith('.mjs');
		response.writeHead(200, { 'content-type': script ? 'text/javascript' : 'text/html' });
		response.end(script ? await readFile(new URL('./journal-viewer.mjs', import.meta.url)) : page);
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	t.after(() => { server.close(); server.closeAllConnections(); });
	const evaluate = await openPage(t, `http://127.0.0.1:${server.address().port}/`);
	await evaluate(async () => {
		window.settle = () => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve))); });
		while (!('ready' in document.documentElement.dataset)) await window.settle();
		window.viewer = document.querySelector('dialog');
		window.photo = document.querySelector('[data-viewer-photo]');
		window.buttons = [...document.querySelectorAll('[data-journal-image-button]')];
		window.press = async (target, detail = 1) => {
			target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
			await window.settle();
		};
	});
	return evaluate;
};

test('enlarges a photograph and closes from the photograph, the backdrop and the button', needsChrome, async (t) => {
	const evaluate = await open(t);
	const states = await evaluate(async () => {
		const result = [];
		for (const closer of [() => photo.querySelector('img'), () => viewer, () => viewer.querySelector('[data-viewer-close]')]) {
			await press(buttons[1]);
			result.push([viewer.open, photo.querySelectorAll('img').length, photo.querySelector('img').alt]);
			await press(photo);
			result.push(viewer.open);
			await press(closer());
			result.push([viewer.open, photo.childElementCount]);
		}
		return result;
	});
	assert.deepEqual(states, Array.from({ length: 3 }, () => [[true, 1, 'Two'], true, [false, 0]]).flat());
});

test('asks for the width the photograph occupies and never for a smaller one', needsChrome, async (t) => {
	const evaluate = await open(t);
	const sizes = await evaluate(async () => {
		const result = [];
		const resize = async (width, height) => { Object.assign(photo.style, { width, height }); await settle(); result.push(photo.querySelector('img').sizes); };
		await press(buttons[0]);
		result.push(photo.querySelector('img').sizes);
		await resize('500px', '400px');
		await resize('300px', '400px');
		await resize('900px', '400px');
		viewer.close();
		Object.assign(photo.style, { width: '200px', height: '400px' });
		await settle();
		await press(buttons[0]);
		result.push(photo.querySelector('img').sizes);
		return result;
	});
	assert.deepEqual(sizes, ['400px', '500px', '500px', '600px', '200px']);
});

test('mutes the focus ring only for a viewer opened with a pointer, until focus leaves', needsChrome, async (t) => {
	const evaluate = await open(t);
	const quiet = await evaluate(async () => {
		const result = [];
		for (const detail of [1, 0]) {
			buttons[0].focus();
			await press(buttons[0], detail);
			viewer.close();
			await settle();
			result.push('quietFocus' in buttons[0].dataset);
			buttons[0].blur();
			result.push('quietFocus' in buttons[0].dataset);
		}
		return result;
	});
	assert.deepEqual(quiet, [true, false, false, false]);
});
