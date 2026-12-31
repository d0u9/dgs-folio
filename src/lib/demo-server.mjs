// How the examples of Writing are kept apart from the site: what their frame may do, and how the
// development server sends their files.
import { extname } from 'node:path';
import { demosAddress } from './page-address.mjs';

/** What an example may do in its frame. `example/public/_headers` says the same to a host. */
export const demoSandbox = 'allow-scripts allow-forms';

// In the code because it is a standard and no choice of a site; only the development server reads it.
const contentTypes = {
	'.avif': 'image/avif', '.css': 'text/css; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.gif': 'image/gif',
	'.html': 'text/html; charset=utf-8', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.js': 'text/javascript; charset=utf-8',
	'.json': 'application/json', '.mjs': 'text/javascript; charset=utf-8', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4',
	'.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm',
	'.webm': 'video/webm', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

// An encoded slash, backslash or dot could lead out of `/demos/` once a server decodes it.
/** @param {string} url */
export const isDemoAddress = (url) => {
	const [path] = url.split(/[?#]/);
	return path.startsWith(demosAddress) && !/%(?:2e|2f|5c)|\\|\/\.{1,2}(?:\/|$)/i.test(path);
};

/** What the development server sends with a file; a host sends headers of its own. The frame has no
 * origin, so its modules and requests need CORS even for files beside them.
 * @param {string} file */
export const demoHeaders = (file) => ({
	'Content-Type': contentTypes[extname(file).toLowerCase()] ?? 'application/octet-stream',
	'Access-Control-Allow-Origin': '*',
	'Content-Security-Policy': `sandbox ${demoSandbox}`,
});

/** Lets the frame of an example load its files from the development server. Astro and Vite refuse every
 * request of another origin there, to keep the source of the site from other websites, and a sandboxed
 * frame counts as one. Only the addresses of examples pass, and a host would publish those to anyone.
 * The listener runs before the server's own, whatever checks that one holds and in whatever order.
 * @returns {import('vite').Plugin} */
export const demosOnDevelopmentServer = () => ({
	name: 'framework-demos',
	configureServer: ({ httpServer }) => {
		httpServer?.prependListener('request', ({ url, headers }) => {
			if (isDemoAddress(url)) headers['sec-fetch-site'] = 'same-origin';
		});
	},
});
