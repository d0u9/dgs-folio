// The configuration workspace: a file as a form, with its text beside it. The rewriting happens on the
// server, where jsonc-parser can change one value and leave the comments, the key order, and the
// indentation exactly as they were. Nothing is written to disk until Save, so the form and the source
// pane are two views of the same unsaved buffer.
import { showBrokenConfigs } from './broken-configs.js';
import { ConfigForm } from './config-form.js';
import { showMessage } from './elements.js';
import { FileChooser } from './file-list.js';
import { Latest } from './latest.js';
import { bindResizer } from './resizer.js';
import { languageName, post, request, text } from './server.js';

const find = (name) => document.querySelector(`#config-${name}`);

const presentations = {
	site: () => ({ group: 'site', title: text('content.sharedSettings'), detail: 'site.config.jsonc', label: text('config.siteLabel') }),
	about: ({ language }) => ({ group: 'about', title: languageName(language), detail: `about.${language}.json`, label: `About · ${languageName(language)}` }),
	project: ({ name }) => ({ group: 'projects', title: name, detail: text('config.projectDetail'), label: text('config.projectLabel', { name }) }),
	book: ({ name, language }) => ({ group: 'projects', title: text('config.volume', { name }), detail: `${languageName(language)} · book.${language}.json`, label: `${text('config.volume', { name })} · ${languageName(language)}` }),
	gallery: ({ name }) => ({ group: 'gallery', title: name, detail: text('config.galleryDetail'), label: `Gallery · ${name}` }),
};
const groupLabels = { site: text('config.site'), about: 'About', projects: text('config.projects'), gallery: 'Gallery' };
const presentationOf = (entry) => ({ ...entry, ...presentations[entry.kind](entry) });

// The source pane is for reading the file against the form, so what matters is how much of it is
// visible: it is dragged rather than folded away.
const minWidth = 240;
const minFormWidth = 360;

export class ConfigWorkspace {
	#editor = find('editor');
	#layout = document.querySelector('.config-layout');
	#form = new ConfigForm(find('fields'), {
		edit: (path, value, options) => this.#edit(path, value, options),
		refuse: (message) => this.#say(message, true),
	});
	#file;
	#value = null;
	#problems = [];
	#query = '';
	#dirty = false;
	#restoreWidth;
	#opening = new Latest();
	// Form edits share a queue until the author types. That starts a different draft,
	// invalidating queued edits as well as pending readings of the previous text.
	#typing = new Latest();
	#formMatches = () => false;
	#files = new FileChooser({
		select: find('entry'),
		list: find('list'),
		openId: () => this.#file?.id,
		mayLeave: () => !this.#dirty || confirm(text('config.confirmSwitch')),
		open: (id) => this.#open(id),
		stay: () => this.#opening.next(),
	});
	// Edits are queued: each one rewrites the whole text, so two in flight at once would race.
	#edits = Promise.resolve();

	constructor() {
		find('file-filter').addEventListener('input', () => this.#renderList());
		this.#bindSearch();
		this.#bindSource();
		document.querySelector('#save-config').addEventListener('click', () => this.save());
	}

	/** Whether the open file holds changes that are not on disk yet. */
	get isDirty() { return this.#dirty; }

	setVisible(visible) {
		this.#opening.next();
		for (const name of ['actions', 'status', 'workspace']) find(name).hidden = !visible;
	}

	/** Reads the list of files again and opens the chosen one. */
	async load() {
		const isLast = this.#opening.next();
		const entries = await request('/api/configs');
		if (!isLast()) return;
		this.#files.offer(entries.map(presentationOf));
		this.#renderList();
		await this.#files.openChosen();
	}

	async save() {
		try {
			// Another file may be open by the time the answer arrives.
			const file = this.#file;
			await this.#edits;
			if (file !== this.#file) return;
			const source = this.#editor.value;
			const result = await post('/api/config', { id: file.id, source, version: file.version });
			file.version = result.version;
			file.source = source;
			if (file === this.#file && source === this.#editor.value) {
				this.#setDirty(false);
				this.#say(result.restart ? text('menu.restart') : text('saved', { path: result.path }));
			}
			await showBrokenConfigs();
		} catch (error) { this.#say(error.message, true); }
	}

	#say(message, isError) {
		showMessage(find('message'), message, isError);
	}

	#setDirty(dirty) {
		this.#dirty = dirty;
		find('source-note').textContent = dirty ? text('unsaved') : '';
	}

	#renderList() {
		const query = find('file-filter').value.trim().toLocaleLowerCase();
		const presented = this.#files.entries;
		const matching = query ? presented.filter((entry) => `${groupLabels[entry.group]} ${entry.title} ${entry.detail} ${entry.path}`.toLocaleLowerCase().includes(query)) : presented;
		const groups = Object.entries(groupLabels).map(([group, label]) => ({ label, entries: matching.filter((entry) => entry.group === group) }));
		find('list-count').textContent = query ? `${matching.length} / ${presented.length}` : text('config.fileCount', { count: presented.length });
		this.#files.render(groups);
	}

	async #open(id) {
		const isLast = this.#opening.next();
		const file = await request(`/api/config?id=${encodeURIComponent(id)}`);
		if (!isLast()) return;
		this.#file = file;
		this.#editor.value = this.#file.source;
		this.#value = this.#file.value;
		this.#problems = this.#file.problems;
		this.#formMatches = this.#typing.next();
		find('path').textContent = this.#file.path;
		find('form-title').textContent = presentationOf(this.#file).label;
		find('search').value = '';
		this.#query = '';
		find('search-clear').hidden = true;
		this.#form.forgetGroups();
		this.#renderForm();
		this.#setDirty(false);
		this.#files.select(id);
		this.#renderList();
		this.#say('');
	}

	#bindSearch() {
		const search = find('search');
		const look = () => {
			this.#query = search.value.trim().toLocaleLowerCase();
			find('search-clear').hidden = !this.#query;
			find('fields').scrollTop = 0;
			this.#renderForm();
		};
		search.addEventListener('input', look);
		find('search-clear').addEventListener('click', () => {
			search.value = '';
			look();
			search.focus();
		});
		find('collapse-all').addEventListener('click', () => this.#form.setAllOpen(false));
		find('expand-all').addEventListener('click', () => this.#form.setAllOpen(true));
	}

	#renderForm() {
		const count = this.#form.render(this.#value, this.#query, this.#file?.kind, this.#problems);
		find('search-status').textContent = this.#query ? text('config.found', { count }) : '';
	}

	#edit(path, value, { insert = false, remove = false, rerender = true } = {}) {
		// An edit belongs to the file it was made in, which may be closed before its turn or its answer comes.
		const current = this.#formMatches;
		if (!current()) {
			this.#say(text('config.sourceChanged'), true);
			return;
		}
		this.#edits = this.#edits.then(async () => {
			if (!current()) return;
			const result = await post('/api/config/edit', { id: this.#file.id, source: this.#editor.value, path, insert, ...(remove ? {} : { value }) });
			if (!current()) return;
			this.#value = result.value;
			this.#problems = result.problems;
			// Same rule as the Markdown form: a rewrite that lands on identical text is not an edit.
			if (result.source !== this.#editor.value) {
				this.#editor.value = result.source;
				this.#setDirty(true);
				this.#say(text('unsaved'));
			}
			if (rerender) this.#renderForm();
			else this.#form.showProblems(this.#problems);
		}).catch((error) => { if (current()) this.#say(error.message, true); });
		return this.#edits;
	}

	#bindSource() {
		this.#editor.addEventListener('input', () => {
			this.#typing.next();
			this.#setDirty(true);
			this.#say(text('unsaved'));
		});
		// The file may have been reshaped by hand, so once the typing stops the form asks for a fresh
		// reading of the text rather than going on showing the shape it was built from.
		this.#editor.addEventListener('change', async () => {
			const current = this.#typing.next();
			try {
				const { value, problems } = await post('/api/config/edit', { id: this.#file.id, source: this.#editor.value, path: [] });
				if (!current()) return;
				this.#formMatches = current;
				this.#value = value;
				this.#problems = problems;
				this.#renderForm();
			} catch (error) { if (current()) this.#say(error.message, true); }
		});
		find('source-toggle').addEventListener('click', () => this.#setSourceVisible(find('workspace').classList.contains('is-source-hidden')));
		this.#restoreWidth = bindResizer(find('resizer'), {
			storageKey: 'editor-config-source-width',
			defaultWidth: 416,
			layout: this.#layout,
			property: '--config-source-width',
			column: find('source'),
			side: 'right',
			min: minWidth,
			max: (room) => (room > 0 ? Math.max(minWidth, room - find('fields').getBoundingClientRect().left - minFormWidth) : Number.POSITIVE_INFINITY),
		});
	}

	#setSourceVisible(visible) {
		find('workspace').classList.toggle('is-source-hidden', !visible);
		find('source-toggle').setAttribute('aria-expanded', String(visible));
		find('source-toggle').textContent = visible ? text('config.hideSource') : text('config.showSource');
		if (visible) this.#restoreWidth();
	}
}
