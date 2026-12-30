import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { frontmatterField } from './frontmatter.mjs';

// A photo essay already shows every photograph in the bundle, in the gallery pinned at the top of
// the page. An image written into the body would therefore be the second appearance of a frame the
// reader has just been through, so the body keeps only its text: each image is dropped, together
// with the `:::imgcap` written directly under it -- the same image-and-caption pairing that
// remark-writing-blocks turns into a figure elsewhere. A caption standing on its own, with no image
// above it, is ordinary text and stays.
//
// This is the website's rendering only. A WeChat draft has no pinned gallery, and its renderer in
// packages/wechat-publisher keeps the body exactly as written.
const writingRoot = `${resolve('content/writing')}/`;

// `layout` lives in the bundle's index.md, which the collection schema owns but no plugin can see
// while Markdown is compiling. Read it from the file instead, the way link rewriting reads `draft`.
const isPhotoEssayBundle = (from) => {
	const indexPath = resolve(dirname(from), 'index.md');
	if (!existsSync(indexPath)) return false;
	return frontmatterField(readFileSync(indexPath, 'utf8'), 'layout') === 'photoessay';
};

const isImageCaption = (node) => node?.type === 'containerDirective' && node.name?.toLowerCase() === 'imgcap';

// What is left of a paragraph once its image is gone: whitespace, and the line breaks that
// surrounded it, do not make a paragraph worth keeping.
const isBlank = (node) => {
	if (node.type === 'text') return node.value.trim() === '';
	if (node.type === 'break') return true;
	if (!node.children) return false;
	return node.children.every(isBlank);
};

export default function remarkPhotoessayBody() {
	return (tree, file) => {
		const from = file?.path ?? file?.history?.[0];
		if (!from || !resolve(from).startsWith(writingRoot) || !isPhotoEssayBundle(resolve(from))) return;

		let removed = 0;
		const strip = (node) => {
			if (!node.children) return;
			const children = [];
			for (let index = 0; index < node.children.length; index += 1) {
				const child = node.children[index];
				if (child.type === 'image' || child.type === 'imageReference') {
					removed += 1;
					continue;
				}
				const before = removed;
				strip(child);
				// A paragraph that held nothing but the image goes with it, and takes the caption
				// written directly underneath. An image inline in a sentence just leaves the sentence.
				if (child.type === 'paragraph' && removed > before && child.children.every(isBlank)) {
					if (isImageCaption(node.children[index + 1])) index += 1;
					continue;
				}
				children.push(child);
			}
			node.children = children;
		};
		strip(tree);
	};
}
