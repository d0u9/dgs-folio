// Reusable Writing blocks, authored as `:::name` container directives.
//
// Markdown collapses a single newline inside a paragraph into a space, which would destroy the
// line rhythm these blocks exist to protect. The plugin therefore turns every authored line break
// into a real `<br>`, and otherwise lets remark render the block's contents normally: each
// blank-line run becomes its own `<p>`, and inline markup (emphasis, links, code) keeps working.
//
// Presentation lives elsewhere and reads only the class names below: `src/styles/writing-blocks.css`
// for the website, `packages/wechat-publisher` for WeChat drafts.

const BLOCKS = {
	poem: { tag: 'div', className: 'essay-poem' },
	lead: { tag: 'div', className: 'essay-lead' },
	epigraph: { tag: 'div', className: 'essay-epigraph' },
	aside: { tag: 'aside', className: 'essay-aside' },
	compnote: { tag: 'div', className: 'essay-comp-note' },
	imgcap: { tag: 'div', className: 'essay-image-caption' },
	center: { tag: 'div', className: 'essay-center' },
	spacer: { tag: 'div', className: 'essay-spacer' },
};

const heightValue = (value, fallback = '') => {
	if (value === undefined || value === null || value === '') return fallback;
	const candidate = String(value).trim().toLowerCase();
	if (/^(?:0|(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|em|vh|svh|dvh|lvh|vw|vmin|vmax))$/.test(candidate)) return candidate;
	if (/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(candidate)) return `${candidate}px`;
	return fallback;
};

const setElement = (node, tag, properties) => {
	node.data ??= {};
	node.data.hName = tag;
	node.data.hProperties = { ...node.data.hProperties, ...properties };
};

// mdast keeps an authored line break as a newline inside a text node. Turn those into real `break`
// nodes so the rhythm survives in any renderer, instead of depending on `white-space` in CSS.
const hardenLineBreaks = (node) => {
	if (!node.children) return;
	const children = [];
	for (const child of node.children) {
		if (child.type === 'text' && child.value.includes('\n')) {
			const lines = child.value.split('\n');
			lines.forEach((line, index) => {
				if (index > 0) children.push({ type: 'break' });
				if (line !== '') children.push({ type: 'text', value: line });
			});
			continue;
		}
		hardenLineBreaks(child);
		children.push(child);
	}
	node.children = children;
};

// A caption belongs to the image directly above it. Pairing them inside a figure lets the caption
// take the rendered width of that image, so its left edge matches even when a tall photograph is
// narrower than the body column.
const isImageParagraph = (node) => node?.type === 'paragraph'
	&& (node.children ?? []).filter((child) => child.type !== 'text' || child.value.trim() !== '').length === 1
	&& node.children.find((child) => child.type !== 'text' || child.value.trim() !== '')?.type === 'image';

// Captions occasionally enumerate several photographs or notes. Tag the lists so both renderers can
// give them the caption's type rather than the body's.
const classifyCaptionLists = (node) => {
	for (const child of node.children ?? []) {
		if (child.type === 'list') {
			setElement(child, child.ordered ? 'ol' : 'ul', { class: 'essay-caption-list' });
			for (const item of child.children ?? []) {
				setElement(item, 'li', { class: 'essay-caption-item' });
				classifyCaptionLists(item);
			}
			continue;
		}
		classifyCaptionLists(child);
	}
};

// This dialect has only `:::` blocks, and `::demo`, which remark-writing-demos has replaced by now; there
// is no inline directive syntax. remark-directive still
// claims every colon followed by a word or a digit, so `10:30` would lose its minutes and split the
// paragraph around an empty element. Put the author's own characters back instead.
export const restoreInlineDirectives = (node, source) => {
	if (!node.children) return;
	node.children = node.children.map((child) => {
		if (child.type !== 'textDirective' && child.type !== 'leafDirective') {
			restoreInlineDirectives(child, source);
			return child;
		}
		const start = child.position?.start?.offset;
		const end = child.position?.end?.offset;
		const literal = source && start !== undefined && end !== undefined
			? source.slice(start, end)
			: `:${child.name}`;
		return { type: 'text', value: literal };
	});
};

export default function remarkWritingBlocks() {
	return (tree, file) => {
		restoreInlineDirectives(tree, String(file?.value ?? ''));
		const transform = (node) => {
			if (!node.children) return;
			for (let index = 0; index < node.children.length; index += 1) {
				const child = node.children[index];
				if (child.type !== 'containerDirective') {
					transform(child);
					continue;
				}
				const name = child.name.toLowerCase();
				const block = BLOCKS[name];
				if (!block) {
					transform(child);
					continue;
				}

				if (name === 'spacer') {
					const height = heightValue(child.attributes?.height, '3rem');
					child.children = [];
					setElement(child, block.tag, {
						class: block.className,
						'data-height': height,
						style: `--essay-block-height:${height}`,
						'aria-hidden': 'true',
					});
					continue;
				}

				hardenLineBreaks(child);
				const properties = { class: block.className };
				if (name === 'center') {
					const height = heightValue(child.attributes?.height);
					if (height) {
						properties['data-height'] = height;
						properties.style = `--essay-block-height:${height}`;
					}
				}
				if (name === 'imgcap') classifyCaptionLists(child);
				setElement(child, block.tag, properties);

				// Raw opening and closing tags around untouched sibling nodes keep Astro's image
				// processing intact; rehype reparses them into one figure element.
				if (name === 'imgcap' && isImageParagraph(node.children[index - 1])) {
					node.children.splice(index + 1, 0, { type: 'html', value: '</figure>' });
					node.children.splice(index - 1, 0, { type: 'html', value: '<figure class="essay-figure">' });
					index += 2;
				}
			}
		};
		transform(tree);
	};
}
