// `::demo[Caption]{src="wave" height="420px"}` puts an interactive example of the bundle into the text.
//
// The two colons are the leaf form of the directive syntax: a block that stands for something else. The
// `:::` blocks of remark-writing-blocks set the text they hold, so an example is not one of them. This
// plugin runs before that one, which turns every other leaf directive back into text.
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { demoSandbox } from './demo-server.mjs';
import { demoAddress } from './page-address.mjs';
import { restoreInlineDirectives } from './remark-writing-blocks.mjs';
import { bundleSlug, isInWriting } from './writing-bundle.mjs';
import { readDemo } from './writing-demos.mjs';

const usage = '`::demo[Caption]{src="name" height="420px"}`, alone on its line';

const textOf = (node) => node.value ?? (node.children ?? []).map(textOf).join('');
const element = (hName, hProperties, children) => ({ type: 'paragraph', data: { hName, hProperties }, children });

// What an author can write instead of the directive. Each would reach the page as text, or as a caption
// with no example.
const isMistake = (node) => {
	if (node.type === 'text') return /^::demo\b|::demo\s*[[{]/.test(node.value);
	if (node.type === 'containerDirective') return node.name === 'demo';
	const isFilled = Object.keys(node.attributes ?? {}).length > 0;
	if (node.type === 'textDirective') return node.name === 'demo' && (isFilled || node.children.length > 0);
	return node.type === 'leafDirective' && node.name !== 'demo' && node.attributes?.src !== undefined;
};

const figure = (node, bundle, refuse) => {
	const { src = '', height = '', ...others } = node.attributes ?? {};
	const caption = textOf(node).trim();
	if (Object.keys(others).length > 0) refuse(node, `\`::demo\` takes \`src\` and \`height\`, not \`${Object.keys(others).join('`, `')}\``);
	if (!caption) refuse(node, 'an example needs a caption, which also names it to a screen reader');
	if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(src)) refuse(node, '`src` is the name of a directory in `demos/`, in lowercase letters, numbers and single hyphens');
	if (!/^[1-9]\d*px$/.test(height)) refuse(node, '`height` is a number of pixels, such as `420px`');
	const demo = readDemo(bundle, src);
	if (!demo) refuse(node, `\`demos/${src}/index.html\` does not exist in this bundle`);
	const slug = bundleSlug(bundle, readFileSync(join(bundle, 'index.md'), 'utf8'));
	return element('figure', { className: ['essay-demo', ...(demo.sizesItself ? ['sizes-itself'] : [])], style: `--essay-demo-height:${height}` }, [
		element('iframe', { src: demoAddress(slug, src), title: caption, sandbox: demoSandbox, loading: 'lazy' }, []),
		element('figcaption', {}, node.children),
	]);
};

export default function remarkWritingDemos() {
	return (tree, file) => {
		const from = resolve(file?.path ?? file?.history?.[0] ?? '');
		const refuse = (node, reason) => {
			throw new Error(`${relative(process.cwd(), from)}:${node.position?.start.line}: ${reason}.`);
		};
		const place = (node) => {
			if (isMistake(node)) refuse(node, `an example is written ${usage}`);
			if (node.type !== 'leafDirective' || node.name !== 'demo') {
				node.children = node.children?.map(place);
				return node;
			}
			if (!isInWriting(from)) refuse(node, 'only Writing can show an example');
			// The caption also names the frame, as plain text.
			restoreInlineDirectives(node, String(file.value));
			return figure(node, dirname(from), refuse);
		};
		place(tree);
	};
}
