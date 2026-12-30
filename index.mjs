// What a site gives Astro as its configuration: `export default folio();`
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unified } from '@astrojs/markdown-remark';
import remarkDirective from 'remark-directive';
import { parseJsonc } from './src/lib/jsonc.mjs';
import remarkPhotoessayBody from './src/lib/remark-photoessay-body.mjs';
import remarkWritingBlocks from './src/lib/remark-writing-blocks.mjs';
import remarkWritingLinks from './src/lib/remark-writing-links.mjs';
import sitemap from '@astrojs/sitemap';
import contentEditor from './tools/gallery-editor/integration.mjs';

const pages = new URL('./src/pages/', import.meta.url);

/** Gives the site every page below `src/pages/`, at the address its file name says. */
const pagesOfTheFramework = () => ({
	name: 'framework-pages',
	hooks: {
		'astro:config:setup': ({ injectRoute }) => {
			for (const file of readdirSync(pages, { recursive: true }).filter((name) => /\.(?:astro|ts)$/.test(name))) {
				const pattern = `/${file.replace(/\.(?:astro|ts)$/, '').replace(/(?:^|\/)index$/, '')}`;
				injectRoute({ pattern, entrypoint: fileURLToPath(new URL(file, pages)) });
			}
		},
	},
});

// Read rather than import so the origin stays declared once, in the site's site.config.jsonc.
const origin = () => parseJsonc(readFileSync('content/site.config.jsonc', 'utf8'), 'content/site.config.jsonc').site.url;

/** The Astro configuration of the site in the current directory. */
export default () => ({
	site: origin(),
	// The photographs were already warmed a page ahead; the HTML that carries them was not, so a
	// click still waited on a document request. 'hover' rather than 'viewport': a thumbnail index
	// puts dozens of links on screen at once, and prefetching every one of them on sight would
	// spend more than the click saves. Intent to open shows up as the pointer arriving.
	prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
	// contentEditor is dev-only; `astro:server:setup` never runs during a build.
	integrations: [pagesOfTheFramework(), contentEditor(), sitemap({
		i18n: { defaultLocale: 'en', locales: { en: 'en', zh: 'zh-CN' } },
		// The archive is deliberately noindex; listing it here would contradict that.
		filter: (page) => !/\/writing\/archive\/?$/.test(new URL(page).pathname),
	})],
	markdown: {
		// remarkPhotoessayBody runs while `:::imgcap` is still a directive node, so it has to come
		// after remarkDirective and before remarkWritingBlocks rewrites the blocks into elements.
		processor: unified({ remarkPlugins: [remarkDirective, remarkPhotoessayBody, remarkWritingBlocks, remarkWritingLinks] }),
	},
	i18n: {
		locales: ['en', 'zh'],
		defaultLocale: 'en',
		routing: { prefixDefaultLocale: false },
	},
});
