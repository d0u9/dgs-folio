import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const sourceDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const owner = path.join('lib', 'images.ts');

test('only lib/images.ts sizes photographs', async () => {
	const files = (await readdir(sourceDirectory, { recursive: true }))
		.filter((name) => /\.(?:astro|ts|mjs)$/.test(name) && !name.endsWith('.test.mjs'));
	assert.ok(files.includes(owner));
	for (const name of files.filter((file) => file !== owner)) {
		const source = await readFile(path.join(sourceDirectory, name), 'utf8');
		assert.doesNotMatch(source, /\bgetImage\b/, `${name} calls getImage itself; use lib/images.ts`);
		if (name !== path.join('components', 'Photo.astro')) assert.doesNotMatch(source, /\bimport \{[^}]*\bImage\b[^}]*\} from 'astro:assets'/, `${name} shows a photograph itself; use components/Photo.astro`);
		assert.doesNotMatch(source, /<(?:Image|Photo)\b[^>]*\swidth=/, `${name} invents a width; use lib/images.ts`);
		assert.doesNotMatch(source, /Math\.min\([^;\n]*\.width\b/, `${name} clamps a width itself; use lib/images.ts`);
	}
});
