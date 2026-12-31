// The `:::name` block vocabulary this package documents in README.md, as a remark plugin.
//
// This is one implementation of the class contract, not the contract itself. A host application
// that already renders Markdown keeps its own renderer and simply emits the same class names; this
// plugin exists so the CLI works on its own, for people who have no such renderer.
//
// Markdown collapses a single newline inside a paragraph into a space, which would destroy the
// line rhythm these blocks exist to protect. Authored line breaks therefore become real `<br>`
// elements, and everything else is rendered normally: each blank-line run is its own `<p>`, and
// inline markup keeps working.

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

// mdast keeps an authored line break as a newline inside a text node. Turn those into `break`
// nodes so the rhythm survives in the WeChat client, which ignores `white-space`.
const hardenLineBreaks = (node) => {
	if (!node.children) return;
	const children = [];
	for (const child of node.children) {
		if (child.type === 'text' && child.value.includes('\n')) {
			child.value.split('\n').forEach((line, index) => {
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

// Captions occasionally enumerate several photographs or notes. Tag the lists so they take the
// caption's type rather than the body's.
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

// `::demo[Caption]{...}` stands for an interactive example. A WeChat article runs no scripts, so the
// caption takes its place.
const isDemo = (node) => node.type === 'leafDirective' && node.name === 'demo' && node.children.length > 0;

// Beyond that this dialect has only `:::` blocks; there is no inline directive syntax. remark-directive still
// claims every colon followed by a word or a digit, so `10:30` would lose its minutes and split the
// paragraph around an empty element. Put the author's own characters back instead.
const restoreInlineDirectives = (node, source) => {
	if (!node.children) return;
	node.children = node.children.map((child) => {
		if (isDemo(child)) {
			restoreInlineDirectives(child, source);
			return { type: 'paragraph', children: child.children };
		}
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

export default function remarkWechatBlocks() {
	return (tree, file) => {
		restoreInlineDirectives(tree, String(file?.value ?? ''));
		const transform = (node) => {
			if (!node.children) return;
			for (const child of node.children) {
				if (child.type !== 'containerDirective') {
					transform(child);
					continue;
				}
				const block = BLOCKS[child.name.toLowerCase()];
				if (!block) {
					transform(child);
					continue;
				}
				if (child.name.toLowerCase() === 'spacer') {
					const height = heightValue(child.attributes?.height, '3rem');
					child.children = [];
					setElement(child, block.tag, { class: block.className, 'data-height': height, 'aria-hidden': 'true' });
					continue;
				}
				hardenLineBreaks(child);
				const properties = { class: block.className };
				if (child.name.toLowerCase() === 'center') {
					const height = heightValue(child.attributes?.height);
					if (height) properties['data-height'] = height;
				}
				if (child.name.toLowerCase() === 'imgcap') classifyCaptionLists(child);
				setElement(child, block.tag, properties);
			}
		};
		transform(tree);
	};
}
