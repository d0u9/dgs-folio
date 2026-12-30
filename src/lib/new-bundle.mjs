import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** Where a new Writing or Journal bundle goes below its collection directory. */
const bundleId = {
	writing: ({ year, month, day }, name) => `${year.slice(2)}${month}${day}-${name}`,
	journal: ({ year, month, day, hour, minute }) => `${year}/${year.slice(2)}${month}${day}-${hour}${minute}`,
};

/**
 * A new bundle made from `templates/<type>/`: its id and its files, not yet written. The template
 * spells out every setting, so only the ones that differ per bundle are filled in; a new Writing
 * keeps `urlSlug: auto` and takes its address from the directory name.
 */
export const newBundle = async (root, type, { time, name, layout }) => {
	const template = (file) => readFile(path.join(root, 'templates', type, file), 'utf8');
	const [index, en, zh] = await Promise.all(['index.md', 'en.md', 'zh.md'].map(template));
	const { year, month, day, hour, minute, second, offset } = time;
	const date = `${year}-${month}-${day}T${hour}:${minute}:${second}${offset}`;
	const dated = index.replace(/^date: .*$/m, `date: ${date}`).replace(/^createdAt: .*$/m, `createdAt: ${date}`);
	return {
		id: bundleId[type](time, name),
		// Git keeps no empty directory, so images/ needs a file until the first photograph arrives.
		files: { 'index.md': layout ? dated.replace(/^layout: .*$/m, `layout: ${layout}`) : dated, 'en.md': en, 'zh.md': zh, 'images/.gitkeep': '' },
	};
};
