import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { EventEmitter } from 'node:events';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import remarkDirective from 'remark-directive';
import remarkWritingBlocks from './remark-writing-blocks.mjs';

// The plugin finds `content/writing` from the directory of the site, as Astro starts it.
const site = await realpath(await mkdtemp(join(tmpdir(), 'folio-demos-')));
const before = process.cwd();
process.chdir(site);
after(async () => { process.chdir(before); await rm(site, { recursive: true, force: true }); });
const { default: remarkWritingDemos, rehypeDemoNames } = await import('./remark-writing-demos.mjs');
const { demoFiles } = await import('./writing-demos.mjs');
const { demoHeaders, demosOnDevelopmentServer, isDemoAddress } = await import('./demo-server.mjs');

const bundle = join(site, 'content/writing/260101-waves');
const meta = '<meta name="responsive-embedded-sizing" content="allow-origins=*">';
const files = {
	'index.md': '---\nurlSlug: auto\n---\n',
	'demos/wave/index.html': `<!doctype html><html><head>${meta}</head><body></body></html>`,
	'demos/wave/assets/dot.svg': '<svg/>',
	'demos/wave/.DS_Store': 'x',
	'demos/fixed/index.html': `<!doctype html><html><head><!-- ${meta} --><title>Fixed</title></head><body></body></html>`,
	'demos/empty/script.js': '',
};
for (const [name, source] of Object.entries(files)) {
	await mkdir(dirname(join(bundle, name)), { recursive: true });
	await writeFile(join(bundle, name), source);
}

await mkdir(join(site, 'content/writing/260102-plain'));
await mkdir(join(site, 'private'));
await writeFile(join(site, 'private/index.html'), 'not to be published');
await symlink(join(site, 'private'), join(bundle, 'demos/linked'));
await symlink(join(site, 'private/index.html'), join(bundle, 'demos/wave/linked.html'));
await mkdir(join(site, 'content/writing/260103-linked'));
await symlink(join(bundle, 'demos'), join(site, 'content/writing/260103-linked/demos'));

const processor = await createMarkdownProcessor({ remarkPlugins: [remarkDirective, remarkWritingDemos, remarkWritingBlocks], rehypePlugins: [rehypeDemoNames] });
const render = async (markdown, file = join(bundle, 'en.md')) => (await processor.render(markdown, { fileURL: pathToFileURL(file) })).code;

test('puts an example into a frame, named by its caption', async () => {
	const html = await render('At 10:30.\n\n::demo[Drag *both* sliders.]{src="wave" height="420px"}\n\nAfter.\n');
	assert.match(html, /<p>At 10:30\.<\/p>/);
	const [frame] = html.match(/<iframe[^>]*>/);
	for (const part of ['src="/demos/waves/wave/index.html?lang=en"', 'title="Drag both sliders."', 'sandbox="allow-scripts allow-forms"', 'loading="lazy"']) assert.ok(frame.includes(part), part);
	assert.match(html, /<figure class="essay-demo sizes-itself" style="--essay-demo-height:420px">/);
	assert.match(html, /<figcaption>Drag <em>both<\/em> sliders\.<\/figcaption><\/figure>/);
});

test('tells an example the language of the text it stands in', async () => {
	assert.match(await render('::demo[Cap]{src="wave" height="420px"}', join(bundle, 'zh.md')), /src="\/demos\/waves\/wave\/index\.html\?lang=zh"/);
});

test('gives an example the name that a link leads to, and refuses one that is taken', async () => {
	const demo = (name) => `::demo[Cap]{#${name} src="wave" height="420px"}`;
	const html = await render(`# Try it\n\n${demo('try-focus')}\n\n[Back](#try-focus)\n`);
	assert.match(html, /<figure id="try-focus" class="essay-demo/);
	assert.match(html, /<h1 id="try-it">/);
	for (const text of [`Text.\n\n${demo('a')}\n\n${demo('a')}`, `# Try it\n\n${demo('try-it')}`]) {
		await assert.rejects(render(text), /260101-waves\/en\.md:3: `#(?:a|try-it)` names another example or a heading/);
	}
	await assert.rejects(render(`Text.\n\n${demo('Try')}`), /en\.md:3: the name after `#`/);
});

test('keeps a time of day in the caption and in the name of the frame', async () => {
	const html = await render('::demo[The tide at 10:30 today.]{src="wave" height="420px"}');
	assert.match(html, /title="The tide at 10:30 today\."/);
	assert.match(html, /<figcaption>The tide at 10:30 today\.<\/figcaption>/);
});

test('keeps the height as written when the example does not give its own', async () => {
	assert.match(await render('::demo[Cap]{src="fixed" height="300px"}'), /<figure class="essay-demo" style="--essay-demo-height:300px">/);
});

test('refuses an example that would not appear', async () => {
	const good = '{src="wave" height="420px"}';
	for (const [markdown, reason] of [
		[`:demo[Cap]${good}`, /is written/], [`:::demo${good}\nCap\n:::`, /is written/], [`::demo[Cap] ${good}`, /is written/],
		[`See ::demo[Cap]${good}`, /is written/], [`::dmo[Cap]${good}`, /is written/], [`::demo${good}`, /needs a caption/],
		['::demo[Cap]{src="wave"}', /`height` is/], ['::demo[Cap]{src="../wave" height="420px"}', /`src` is/],
		['::demo[Cap]{src="empty" height="420px"}', /demos\/empty\/index\.html` does not exist/], ['::demo[Cap]{src="linked" height="420px"}', /demos\/linked\/index\.html` does not exist/], ['::demo[Cap]{src="wave" height="420px" width="9"}', /not `width`/],
	]) await assert.rejects(render(`Text.\n\n${markdown}\n`), (error) => reason.test(error.message) && /260101-waves\/en\.md:3: /.test(error.message), markdown);
	await assert.rejects(render(`::demo[Cap]${good}`, join(site, 'content/journal/2026/a/en.md')), /only Writing can show an example/);
});

test('leaves the word alone in prose and in code', async () => {
	assert.match(await render('A file:demo and `::demo[Cap]{src="wave"}`, and ::note.\n'), /file:demo and <code>::demo\[Cap\]\{src="wave"\}<\/code>, and ::note\./);
});

test('lists the files of the examples, without hidden ones and without following a link', () => {
	assert.deepEqual(demoFiles(bundle).map(({ name }) => name).sort(), ['empty/script.js', 'fixed/index.html', 'wave/assets/dot.svg', 'wave/index.html']);
	for (const other of ['260102-plain', '260103-linked']) assert.deepEqual(demoFiles(join(site, 'content/writing', other)), [], other);
});

test('opens only the addresses of examples to a frame on the development server', () => {
	for (const url of ['/demos/waves/wave/script.js', '/demos/%E6%B3%A2/wave/a.min.js?x=1']) assert.ok(isDemoAddress(url), url);
	for (const url of ['/src/lib/writing.ts', '/demosx/a.js', '/demos/../src/a.ts', '/demos/%2e%2e/a.ts', '/demos/..%2Fa.ts', '/demos/a\\b.js', '/editor/?/demos/']) assert.ok(!isDemoAddress(url), url);
});

test('lets a frame past the check of the development server, and nobody else', () => {
	const httpServer = new EventEmitter();
	const seen = [];
	httpServer.on('request', ({ headers }) => seen.push(headers['sec-fetch-site']));
	demosOnDevelopmentServer().configureServer({ httpServer });
	for (const url of ['/demos/waves/wave/script.js', '/src/lib/writing.ts']) httpServer.emit('request', { url, headers: { 'sec-fetch-site': 'cross-site' } });
	assert.deepEqual(seen, ['same-origin', 'cross-site']);
});

test('a host is told the same about examples as the development server', async () => {
	const { 'Content-Type': type, ...headers } = demoHeaders('index.html');
	assert.match(type, /^text\/html/);
	const rules = ['/demos/*', ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join('\n');
	const read = (file) => readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
	assert.equal((await read('example/public/_headers')).replace(/^#.*\n/gm, '').trim(), rules);
	assert.ok((await read('doc/content-publishing.md')).includes(`\`\`\`text\n${rules}\n\`\`\``), 'The handbook quotes it');
});
