// `::demo[Caption]{src="wave" height="420px"}` puts an interactive example of the bundle into the text. With
// `#name` before `src`, a link to `#name` leads to it.
//
// The two colons are the leaf form of the directive syntax: a block that stands for something else. The
// `:::` blocks of remark-writing-blocks set the text they hold, so an example is not one of them. This
// plugin runs before that one, which turns every other leaf directive back into text.
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { rehypeHeadingIds } from '@astrojs/markdown-remark';
import { demoSandbox } from './demo-server.mjs';
import { demoAddress } from './page-address.mjs';
import { restoreInlineDirectives } from './remark-writing-blocks.mjs';
import { bundleSlug, isInWriting, textLanguage } from './writing-bundle.mjs';
import { readDemo } from './writing-demos.mjs';

const usage = '`::demo[Caption]{src="name" height="420px"}`, alone on its line';

const namePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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

const figure = (node, from, refuse) => {
	const bundle = dirname(from);
	const { id, src = '', height = '', ...others } = node.attributes ?? {};
	const caption = textOf(node).trim();
	if (Object.keys(others).length > 0) refuse(node, `\`::demo\` takes \`#name\`, \`src\` and \`height\`, not \`${Object.keys(others).join('`, `')}\``);
	if (!caption) refuse(node, 'an example needs a caption, which also names it to a screen reader');
	if (id !== undefined && !namePattern.test(id)) refuse(node, 'the name after `#` is written in lowercase letters, numbers and single hyphens');
	if (!namePattern.test(src)) refuse(node, '`src` is the name of a directory in `demos/`, in lowercase letters, numbers and single hyphens');
	if (!/^[1-9]\d*px$/.test(height)) refuse(node, '`height` is a number of pixels, such as `420px`');
	const demo = readDemo(bundle, src);
	if (!demo) refuse(node, `\`demos/${src}/index.html\` does not exist in this bundle`);
	const slug = bundleSlug(bundle, readFileSync(join(bundle, 'index.md'), 'utf8'));
	const shown = element('figure', { id, className: ['essay-demo', ...(demo.sizesItself ? ['sizes-itself'] : [])], style: `--essay-demo-height:${height}` }, [
		element('iframe', { src: demoAddress(slug, src, textLanguage(from)), title: caption, sandbox: demoSandbox, loading: 'lazy' }, []),
		element('figcaption', {}, node.children),
	]);
	return { ...shown, position: node.position };
};

const refusalIn = (file) => {
	const from = resolve(file?.path ?? file?.history?.[0] ?? '');
	return (node, reason) => {
		throw new Error(`${relative(process.cwd(), from)}:${node.position?.start.line}: ${reason}.`);
	};
};

const elementsOf = (node) => [node, ...(node.children ?? []).flatMap(elementsOf)].filter(({ type }) => type === 'element');
const isNamedDemo = ({ properties }) => Boolean(properties.id) && [properties.className].flat().includes('essay-demo');

/** Refuses an example whose name something else in the text has already, because a link would lead there. A
 * heading gets its name from Astro after every plugin, so the names are worked out on a copy. */
export function rehypeDemoNames() {
	return (tree, file) => {
		if (!elementsOf(tree).some(isNamedDemo)) return;
		const copy = structuredClone(tree);
		rehypeHeadingIds()(copy, { data: {}, history: file.history });
		const named = elementsOf(copy).filter(({ properties }) => properties.id);
		for (const demo of named.filter(isNamedDemo)) {
			const { id } = demo.properties;
			if (named.some((other) => other !== demo && other.properties.id === id)) refusalIn(file)(demo, `\`#${id}\` names another example or a heading of this text too`);
		}
	};
}

export default function remarkWritingDemos() {
	return (tree, file) => {
		const from = resolve(file?.path ?? file?.history?.[0] ?? '');
		const refuse = refusalIn(file);
		const place = (node) => {
			if (isMistake(node)) refuse(node, `an example is written ${usage}`);
			if (node.type !== 'leafDirective' || node.name !== 'demo') {
				node.children = node.children?.map(place);
				return node;
			}
			if (!isInWriting(from)) refuse(node, 'only Writing can show an example');
			// The caption also names the frame, as plain text.
			restoreInlineDirectives(node, String(file.value));
			return figure(node, from, refuse);
		};
		place(tree);
	};
}
