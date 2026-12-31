#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { demosAddress } from '../src/lib/page-address.mjs';
import { text } from './locale.mjs';
import { print, printFailure } from './output.mjs';

const distDirectory = path.join(process.cwd(), 'dist');
// The examples of Writing are published as their author made them, with addresses of their own form.
const demosDirectory = path.join(distDirectory, demosAddress, '.');
const imageExtensions = new Set(['.avif', '.gif', '.jpeg', '.jpg', '.png', '.webp']);
const textExtensions = new Set(['.css', '.html', '.js', '.json', '.svg', '.xml']);

const walk = async (directory) => {
	const entries = await readdir(directory, { withFileTypes: true });
	const files = await Promise.all(entries.map((entry) => {
		const entryPath = path.join(directory, entry.name);
		if (entryPath === demosDirectory) return [];
		return entry.isDirectory() ? walk(entryPath) : [entryPath];
	}));
	return files.flat();
};

const sizeOf = async (files) => (await Promise.all(files.map(async (file) => (await stat(file)).size)))
	.reduce((total, size) => total + size, 0);

const hashOf = async (file) => createHash('sha256').update(await readFile(file)).digest('hex');

const publicPathOf = (file) => `/${path.relative(distDirectory, file).split(path.sep).join('/')}`;
const filesOfType = (files, extensions) => files.filter((file) => extensions.has(path.extname(file).toLowerCase()));

/** Deletes the images no text file names and returns the others. */
const dropUnreferenced = async (imageFiles, textContents) => {
	const referenced = [];
	for (const file of imageFiles) {
		const publicPath = publicPathOf(file);
		if ([...textContents.values()].some((content) => content.includes(publicPath))) referenced.push(file);
		else await unlink(file);
	}
	return referenced;
};

/** Deletes repeated images and returns, for each deleted path, the path of the copy that stays. */
const mergeDuplicates = async (imageFiles) => {
	const canonicalByHash = new Map();
	const replacements = new Map();
	for (const file of imageFiles) {
		const hash = await hashOf(file);
		const canonical = canonicalByHash.get(hash);
		if (!canonical) {
			canonicalByHash.set(hash, file);
			continue;
		}
		replacements.set(`/_astro/${path.basename(file)}`, `/_astro/${path.basename(canonical)}`);
		await unlink(file);
	}
	return replacements;
};

const replacePaths = async (textContents, replacements) => {
	for (const [file, originalContent] of textContents) {
		let content = originalContent;
		for (const [duplicate, canonical] of replacements) content = content.replaceAll(duplicate, canonical);
		if (content !== originalContent) await writeFile(file, content);
	}
};

const checkReferences = async (files) => {
	const names = new Set(files.map(publicPathOf));
	for (const file of filesOfType(files, textExtensions)) {
		const content = await readFile(file, 'utf8');
		for (const [reference] of content.matchAll(/\/_astro\/[^"'()\s>&]+/g)) {
			if (!names.has(reference)) throw new Error(`Missing built asset referenced by ${path.relative(distDirectory, file)}: ${reference}`);
		}
	}
};

const checkUnique = async (imageFiles) => {
	const imageByHash = new Map();
	for (const file of imageFiles) {
		const hash = await hashOf(file);
		const duplicate = imageByHash.get(hash);
		if (duplicate) throw new Error(`Duplicate built image content: ${path.relative(distDirectory, duplicate)} and ${path.relative(distDirectory, file)}`);
		imageByHash.set(hash, file);
	}
};

const optimize = async () => {
	const allFiles = await walk(distDirectory);
	const imageFiles = filesOfType(allFiles, imageExtensions);
	const textContents = new Map(await Promise.all(filesOfType(allFiles, textExtensions).map(async (file) => [file, await readFile(file, 'utf8')])));
	const beforeBytes = await sizeOf(allFiles);

	await replacePaths(textContents, await mergeDuplicates(await dropUnreferenced(imageFiles, textContents)));

	const finalFiles = await walk(distDirectory);
	const finalImages = filesOfType(finalFiles, imageExtensions);
	await checkReferences(finalFiles);
	await checkUnique(finalImages);

	const savedKiB = Math.round((beforeBytes - await sizeOf(finalFiles)) / 1024);
	const kept = finalImages.length;
	print(text('dist.optimized', { checked: imageFiles.length, kept, removed: imageFiles.length - kept, saved: savedKiB }));
};

// The stack, not only the message: a failure here is a fault in the build, not in what was typed.
await optimize().catch((error) => printFailure(error.stack));
