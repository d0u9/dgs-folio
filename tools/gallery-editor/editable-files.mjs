// What there is to edit: the galleries, and the configuration files.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { unlessMissing } from '../../src/lib/file-store.mjs';
import { frontmatterField } from '../../src/lib/frontmatter.mjs';
import { projectAddress, slugOf } from '../../src/lib/page-address.mjs';
import { siteConfigFile } from '../../src/lib/site-schema.mjs';
import { readJsonc } from './jsonc-source.mjs';

// Everything the Editor offers is discovered from content/, so adding a Collection bundle or a
// project directory there is enough to make it editable -- nothing here names one.
const listDirectories = async (root, relative) => {
	const entries = await unlessMissing(readdir(path.join(root, relative), { withFileTypes: true })) ?? [];
	return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort((a, b) => a.localeCompare(b, 'en'));
};

const titleCase = (slug) => slug.replace(/-/g, ' ').replace(/^./, (character) => character.toUpperCase());

const findCollections = async (root) => Promise.all((await listDirectories(root, 'content/collection')).map(async (slug) => {
	const bundle = `content/collection/${slug}`;
	const index = await unlessMissing(readFile(path.join(root, bundle, 'index.md'), 'utf8')) ?? '';
	return {
		id: `collection/${slug}`,
		label: frontmatterField(index, 'title') || titleCase(slug),
		kind: 'collection',
		config: `${bundle}/gallery.jsonc`,
		images: `${bundle}/images`,
		// Where this gallery appears on the site. Collections honour `urlSlug` from index.md.
		bundle,
	};
}));

const findProjects = (root, directories) => Promise.all(directories.map(async (directory) => {
	const config = await readJsonc(path.join(root, `content/projects/${directory}/project.jsonc`));
	return {
		id: `projects/${directory}`,
		label: `${config.title ?? titleCase(directory)} / Gallery`,
		kind: 'project',
		config: `content/projects/${directory}/gallery.jsonc`,
		images: `content/projects/${directory}/gallery`,
		publicPath: `${projectAddress(slugOf(config.urlSlug, directory), 'en')}gallery/`,
	};
}));

// Config files worth editing by hand. gallery.jsonc is excluded: it has its own workspace.
const findProjectConfigs = async (root, directories) => (await Promise.all(directories.map(async (directory) => {
	const config = await readJsonc(path.join(root, `content/projects/${directory}/project.jsonc`));
	const name = config.title ?? titleCase(directory);
	return [
		{ id: `project-${directory}`, kind: 'project', name, path: `content/projects/${directory}/project.jsonc` },
		...(config.volumes ?? []).flatMap((volume) => ['zh', 'en'].map((language) => ({
			id: `book-${directory}-${volume.slug}-${language}`,
			kind: 'book',
			name: volume.label ?? volume.slug,
			language,
			path: `content/projects/${directory}/volumes/${volume.slug}/book.${language}.json`,
		}))),
	];
}))).flat();

const findProjectDirectories = (root) => listDirectories(root, 'content/projects');

/** The galleries below `root`, as they are now. */
export const findGalleries = async (root) => [...await findCollections(root), ...await findProjects(root, await findProjectDirectories(root))];

/** The configuration files below `root`, as they are now. */
export const findConfigFiles = async (root) => [
	// `kind` says how the page groups and describes a file; `name` is what its owner is called.
	{ id: 'site', kind: 'site', path: siteConfigFile },
	{ id: 'about-zh', kind: 'about', language: 'zh', path: 'content/about/about.zh.json' },
	{ id: 'about-en', kind: 'about', language: 'en', path: 'content/about/about.en.json' },
	...await findProjectConfigs(root, await findProjectDirectories(root)),
	// Each gallery.jsonc also has its own workspace; this is the plain-text way into the same file.
	...(await findGalleries(root)).map(({ id, label, config }) => ({ id: `gallery-${id.replace(/\//g, '-')}`, kind: 'gallery', name: label, path: config })),
];
