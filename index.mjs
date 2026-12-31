// What a site gives Astro as its configuration: `export default folio();`
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unified } from '@astrojs/markdown-remark';
import remarkDirective from 'remark-directive';
import { isIndexed } from './src/lib/indexing.mjs';
import { publishes } from './src/lib/section-routes.mjs';
import journalExcerpt from './src/lib/journal-excerpt.mjs';
import { buildConfig } from './src/lib/build-config.mjs';
import remarkPhotoessayBody from './src/lib/remark-photoessay-body.mjs';
import remarkWritingBlocks from './src/lib/remark-writing-blocks.mjs';
import remarkWritingDemos, { rehypeDemoNames } from './src/lib/remark-writing-demos.mjs';
import remarkWritingLinks from './src/lib/remark-writing-links.mjs';
import { demosOnDevelopmentServer } from './src/lib/demo-server.mjs';
import sitemap from '@astrojs/sitemap';
import contentEditor from './tools/gallery-editor/integration.mjs';

const pages = new URL('./src/pages/', import.meta.url);

/** Gives the site every page below `src/pages/`, at the address its file name says. */
const pagesOfTheFramework = (navigation) => ({
	name: 'framework-pages',
	hooks: {
		'astro:config:setup': ({ injectRoute }) => {
			for (const file of readdirSync(pages, { recursive: true }).filter((name) => /\.(?:astro|ts)$/.test(name))) {
				const pattern = `/${file.replace(/\.(?:astro|ts)$/, '').replace(/(?:^|\/)index$/, '')}`;
				if (!publishes(navigation, file)) continue;
				injectRoute({ pattern, entrypoint: fileURLToPath(new URL(file, pages)) });
			}
		},
		// Vite serves files of the site's workspace only, and a linked framework lies outside it. Added here
		// because `vite.server.fs.allow` in the configuration would replace that default.
		'astro:server:setup': ({ server }) => {
			server.config.server.fs.allow.push(fileURLToPath(new URL('.', import.meta.url)));
		},
	},
});

/** The sitemap, without the pages that keep search engines out. */
const sitemapOfPages = () => {
	let dist;
	const { name, hooks } = sitemap({
		i18n: { defaultLocale: 'en', locales: { en: 'en', zh: 'zh-CN' } },
		filter: (page) => isIndexed(dist, page),
	});
	return {
		name,
		hooks: {
			...hooks,
			// Every page is written by now, and only here Astro says where.
			'astro:build:done': (build) => {
				dist = build.dir;
				return hooks['astro:build:done'](build);
			},
		},
	};
};

/** The Astro configuration of the site in the current directory. */
const framework = ({ site, navigation, source }) => ({
	site,
	// Vite expands eager globs even when a caller never queries a disabled collection.
	// Select the input module before Vite builds its dependency graph.
	vite: {
		plugins: [demosOnDevelopmentServer()],
		// The routes and inputs above stay as they are until a restart; see src/lib/site-config.ts.
		define: { __RUNNING_NAVIGATION__: JSON.stringify(source) },
		resolve: {
			alias: navigation.inactiveInputs().map((find) => ({
				find, replacement: fileURLToPath(new URL('./src/lib/unpublished-files.ts', import.meta.url)),
			})),
		},
	},
	// The photographs were already warmed a page ahead; the HTML that carries them was not, so a
	// click still waited on a document request. 'hover' rather than 'viewport': a thumbnail index
	// puts dozens of links on screen at once, and prefetching every one of them on sight would
	// spend more than the click saves. Intent to open shows up as the pointer arriving.
	prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
	// contentEditor is dev-only; `astro:server:setup` never runs during a build.
	integrations: [pagesOfTheFramework(navigation), contentEditor({ navigation }), sitemapOfPages()],
	markdown: {
		// remarkPhotoessayBody runs while `:::imgcap` is still a directive node, so it has to come
		// after remarkDirective and before remarkWritingBlocks rewrites the blocks into elements.
		// remarkWritingDemos comes before it too, because it turns other leaf directives into text.
		processor: unified({ remarkPlugins: [remarkDirective, remarkPhotoessayBody, remarkWritingDemos, remarkWritingBlocks, remarkWritingLinks], rehypePlugins: [journalExcerpt, rehypeDemoNames] }),
	},
	i18n: {
		locales: ['en', 'zh'],
		defaultLocale: 'en',
		routing: { prefixDefaultLocale: false },
	},
});

/** The Editor on the development server needs that server, so the way to repair a refused file is named here. */
const readConfig = () => {
	try {
		return buildConfig();
	} catch (error) {
		// Without the file there is nothing to open.
		if (error.code === 'ENOENT') throw error;
		throw new Error(`${error.message}\nThe Editor alone still opens the file: \`mise run content:edit\`.`, { cause: error });
	}
};

export default () => framework(readConfig());
