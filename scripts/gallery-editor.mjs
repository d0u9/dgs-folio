#!/usr/bin/env node
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createEditorMiddleware } from '../tools/gallery-editor/server.mjs';
import { text } from './locale.mjs';
import { print, printFailure } from './output.mjs';

// Standalone host for the content editor, for working without the Astro dev server.
// `pnpm dev` serves the same editor at http://localhost:4321/editor/.
const host = '127.0.0.1';
const port = Number(process.env.GALLERY_EDITOR_PORT || 4174);

// `once` rejects when the server cannot start and stops listening for errors after that, so a later
// one still ends the program instead of passing unseen.
const start = async () => {
	const server = createServer(createEditorMiddleware({ base: '/', root: process.cwd() }));
	server.listen(port, host);
	await once(server, 'listening');
};

await start().then(() => {
	print(text('editor.address', { host, port }));
	print(text('editor.stop'));
}, (error) => printFailure(text('error', { message: error.message })));
