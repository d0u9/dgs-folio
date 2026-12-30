import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import path from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'gallery-editor.mjs');

test('says in one line that the port is taken', async (t) => {
	const other = createServer();
	await new Promise((resolve) => { other.listen(0, '127.0.0.1', resolve); });
	t.after(() => other.close());
	const { port } = other.address();
	const run = promisify(execFile)(process.execPath, [script], { env: { ...process.env, GALLERY_EDITOR_PORT: String(port) }, timeout: 20_000 });
	await assert.rejects(run, { code: 1, stdout: '', stderr: `Error: listen EADDRINUSE: address already in use 127.0.0.1:${port}\n` });
});

// Makes the server fail once it is running, as it does when the system has no file handles left.
const failLater = `import http from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
const { createServer } = http;
http.createServer = (...options) => createServer(...options).once('listening', function () {
	setTimeout(() => this.emit('error', new Error('invented failure')), 50);
});
syncBuiltinESMExports();`;

test('does not hide an error of the running server', async () => {
	const preload = `data:text/javascript,${encodeURIComponent(failLater)}`;
	const run = promisify(execFile)(process.execPath, ['--import', preload, script], { env: { ...process.env, GALLERY_EDITOR_PORT: '0' }, timeout: 20_000 });
	await assert.rejects(run, { code: 1, stdout: /^Content editor: /, stderr: /Error: invented failure/ });
});
