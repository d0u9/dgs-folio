import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { findCover, listTranslations, resolveArticle } from '../src/bundle.mjs';

const withBundle = async (files, body) => {
	const directory = await mkdtemp(join(tmpdir(), 'wechat-bundle-'));
	try {
		for (const [name, contents] of Object.entries(files)) {
			const path = join(directory, name);
			await mkdir(join(path, '..'), { recursive: true });
			await writeFile(path, contents);
		}
		return await body(directory);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
};

const INDEX = '---\ncover: ./images/cover.jpg\nauthor: Shared Author\n---\n';
const ARTICLE = '---\ntitle: T\ndescription: D\n---\n\nBody.\n';

test('lists the translations in a bundle, ignoring the shared index', async () => {
	await withBundle({ 'index.md': INDEX, 'zh.md': ARTICLE, 'en.md': ARTICLE }, async (directory) => {
		assert.deepEqual(await listTranslations(directory), ['en', 'zh']);
	});
});

test('picks the requested translation out of a bundle', async () => {
	await withBundle({ 'index.md': INDEX, 'zh.md': ARTICLE, 'en.md': ARTICLE }, async (directory) => {
		const located = await resolveArticle(directory, { lang: 'en' });
		assert.equal(located.markdownPath, join(directory, 'en.md'));
		assert.equal(located.baseDir, directory);
		assert.equal(located.shared.cover, './images/cover.jpg');
		assert.equal(located.isBundle, true);
	});
});

test('takes the only translation when a bundle has one', async () => {
	await withBundle({ 'index.md': INDEX, 'zh.md': ARTICLE }, async (directory) => {
		const located = await resolveArticle(directory);
		assert.equal(located.markdownPath, join(directory, 'zh.md'));
		assert.equal(located.lang, 'zh');
	});
});

test('refuses to guess between several translations', async () => {
	await withBundle({ 'index.md': INDEX, 'zh.md': ARTICLE, 'en.md': ARTICLE }, async (directory) => {
		await assert.rejects(() => resolveArticle(directory), /several translations \(en, zh\)/);
	});
});

test('names the translations a bundle actually has', async () => {
	await withBundle({ 'index.md': INDEX, 'zh.md': ARTICLE }, async (directory) => {
		await assert.rejects(() => resolveArticle(directory, { lang: 'en' }), /has no en\.md.*It holds: zh/s);
	});
});

test('reads the shared index even when pointed at one translation', async () => {
	await withBundle({ 'index.md': INDEX, 'zh.md': ARTICLE }, async (directory) => {
		const located = await resolveArticle(join(directory, 'zh.md'));
		assert.equal(located.shared.author, 'Shared Author');
		assert.equal(located.isBundle, false);
		assert.equal(located.baseDir, directory);
	});
});

test('treats a lone Markdown file as having nothing shared', async () => {
	await withBundle({ 'post.md': ARTICLE }, async (directory) => {
		const located = await resolveArticle(join(directory, 'post.md'));
		assert.deepEqual(located.shared, {});
	});
});

test('says so when the path does not exist', async () => {
	await assert.rejects(() => resolveArticle('/definitely/not/here'), /No such file or folder/);
});

test('prefers the command line, then the article, then the bundle, then the conventional file', async () => {
	await withBundle({
		'images/cover.jpg': 'x',
		'images/shared.jpg': 'x',
		'images/own.jpg': 'x',
		'override.jpg': 'x',
	}, async (directory) => {
		const base = { baseDir: directory };
		assert.equal(
			await findCover({ ...base, override: join(directory, 'override.jpg'), articleCover: './images/own.jpg', sharedCover: './images/shared.jpg' }),
			join(directory, 'override.jpg'),
		);
		assert.equal(
			await findCover({ ...base, articleCover: './images/own.jpg', sharedCover: './images/shared.jpg' }),
			join(directory, 'images/own.jpg'),
		);
		assert.equal(
			await findCover({ ...base, sharedCover: './images/shared.jpg' }),
			join(directory, 'images/shared.jpg'),
		);
		// Nothing declared anywhere: fall back to the conventional path.
		assert.equal(await findCover(base), join(directory, 'images/cover.jpg'));
	});
});

test('reports a declared cover that is not there, rather than falling through', async () => {
	await withBundle({ 'images/cover.jpg': 'x' }, async (directory) => {
		await assert.rejects(
			() => findCover({ baseDir: directory, sharedCover: './images/missing.jpg' }),
			{ code: 'cover-not-found', declaredIn: 'shared', path: join(directory, 'images/missing.jpg'), message: /Cover image not found/ },
		);
		await assert.rejects(() => findCover({ baseDir: directory, articleCover: './images/missing.jpg' }), { declaredIn: 'article' });
	});
});

test('returns nothing when a bundle has no cover at all', async () => {
	await withBundle({ 'zh.md': ARTICLE }, async (directory) => {
		assert.equal(await findCover({ baseDir: directory }), undefined);
	});
});
