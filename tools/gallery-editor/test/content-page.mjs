// What the page tests of Writing, Journal and the WeChat dialog share.
import { openPage } from '../../../scripts/test-chrome.mjs';
import { readSource } from '../../../scripts/source-rules.mjs';
import { startEditor } from './harness.mjs';

export const messages = JSON.parse(readSource('tools/gallery-editor/locales/zh.json'));
export const message = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), messages[key]);

export const second = 'content/writing/260102-second';
export const entry = 'content/journal/2026/260102-0304';
const page = (title) => `---\ntitle: ${title}\ndescription: Invented.\n---\n\nBody of ${title}.\n`;
export const files = {
	[`${second}/index.md`]: '---\ndate: 2026-01-02T00:00:00+09:00\ndraft: false\narchived: false\nurlSlug: auto\ntags:\n  - pub/travel\n  - private\n---\n',
	[`${second}/en.md`]: page('Second'), [`${second}/zh.md`]: page('Second in Chinese'),
	[`${second}/images/1.jpg`]: 'one', [`${second}/images/2.jpg`]: 'two',
	'content/writing/260103-old/index.md': '---\ndate: 2026-01-03T00:00:00+09:00\ndraft: false\narchived: true\n---\n',
	'content/writing/260103-old/en.md': page('Old'), 'content/writing/260103-old/zh.md': page('Old in Chinese'),
	'content/journal/2025/250601-1200/index.md': '---\ndate: 2025-06-01T12:00:00+09:00\ntags: [travel]\nimages: auto\nlink: none\n---\n',
	'content/journal/2025/250601-1200/en.md': 'Summer.\n', 'content/journal/2025/250601-1200/zh.md': 'Summer in Chinese.\n',
	'content/journal/2025/250601-1200/images/a.jpg': 'a', 'content/journal/2025/250601-1200/images/b.jpg': 'b',
};

const prepare = async () => {
	window.find = (selector) => document.querySelector(selector);
	window.until = async (check) => {
		for (let attempt = 0; attempt < 500; attempt += 1) {
			if (check()) return;
			await new Promise((resolve) => { setTimeout(resolve, 10); });
		}
		throw new Error(`Timed out: ${check}`);
	};
	window.editor = find('#markdown-editor');
	window.journal = (language) => find(`[data-journal-language="${language}"]`);
	window.said = () => find('#content-message').textContent;
	window.key = (name, options = {}, target = document.body) => !target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...options }));
	window.undo = (shiftKey = false) => key('z', { metaKey: true, shiftKey });
	window.type = (box, value) => { box.dispatchEvent(new InputEvent('beforeinput', { bubbles: true })); box.value = value; box.dispatchEvent(new Event('input', { bubbles: true })); };
	window.change = (box, value) => { if (typeof value === 'boolean') box.checked = value; else box.value = value; box.dispatchEvent(new Event('change', { bubbles: true })); };
	window.tab = (language) => find(`[data-language="${language}"]`);
	window.entries = () => [...document.querySelectorAll('#entry-list [role="option"]')];
	window.entryNamed = (id) => entries().find((option) => option.firstChild.textContent.includes(id));
	window.images = () => [...document.querySelectorAll('#asset-list .asset > span:first-of-type')].map((name) => name.textContent);
	window.fieldOf = (label) => [...document.querySelectorAll('#index-fields .index-field')].find((field) => field.querySelector('strong').textContent === label);
	window.lineOf = (name) => editor.value.match(new RegExp(`^${name}:.*$`, 'm'))?.[0];
	window.drag = (kind, target, dataTransfer) => target.dispatchEvent(new DragEvent(kind, { dataTransfer, bubbles: true, cancelable: true }));
	window.leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
	window.address = () => decodeURIComponent(location.pathname);
	window.asked = [];
	window.answers = [];
	window.confirm = (question) => { asked.push(question); return answers.shift(); };
	window.prompt = (question, value) => { asked.push([question, value ?? null]); return answers.shift(); };
	// The page listens for its keys once the tags are there, the last thing it reads.
	await until(() => performance.getEntriesByType('resource').some(({ name, responseEnd }) => name.endsWith('/api/tags') && responseEnd));
	await new Promise((resolve) => { setTimeout(resolve, 50); });
};

/** The page at `address`, with the bundles above and `extra` files. */
export const openContent = async (t, address, extra = {}, navigation) => {
	const editor = await startEditor(t, { extra: { ...files, ...extra }, navigation });
	const evaluate = await openPage(t, `${editor.origin}${address}`);
	await evaluate(prepare);
	return { editor, evaluate };
};
