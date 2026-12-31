// The examples a Writing bundle holds: complete little websites, each in a directory of its own below
// `demos/`. They are published byte for byte and run in a frame, apart from the page and its build.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { raw } from 'hast-util-raw';

const directory = 'demos';

// Neither a link nor a hidden entry counts: a link could publish a file from anywhere on the machine.
const visible = (path) => readdirSync(path, { withFileTypes: true }).filter(({ name }) => !name.startsWith('.'));

const filesBelow = (path) => visible(path).flatMap((entry) => {
	const inside = join(path, entry.name);
	if (entry.isDirectory()) return filesBelow(inside);
	return entry.isFile() ? [inside] : [];
});

/** Every file below the bundle's `demos/`, hidden files and symbolic links left out.
 * @param {string} bundle @returns {{ path: string, name: string }[]} */
export const demoFiles = (bundle) => {
	if (!visible(bundle).some((entry) => entry.name === directory && entry.isDirectory())) return [];
	const root = join(bundle, directory);
	return filesBelow(root).map((path) => ({ path, name: relative(root, path).split(sep).join('/') }));
};

const asksForItsHeight = (node) => (node.tagName === 'meta' && node.properties.name === 'responsive-embedded-sizing')
	|| (node.children ?? []).some(asksForItsHeight);

/** The example called `name`, or `undefined` when it has no `index.html`. `sizesItself` tells whether its
 * page lets a browser fit the frame to it.
 * @param {string} bundle @param {string} name */
export const readDemo = (bundle, name) => {
	const page = demoFiles(bundle).find((file) => file.name === `${name}/index.html`);
	if (!page) return undefined;
	return { sizesItself: asksForItsHeight(raw({ type: 'root', children: [{ type: 'raw', value: readFileSync(page.path, 'utf8') }] })) };
};
