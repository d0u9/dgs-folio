// The template workspace: the Markdown files a new Writing or Journal bundle starts from.
import { showMessage } from './elements.js';
import { FileChooser } from './file-list.js';
import { Latest } from './latest.js';
import { bindLineNumbers, updateLineNumbers } from './line-numbers.js';
import { post, request, text } from './server.js';

const find = (name) => document.querySelector(`#template-${name}`);

const presentationOf = (entry) => {
	const [type, language] = entry.id.split('-');
	const group = type === 'writing' ? 'Writing' : 'Journal';
	return { ...entry, group, language, title: text(`template.${language}`), detail: text(`template.${language}Detail`) };
};

export class TemplateWorkspace {
	#editor = find('editor');
	#file;
	#dirty = false;
	#opening = new Latest();
	#files = new FileChooser({
		select: find('entry'),
		list: find('list'),
		openId: () => this.#file?.id,
		mayLeave: () => !this.#dirty || confirm(text('template.confirmSwitch')),
		open: (id) => this.#open(id),
		stay: () => this.#opening.next(),
	});

	constructor() {
		bindLineNumbers(this.#editor);
		this.#editor.addEventListener('input', () => { this.#dirty = true; this.#say(text('unsaved')); });
		document.querySelector('#save-template').addEventListener('click', () => this.save());
	}

	/** Whether the open file holds changes that are not on disk yet. */
	get isDirty() { return this.#dirty; }

	setVisible(visible) {
		this.#opening.next();
		for (const name of ['actions', 'status', 'workspace']) find(name).hidden = !visible;
	}

	/** Reads the list of templates again and opens the chosen one. */
	async load() {
		const isLast = this.#opening.next();
		const entries = await request('/api/templates');
		if (!isLast()) return;
		this.#files.offer(entries.map(presentationOf));
		this.#renderList();
		await this.#files.openChosen();
	}

	async save() {
		try {
			// Another file may be open by the time the answer arrives.
			const file = this.#file;
			const source = this.#editor.value;
			const result = await post('/api/template', { id: file.id, source, version: file.version });
			file.version = result.version;
			file.source = source;
			if (file !== this.#file) return;
			this.#dirty = false;
			this.#say(text('saved', { path: result.path }));
		} catch (error) { this.#say(error.message, true); }
	}

	#say(message, isError) {
		showMessage(find('message'), message, isError);
	}

	#renderList() {
		const presented = this.#files.entries;
		find('list-count').textContent = text('template.count', { count: presented.length });
		const groups = ['Writing', 'Journal'].map((label) => ({ label, entries: presented.filter((entry) => entry.group === label) }));
		this.#files.render(groups);
	}

	async #open(id) {
		const isLast = this.#opening.next();
		const file = await request(`/api/template?id=${encodeURIComponent(id)}`);
		if (!isLast()) return;
		this.#file = file;
		const { group, language, title } = presentationOf(this.#file);
		this.#editor.value = this.#file.source;
		find('path').textContent = this.#file.path;
		find('kicker').textContent = text('template.kind', { group });
		find('title').textContent = title;
		find('description').textContent = text(`template.${this.#file.id}`);
		find('target').textContent = text('template.target', { group, language });
		find('filename').textContent = `${language}.md`;
		this.#dirty = false;
		updateLineNumbers(this.#editor);
		this.#files.select(id);
		this.#renderList();
		this.#say('');
	}
}
