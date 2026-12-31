import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { isIndexed } from './indexing.mjs';

test('a page says itself whether search engines may list it', async (t) => {
	const root = await mkdtemp(join(tmpdir(), 'folio-indexing-'));
	t.after(() => rm(root, { recursive: true, force: true }));
	const dist = pathToFileURL(`${root}/`);
	const pages = { '': '<p>noindex</p>', 'kept/': '<meta name="robots" content="noindex, nofollow">', '\u6ce2/': '<title>Wave</title>' };
	for (const [name, html] of Object.entries(pages)) {
		await mkdir(join(root, name), { recursive: true });
		await writeFile(join(root, name, 'index.html'), html);
	}
	const found = Object.keys(pages).map((name) => isIndexed(dist, new URL(name, 'https://example.com/').href));
	assert.deepEqual(found, [true, false, true]);
	assert.throws(() => isIndexed(dist, 'https://example.com/missing/'), { code: 'ENOENT' });
});
