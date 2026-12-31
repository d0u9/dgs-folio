import { fileURLToPath } from 'node:url';
import { createEditorMiddleware } from './server.mjs';

/**
 * Mount the local content editor on the Astro dev server at `base`, for the site Astro runs on.
 *
 * `astro:server:setup` only runs for `astro dev`, and the editor lives outside `src/pages/`,
 * so neither the UI nor its write API can reach a production build.
 */
export default function contentEditor({ base = '/editor', navigation } = {}) {
	let root;
	return {
		name: 'content-editor',
		hooks: {
			'astro:config:done': ({ config }) => { root = fileURLToPath(config.root); },
			'astro:server:setup': ({ server, logger }) => {
				server.middlewares.use(createEditorMiddleware({ base, root, navigation }));
				logger.info(`Content editor mounted at ${base}/`);
			},
		},
	};
}
