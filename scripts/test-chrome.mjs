import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const executable = [
	process.env.CHROME_PATH,
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome',
	'/usr/bin/chromium',
].find((candidate) => candidate && existsSync(candidate));

/** Options for a test that needs a browser: it is skipped, visibly, where there is none. */
export const needsChrome = { skip: executable ? false : 'Chrome was not found; set CHROME_PATH', timeout: 60_000 };

// Chrome writes the port it chose into its profile once it listens. The first start on a busy machine can take
// longer than ten seconds.
const readPort = async (profile) => {
	for (let attempt = 0; attempt < 600; attempt += 1) {
		const port = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0];
		if (port) return port;
		await sleep(50);
	}
	throw new Error('Chrome did not start');
};

const connect = async (url) => {
	const socket = new WebSocket(url);
	await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('Cannot reach Chrome')); });
	const pending = new Map();
	const loaded = Promise.withResolvers();
	let sequence = 0;
	socket.onmessage = ({ data }) => {
		const { id, method, result, error } = JSON.parse(data);
		if (method === 'Page.loadEventFired') loaded.resolve();
		pending.get(id)?.(error ? { exceptionDetails: { text: error.message } } : result);
		pending.delete(id);
	};
	const send = (method, params) => new Promise((resolve) => {
		sequence += 1;
		pending.set(sequence, resolve);
		socket.send(JSON.stringify({ id: sequence, method, params }));
	});
	return { send, loaded: loaded.promise };
};

/**
 * Opens `url` in a headless Chrome with a throwaway profile and returns `evaluate`, which runs a
 * function inside the page and resolves with what it returns. Everything is removed after the test.
 */
export const openPage = async (t, url) => {
	const profile = await mkdtemp(path.join(tmpdir(), 'chrome-test-'));
	const chrome = spawn(executable, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--use-mock-keychain', '--window-size=1200,800', 'about:blank'], { stdio: 'ignore' });
	const exited = new Promise((resolve) => chrome.once('exit', resolve));
	t.after(async () => {
		chrome.kill();
		await exited;
		await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
	});
	const targets = await (await fetch(`http://127.0.0.1:${await readPort(profile)}/json`)).json();
	const { send, loaded } = await connect(targets.find(({ type }) => type === 'page').webSocketDebuggerUrl);
	await send('Page.enable');
	// Focus and blur events fire only on a page that has the focus, which a headless one lacks.
	await send('Emulation.setFocusEmulationEnabled', { enabled: true });
	await send('Page.navigate', { url });
	await loaded;
	return async (run, ...args) => {
		const { result, exceptionDetails } = await send('Runtime.evaluate', {
			expression: `(${run})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: true,
		});
		if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
		return result.value;
	};
};
