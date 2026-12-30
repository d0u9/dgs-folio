import type { APIRoute } from 'astro';
import siteConfig from '../lib/site-config';

// Generated rather than served from public/ so the sitemap URL follows site.url, which is the
// one place the origin is declared.
export const GET: APIRoute = () => new Response(
	`User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap-index.xml', siteConfig.site.url)}\n`,
	{ headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
);
