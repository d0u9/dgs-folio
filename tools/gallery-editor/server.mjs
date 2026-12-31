import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { FileStore } from '../../src/lib/file-store.mjs';
import { textsFrom } from '../../src/lib/texts.mjs';
import { ConfigRoutes } from './config-routes.mjs';
import { ContentRoutes } from './content-routes.mjs';
import { answerTo } from './errors.mjs';
import { GalleryRoutes } from './gallery-routes.mjs';
import { createGit } from './git.mjs';
import { GitRoutes } from './git-routes.mjs';
import { requireLocalRequest, sendJson } from './http.mjs';
import { readSite } from './jsonc-source.mjs';
import { createLog, faultFields, isFault, toStandardError } from './log.mjs';
import { WechatRoutes } from './wechat-routes.mjs';

const logLevel = process.env.EDITOR_LOG_LEVEL || 'info';
const uiDirectory = path.dirname(fileURLToPath(import.meta.url));
const framework = path.resolve(uiDirectory, '../..');
const text = textsFrom(JSON.parse(await readFile(path.join(uiDirectory, 'locales/zh.json'), 'utf8')), { tag: 'zh-CN', name: 'locales/zh.json' });
const uiAssets = { 'index.html': 'text/html', 'app.js': 'text/javascript', 'diff.js': 'text/javascript', 'log.mjs': 'text/javascript', 'lib/frontmatter.mjs': 'text/javascript', 'lib/home-blog.mjs': 'text/javascript', 'lib/home-photography.mjs': 'text/javascript', 'lib/homepage.mjs': 'text/javascript', 'lib/language-path.mjs': 'text/javascript', 'lib/navigation.mjs': 'text/javascript', 'lib/page-address.mjs': 'text/javascript', 'lib/provenance.mjs': 'text/javascript', 'lib/published-tags.mjs': 'text/javascript', 'lib/site-logo.mjs': 'text/javascript', 'lib/texts.mjs': 'text/javascript', 'lib/writing-slug.mjs': 'text/javascript', 'lib/zoned-time.mjs': 'text/javascript', 'page/address.js': 'text/javascript', 'page/broken-configs.js': 'text/javascript', 'page/bundle-form.js': 'text/javascript', 'page/bundle.js': 'text/javascript', 'page/change-list.js': 'text/javascript', 'page/config-form.js': 'text/javascript', 'page/config-names.js': 'text/javascript', 'page/config-problems.js': 'text/javascript', 'page/config-workspace.js': 'text/javascript', 'page/content-workspace.js': 'text/javascript', 'page/date-parts.js': 'text/javascript', 'page/diff-view.js': 'text/javascript', 'page/draft.js': 'text/javascript', 'page/elements.js': 'text/javascript', 'page/entry-list.js': 'text/javascript', 'page/file-list.js': 'text/javascript', 'page/form-field.js': 'text/javascript', 'page/frontmatter-edit.js': 'text/javascript', 'page/gallery-columns.js': 'text/javascript', 'page/gallery-list.js': 'text/javascript', 'page/gallery-workspace.js': 'text/javascript', 'page/gallery.js': 'text/javascript', 'page/history.js': 'text/javascript', 'page/homepage-choice.js': 'text/javascript', 'page/image-panel.js': 'text/javascript', 'page/latest.js': 'text/javascript', 'page/line-numbers.js': 'text/javascript', 'page/log.js': 'text/javascript', 'page/markdown-editors.js': 'text/javascript', 'page/offered-settings.js': 'text/javascript', 'page/panels.js': 'text/javascript', 'page/photo-drawer.js': 'text/javascript', 'page/photo-size.js': 'text/javascript', 'page/publish-workspace.js': 'text/javascript', 'page/replace-on-focus.js': 'text/javascript', 'page/resizer.js': 'text/javascript', 'page/server.js': 'text/javascript', 'page/shell.js': 'text/javascript', 'page/side-panel.js': 'text/javascript', 'page/tag-editor.js': 'text/javascript', 'page/template-workspace.js': 'text/javascript', 'page/upload.js': 'text/javascript', 'page/wechat-dialog.js': 'text/javascript', 'page/wechat-preview.js': 'text/javascript', 'style.css': 'text/css', 'locales/zh.json': 'application/json', 'editor-icon.svg': 'image/svg+xml' };
// `lib/` holds rules the website owns and the page needs too; they are served from src/lib/.
const uiAssetPath = (asset) => (asset.startsWith('lib/') ? path.join(framework, 'src', asset) : path.join(uiDirectory, asset));
// Each workspace has its own URL so a reload returns to it. They all serve the same page.
const workspaceRoutes = new Set(['collection', 'project', 'writing', 'journal', 'template', 'config', 'publish']);

/** Every endpoint, by method and path below the mount. */
const createRoutes = (root, navigation) => {
	const store = new FileStore(root, ['content', 'templates']);
	return new Map([
		new GitRoutes({ root, store, runner: createGit(root) }),
		new ContentRoutes({ root, store }),
		new ConfigRoutes({ root, store, navigation }),
		new GalleryRoutes({ root, store }),
		new WechatRoutes({ root }),
	].flatMap((concern) => concern.routes()));
};

const escapeHtml = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const sendAsset = async (response, asset, { mount, root }) => {
	const config = asset === 'index.html' ? await readSite(root) : undefined;
	const values = { logLevel, siteName: escapeHtml(config?.site?.name ?? '') };
	// Entry URLs sit below the mount, so the page needs an explicit base for `app.js`,
	// `style.css`, and the API paths the script derives from it.
	const body = asset === 'index.html'
		? (await readFile(uiAssetPath(asset), 'utf8'))
			.replace('<head>', `<head><base href="${mount}">`)
			// The page carries no text and no site name of its own.
			.replace(/\{\{([\w.-]+)\}\}/g, (_, key) => values[key] ?? escapeHtml(text(key)))
		: await readFile(uiAssetPath(asset));
	response.writeHead(200, { 'content-type': `${uiAssets[asset]}; charset=utf-8`, 'cache-control': 'no-store' });
	response.end(body);
};

/**
 * Build a Connect-style handler serving the editor UI and its write API under `base`,
 * for the site in the directory `root`.
 * Requests outside `base` are passed to `next()`, so the Astro dev server keeps its own routes.
 */
export const createEditorMiddleware = ({ base = '/', root, navigation }) => {
	const mount = base.endsWith('/') ? base : `${base}/`;
	const log = createLog({ level: logLevel, write: toStandardError });
	const routes = createRoutes(root, navigation);
	return async (request, response, next = () => sendJson(response, 404, { error: 'Not found' })) => {
		try {
			const url = new URL(request.url, 'http://127.0.0.1');
			if (mount !== '/' && url.pathname === mount.slice(0, -1)) {
				response.writeHead(302, { location: mount });
				return response.end();
			}
			if (!url.pathname.startsWith(mount)) return next();
			requireLocalRequest(request);
			const route = `/${url.pathname.slice(mount.length)}`;

			const handler = routes.get(`${request.method} ${route}`);
			// Awaited here so that a handler's rejection reaches the catch below.
			if (handler) return await handler({ request, response, url });

			// Keep workspace and entry URLs free of a trailing slash so the address stays canonical.
			const trimmed = route.slice(1).replace(/\/$/, '');
			// A page address is `<workspace>` or `<workspace>/<entry id>`; the id may itself contain a
			// directory, as Journal ids do (`journal/2026/260822-0131`).
			const isPageRoute = workspaceRoutes.has(trimmed.split('/')[0]);
			if (route.endsWith('/') && route !== '/' && isPageRoute) {
				response.writeHead(302, { location: `${mount}${trimmed}` });
				return response.end();
			}
			const asset = route === '/' || isPageRoute ? 'index.html' : route.slice(1);
			if (!Object.hasOwn(uiAssets, asset)) return next();
			await sendAsset(response, asset, { mount, root });
		} catch (error) {
			// The address without its query, which can carry what was typed.
			if (isFault(error)) log.error('Unexpected error', { route: `${request.method} ${request.url.split('?')[0]}`, ...faultFields(error) });
			const { status, body } = answerTo(error);
			sendJson(response, status, body);
		}
	};
};
