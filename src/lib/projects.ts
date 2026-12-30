import type { ImageMetadata } from 'astro';
import { parseJsonc } from './jsonc.mjs';
import { getPhotoSlugs } from './collection';
import { projectAddress, slugOf } from './page-address.mjs';
import type { PhotoDetails } from './photo-files.mjs';
import type { Language } from './locale.mjs';

/**
 * Every project under content/projects/, read at build time. The site knows nothing about any
 * particular project: routes, navigation, and the homepage all come from what is found here.
 */

type Localized = Record<Language, string>;

export type ProjectGalleryEntry = {
	filename: string;
	/** Keeps the image's metadata and position in the file while leaving it off the site. */
	hidden?: boolean;
	capturedAt?: string;
	details?: Partial<Record<Language, PhotoDetails>>;
};

export type ProjectGalleryImage = ImageMetadata & ProjectGalleryEntry;

export type ProjectVolume = {
	slug: string;
	label: string;
	/** Book contents, one per language, as authored in book.en.json and book.zh.json. */
	books: Partial<Record<Language, any>>;
	/** Photographs living beside the book, keyed by the `src` its pages refer to. */
	images: Map<string, ImageMetadata>;
};

export type Project = {
	/** URL segment, from `urlSlug` or the directory name. */
	slug: string;
	/** Directory name under content/projects/, used for error messages and content lookups. */
	directory: string;
	title: string;
	description: Localized;
	navLabel: Localized;
	order: number;
	hidden: boolean;
	/** Tags selecting the Writing entries listed on the project page. */
	writingTags: string[];
	/** Tags selecting the Journal entries listed on the project page. */
	journalTags: string[];
	/** How many Journal entries the project page shows before linking to the tag listing. */
	journalEntries: number;
	volumes: ProjectVolume[];
	gallery: ProjectGalleryImage[];
	galleryCover: ProjectGalleryImage;
};

type ProjectConfig = {
	title: string;
	description: Localized;
	urlSlug?: string;
	navLabel?: Localized;
	order?: number;
	hidden?: boolean;
	tags?: string[];
	writing?: { tags?: string[] };
	journal?: { tags?: string[]; recentEntries?: number };
	volumes?: Array<{ slug: string; label: string }>;
};

// Vite only analyses literal glob patterns -- a pattern built from a variable silently matches
// nothing -- so every project is globbed at once here and split by directory below.
const projectConfigs = import.meta.glob<string>('/content/projects/*/project.jsonc', { eager: true, query: '?raw', import: 'default' });
const galleryConfigs = import.meta.glob<string>('/content/projects/*/gallery.jsonc', { eager: true, query: '?raw', import: 'default' });
const galleryImages = import.meta.glob<ImageMetadata>('/content/projects/*/gallery/*.{AVIF,avif,JPEG,jpeg,JPG,jpg,PNG,png,WEBP,webp}', { eager: true, import: 'default' });
const volumeBooks = import.meta.glob<any>('/content/projects/*/volumes/*/book.{en,zh}.json', { eager: true, import: 'default' });
const volumeImages = import.meta.glob<ImageMetadata>('/content/projects/*/volumes/*/gallery/*.{AVIF,avif,JPEG,jpeg,JPG,jpg,PNG,png,WEBP,webp}', { eager: true, import: 'default' });

const projectRoot = '/content/projects/';
/** The path segments after content/projects/ — [slug, ...rest]. */
const segmentsOf = (path: string) => path.slice(projectRoot.length).split('/');

const groupBySlug = <T>(modules: Record<string, T>) => {
	const grouped = new Map<string, Array<{ segments: string[]; value: T }>>();
	for (const [path, value] of Object.entries(modules)) {
		const segments = segmentsOf(path);
		const slug = segments[0];
		if (!grouped.has(slug)) grouped.set(slug, []);
		grouped.get(slug)!.push({ segments: segments.slice(1), value });
	}
	return grouped;
};

const galleryConfigsBySlug = groupBySlug(galleryConfigs);
const galleryImagesBySlug = groupBySlug(galleryImages);
const volumeBooksBySlug = groupBySlug(volumeBooks);
const volumeImagesBySlug = groupBySlug(volumeImages);

const localized = (value: Localized | undefined, fallback: string): Localized =>
	({ en: value?.en ?? fallback, zh: value?.zh ?? value?.en ?? fallback });

const readGallery = (slug: string): { gallery: ProjectGalleryImage[]; cover: ProjectGalleryImage } => {
	const raw = galleryConfigsBySlug.get(slug)?.[0]?.value;
	if (!raw) throw new Error(`Project ${slug} has no gallery.jsonc`);
	const config = parseJsonc<{ cover?: string; images: ProjectGalleryEntry[] }>(raw, `content/projects/${slug}/gallery.jsonc`);
	const byFilename = new Map((galleryImagesBySlug.get(slug) ?? []).map(({ segments, value }) => [segments.at(-1)!, value]));

	const entries: ProjectGalleryImage[] = (config.images ?? []).map((entry) => {
		if (!entry.filename) throw new Error(`Gallery entries in ${slug} require a filename`);
		const image = byFilename.get(entry.filename);
		if (!image) throw new Error(`Missing gallery image for project ${slug}: ${entry.filename}`);
		return { ...image, ...entry };
	});

	const gallery = entries.filter((image) => !image.hidden);
	if (gallery.length === 0) throw new Error(`Project ${slug} has no visible gallery images`);
	// The cover is resolved against every entry, so a hidden image can still serve as the cover.
	const cover = config.cover
		? entries.find((image) => image.filename === config.cover) ?? gallery[0]
		: gallery[0];
	return { gallery, cover };
};

const readVolumes = (slug: string, declared: Array<{ slug: string; label: string }>): ProjectVolume[] => {
	const books = volumeBooksBySlug.get(slug) ?? [];
	const images = volumeImagesBySlug.get(slug) ?? [];
	return declared.map((volume) => {
		// segments are volumes/<slug>/book.<lang>.json and volumes/<slug>/gallery/<file>.
		const inVolume = (segments: string[]) => segments[0] === 'volumes' && segments[1] === volume.slug;
		const volumeBookEntries = books.filter(({ segments }) => inVolume(segments));
		if (volumeBookEntries.length === 0) throw new Error(`Project ${slug} declares volume "${volume.slug}" but content/projects/${slug}/volumes/${volume.slug}/ has no book.en.json or book.zh.json`);
		return {
			...volume,
			books: Object.fromEntries(volumeBookEntries.map(({ segments, value }) => [
				segments.at(-1)!.replace(/^book\.|\.json$/g, '') as Language,
				value,
			])),
			images: new Map(images.filter(({ segments }) => inVolume(segments)).map(({ segments, value }) => [segments.at(-1)!, value])),
		};
	});
};

export const projects: Project[] = Object.entries(projectConfigs)
	.map(([path, raw]) => {
		const directory = segmentsOf(path)[0];
		const source = `content/projects/${directory}/project.jsonc`;
		const config = parseJsonc<ProjectConfig>(raw, source);
		if (!config.title) throw new Error(`${source} needs a title`);
		if (config.urlSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(config.urlSlug)) {
			throw new Error(`${source}: urlSlug must use lowercase letters, numbers, and single hyphens`);
		}
		const { gallery, cover } = readGallery(directory);
		return {
			slug: slugOf(config.urlSlug, directory),
			directory,
			title: config.title,
			description: localized(config.description, ''),
			navLabel: localized(config.navLabel, config.title),
			order: config.order ?? 0,
			hidden: config.hidden ?? false,
			writingTags: config.writing?.tags ?? config.tags ?? [],
			journalTags: config.journal?.tags ?? config.tags ?? [],
			journalEntries: config.journal?.recentEntries ?? 3,
			volumes: readVolumes(directory, config.volumes ?? []),
			gallery,
			galleryCover: cover,
		};
	})
	.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));

// Two projects on one URL would silently drop a page, so fail the build instead.
const duplicateSlug = projects.find((project, index) => projects.findIndex((other) => other.slug === project.slug) !== index);
if (duplicateSlug) throw new Error(`Two projects resolve to /projects/${duplicateSlug.slug}/. Change one urlSlug in content/projects/.`);

/** Projects shown in the site navigation, in configured order. */
export const navigationProjects = projects.filter((project) => !project.hidden);

export const projectHref = (project: Project, lang: Language) => projectAddress(project.slug, lang);

/** One route per project, for its page and for its gallery. */
export const getProjectPaths = () => projects.map((project) => ({ params: { project: project.slug }, props: { project } }));

/** Every /projects/<project>/gallery/<photo>/ page, across all projects. */
export const getProjectGalleryPaths = () => projects.flatMap((project) => {
	const slugs = getPhotoSlugs(project.gallery.map(({ filename }) => filename), `project ${project.directory}`);
	return slugs.map((photo, photoIndex) => ({
		params: { project: project.slug, photo },
		props: { project, photoIndex },
	}));
});

/** Every /projects/<project>/<volume>/ page, across all projects. */
export const getProjectVolumePaths = () => projects.flatMap((project) =>
	project.volumes.map((volume) => {
		// The gallery lives at a fixed segment; a volume claiming it would be unreachable.
		if (volume.slug === 'gallery') throw new Error(`Project ${project.directory} names a volume "gallery", which collides with its gallery pages.`);
		return { params: { project: project.slug, volume: volume.slug }, props: { project, volume } };
	}),
);
