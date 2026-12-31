import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { siteConfigText } from '../../../scripts/test-site.mjs';

const editorDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repository = path.resolve(editorDirectory, '../..');

const page = (title) => `---\ntitle: ${title}\ndescription: Invented.\n---\n\nBody of ${title}.\n`;
const gallery = `{
  // A comment.
  "cover": "01.jpg",
  "images": [
    { "src": "02.jpg", "en": { "description": "Second" } },
    { "src": "01.jpg" }
  ]
}
`;
const files = {
	'content/site.config.jsonc': siteConfigText().replace('{\n', '{\n  // A comment.\n'),
	'content/about/about.en.json': '{}\n',
	'content/about/about.zh.json': '{}\n',
	'content/writing/260101-first/index.md': '---\ndate: 2026-01-01T00:00:00+10:00\ndraft: true\n---\n',
	'content/writing/260101-first/en.md': page('First'),
	'content/writing/260101-first/zh.md': page('First in Chinese'),
	'content/writing/260101-first/images/01.jpg': 'one',
	'content/journal/2026/260102-0304/index.md': '---\ndate: 2026-01-02T03:04:00+10:00\n---\n',
	'content/journal/2026/260102-0304/en.md': 'Entry.\n',
	'content/journal/2026/260102-0304/zh.md': 'Entry.\n',
	'content/collection/example/index.md': '---\ntitle: Example\n---\n',
	'content/collection/example/gallery.jsonc': gallery,
	'content/collection/example/images/01.jpg': 'one',
	'content/collection/example/images/02.jpg': 'two',
};

/** Gives a repository an empty remote, and pushes to it what another computer would. */
const remoteFor = (t, root, git) => {
	const remote = path.join(root, '.git/remote.git');
	return {
		addRemote: () => {
			git('init', '--quiet', '--bare', '--initial-branch=main', remote);
			git('remote', 'add', 'origin', remote);
		},
		pushElsewhere: async (file, source) => {
			const other = await mkdtemp(path.join(tmpdir(), 'editor-other-'));
			t.after(() => rm(other, { recursive: true, force: true }));
			git('clone', '--quiet', remote, other);
			await mkdir(path.dirname(path.join(other, file)), { recursive: true });
			await writeFile(path.join(other, file), source);
			git('-C', other, 'add', '--', file);
			git('-C', other, 'commit', '--quiet', '-m', 'Elsewhere');
			git('-C', other, 'push', '--quiet');
		},
	};
};

// Keep the origin while replacing the server that registered the live routes.
const restartServer = async (server, handler) => {
	const { port } = server.address();
	await new Promise((done) => { server.close(done); server.closeAllConnections(); });
	server.removeAllListeners('request');
	server.on('request', handler);
	await new Promise((done) => server.listen(port, '127.0.0.1', done));
};

/**
 * A throwaway repository holding a copy of the Editor and invented content. Running
 * root from its own location, so running the copy keeps every write inside the temporary directory.
 * `extra` adds files to them.
 */
export const startEditor = async (t, { base = '/', extra = {}, navigation } = {}) => {
	const root = await mkdtemp(path.join(tmpdir(), 'editor-test-'));
	t.after(() => rm(root, { recursive: true, force: true }));
	await cp(editorDirectory, path.join(root, 'tools/gallery-editor'), { recursive: true });
	await cp(path.join(repository, 'example/templates'), path.join(root, 'templates'), { recursive: true });
	await symlink(path.join(repository, 'node_modules'), path.join(root, 'node_modules'));
	await mkdir(path.join(root, 'src/lib'), { recursive: true });
	for (const file of ['file-store.mjs', 'frontmatter.mjs', 'home-blog.mjs', 'home-photography.mjs', 'homepage.mjs', 'jsonc.mjs', 'language-path.mjs', 'new-bundle.mjs', 'navigation.mjs', 'page-address.mjs', 'provenance.mjs', 'published-tags.mjs', 'site-logo.mjs', 'site-schema.mjs', 'texts.mjs', 'writing-slug.mjs', 'zoned-time.mjs']) await cp(path.join(repository, 'src/lib', file), path.join(root, 'src/lib', file));
	for (const [file, source] of Object.entries({ ...files, ...extra })) {
		await mkdir(path.dirname(path.join(root, file)), { recursive: true });
		await writeFile(path.join(root, file), source);
	}
	const git = (...args) => execFileSync('git', ['-c', 'user.name=alice', '-c', 'user.email=alice@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' });
	git('init', '--quiet', '--initial-branch=main');
	git('add', 'content', 'src', 'templates');
	git('commit', '--quiet', '-m', 'Start');

	const { createEditorMiddleware } = await import(pathToFileURL(path.join(root, 'tools/gallery-editor/server.mjs')).href);
	const middleware = (menu) => createEditorMiddleware({ base, root, navigation: menu });
	const server = createServer(middleware(navigation));
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
	const origin = `http://127.0.0.1:${server.address().port}`;
	const call = async (url, options) => {
		const response = await fetch(`${origin}${url}`, options);
		return { status: response.status, body: await response.json() };
	};
	// Sends the body as separate chunks, so a test decides where the server sees it cut.
	const postChunks = (url, chunks) => new Promise((resolve, reject) => {
		const request = httpRequest(`${origin}${url}`, { method: 'POST' }, async (response) => {
			resolve({ status: response.statusCode, body: JSON.parse(Buffer.concat(await response.toArray()).toString('utf8')) });
		});
		request.on('error', reject);
		request.setNoDelay(true);
		(async () => {
			for (const chunk of chunks) {
				request.write(chunk);
				await new Promise((next) => setTimeout(next, 50));
			}
			request.end();
		})();
	});
	return {
		origin,
		restart: (menu) => restartServer(server, middleware(menu)),
		root,
		git,
		...remoteFor(t, root, git),
		request: (url, options) => fetch(`${origin}${url}`, { redirect: 'manual', ...options }),
		get: (url) => call(url),
		post: (url, body) => call(url, { method: 'POST', body: JSON.stringify(body) }),
		postChunks,
		read: (file) => readFile(path.join(root, file), 'utf8'),
		write: (file, source) => writeFile(path.join(root, file), source),
	};
};
