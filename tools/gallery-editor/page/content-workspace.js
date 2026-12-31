// The Writing and Journal workspaces: one bundle at a time, its text, its settings and its photographs.
import { journalAddress, writingAddress, writingPreviewAddress } from '../lib/page-address.mjs';
import { writingSlug } from '../lib/writing-slug.mjs';
import { Bundle } from './bundle.js';
import { BundleForm } from './bundle-form.js';
import { showMessage } from './elements.js';
import { EntryList } from './entry-list.js';
import { readScalar } from './frontmatter-edit.js';
import { bundleImageUrl, ImagePanel } from './image-panel.js';
import { Latest } from './latest.js';
import { MarkdownEditors } from './markdown-editors.js';
import { bindResizer } from './resizer.js';
import { post, request, text } from './server.js';
import { SidePanel } from './side-panel.js';
import { TagEditor } from './tag-editor.js';
import { imagesAmong, uploadImages } from './upload.js';
import { WechatDialog } from './wechat-dialog.js';

const find = (id) => document.querySelector(`#${id}`);
const postContent = (action, body) => post(`/api/content/${action}`, body);
const markdownImage = (filename) => `\n\n![${filename.replace(/\.[^.]+$/, '')}](./images/${filename})\n\n`;
const renameHints = { writing: text('content.renameWriting'), journal: text('content.renameJournal') };

// The list column is draggable, since directory names are long and the editor still needs room.
const minWidth = 150;
const minEditorWidth = 520;

export class ContentWorkspace {
	#workspace = find('content-workspace');
	#type = 'writing';
	#publishedSection = false;
	#publicationNote = '';
	// The file that is open, or `journal` for both bodies of a Journal entry.
	#view = 'zh';
	#bundle;
	#opening = new Latest();
	#onOpen;
	#entries = new EntryList({
		openId: () => this.#bundle?.id,
		mayLeave: () => !this.isDirty || confirm(text('content.confirmSwitch')),
		open: (id) => this.#open(id),
		onStay: (message) => { this.#opening.next(); this.#say(message); },
	});
	#editors = new MarkdownEditors({
		onBeforeInput: () => this.#remember(),
		onInput: () => this.#onTyped(),
		onFiles: (files) => this.#upload(files, { insert: true }),
		onImage: (filename) => this.#insertImage(filename),
	});
	#images = new ImagePanel({ onUpload: (files) => this.#upload(files), onDelete: (filename) => this.#deleteImage(filename) });
	#side = new SidePanel({ onInsert: (make) => this.#insert(make) });
	#tags = new TagEditor({ onChange: (markdown) => this.#edit('index', markdown) });
	#form = new BundleForm({ tags: this.#tags, edit: (file, markdown) => this.#edit(file, markdown) });
	#wechat = new WechatDialog({
		article: (language) => {
			this.#readEditors();
			return { id: this.#bundle.id, index: this.#bundle.textOf('index'), markdown: language ? this.#bundle.textOf(language) : '' };
		},
		imageUrl: (filename) => new URL(bundleImageUrl(this.#bundle, filename), window.location.href).href,
	});

	/** `onOpen(id, view)` follows what is open. It gets no id when there is nothing to open. */
	constructor({ onOpen }) {
		this.#onOpen = onOpen;
		document.querySelectorAll('[data-language]').forEach((button) => button.addEventListener('click', () => this.showView(button.dataset.language)));
		find('save-content').addEventListener('click', () => this.save());
		find('new-content').addEventListener('click', () => this.#create());
		find('rename-content').addEventListener('click', () => this.#rename());
		find('delete-content').addEventListener('click', () => this.#delete());
		this.#bindWidth();
	}

	/** Whether the open bundle holds changes that are not on disk yet. */
	get isDirty() { return Boolean(this.#bundle?.isDirty); }

	get view() { return this.#view; }

	setVisible(visible, workspace) {
		this.#publishedSection = false;
		this.#opening.next();
		this.#workspace.hidden = !visible;
		for (const id of ['entry-panel', 'entry-resizer', 'content-actions']) find(id).hidden = !visible;
		this.#wechat.setOffered(workspace === 'writing');
	}

	/** Opens an entry of `type`, the one named `id` or else the first, in a language. */
	async load(type, id, view = 'zh') {
		this.#type = type;
		this.#workspace.dataset.contentType = type;
		this.#view = view;
		this.#entries.setType(type);
		await this.#loadEntries(id);
	}

	/** Reads the tags to choose from, those of the whole website. */
	async readTags() {
		try {
			this.#tags.offer(await request('/api/tags'));
			if (this.#bundle && this.#view === 'index') this.#form.showTags();
		} catch (error) { this.#say(text('tags-unavailable', { detail: error.message }), true); }
	}

	async save() {
		if (!this.#bundle) return;
		this.#readEditors();
		await this.#attempt(async () => {
			// Another entry may be open by the time the answer arrives.
			const bundle = this.#bundle;
			const result = await postContent('item', bundle.toRequest());
			bundle.accept(result);
			if (bundle === this.#bundle) this.#say(text('saved', { path: result.path }));
		});
	}

	/** Takes the last change back, or with `forth` makes it again. Returns whether there was one. */
	restore(forth) {
		if (!this.#bundle?.restore(forth)) return false;
		this.#renderImages();
		this.#show(this.#view);
		this.#say(text('undone'));
		return true;
	}

	/** Shows a file of the open bundle: `zh`, `en` or `index`. */
	showView(view) {
		this.#readEditors();
		this.#show(view);
	}

	#say(message, isError) { showMessage(find('content-message'), message, isError); }

	async #attempt(action) {
		try { await action(); } catch (error) { this.#say(error.message, true); }
	}

	// ---- Opening ----

	async #loadEntries(preferredId) {
		const isLast = this.#opening.next();
		const id = await this.#entries.load(preferredId);
		if (!isLast()) return;
		if (id) { await this.#open(id); return; }
		this.#onOpen('');
		this.#say(this.#entries.isEmpty ? text('content.empty') : text('content.emptyBox'));
	}

	async #open(id) {
		const isLast = this.#opening.next();
		const data = await request(`/api/content/item?type=${this.#type}&id=${encodeURIComponent(id)}`);
		if (!isLast()) return;
		this.#bundle = new Bundle(data);
		this.#wechat.invalidate(text('wechat.chooseLanguage'));
		this.#renderImages();
		this.#show(this.#view);
		this.#entries.select(id);
		this.#say('');
	}

	#show(asked) {
		const view = this.#type === 'journal' && asked !== 'index' ? 'journal' : asked;
		this.#view = view;
		this.#editors.show(this.#bundle, view);
		find('content-path').textContent = `content/${this.#type}/${this.#bundle.id}/${view === 'journal' ? 'zh.md · en.md' : `${view}.md`}`;
		this.#renderLinks();
		this.#side.offerBlocks(this.#type === 'writing' && view !== 'index');
		this.#tags.panel.hidden = view !== 'index';
		this.#form.show(this.#bundle, view);
		this.#editors.renumber();
		this.#form.render();
		this.#renderTabs();
		this.#onOpen(this.#bundle.id, view);
	}

	#renderTabs() {
		const isJournal = this.#type === 'journal';
		document.querySelector('.language-tabs').classList.toggle('is-journal', isJournal);
		document.querySelectorAll('[data-language]').forEach((button) => {
			const { language } = button.dataset;
			if (language === 'index') button.textContent = isJournal ? text('content.entrySettings') : text('content.sharedSettings');
			else button.hidden = (language === 'journal') !== isJournal;
			button.classList.toggle('is-active', language === this.#view);
		});
	}

	publicationFailed(message) { this.#say(message, true); }

	/** `active` is undefined while the answer is awaited. `note` says why there are no public pages. */
	setPublication(active, { note = '' } = {}) {
		this.#publishedSection = active;
		this.#publicationNote = note;
		if (this.#bundle) this.#renderLinks();
	}

	#renderLinks() {
		const index = this.#bundle.textOf('index');
		const slug = writingSlug(this.#bundle.id, readScalar(index, 'urlSlug'));
		const isJournal = this.#type === 'journal';
		const active = this.#publishedSection;
		const published = isJournal || readScalar(index, 'draft') !== 'true';
		// /journal/ shows only the most recent entries, so a Journal entry is opened on its year's page,
		// which always holds it: the year its `date` is written in.
		const year = readScalar(index, 'date').match(/^\d{4}/)?.[0] ?? this.#bundle.id.split('/')[0];
		// The Index and parallel Journal tabs are not one language, so they open the English site.
		const language = this.#view === 'zh' ? 'zh' : 'en';
		find('content-view').hidden = !active || !published;
		if (!active) find('content-view').removeAttribute('href');
		else find('content-view').href = isJournal ? journalAddress(this.#bundle.id, year, language) : writingAddress(slug, language);
		find('content-view-note').hidden = active === undefined || (active && published);
		find('content-view-note').textContent = !active ? this.#publicationNote : published ? '' : text('content.isDraft');
		// A draft has no built page, so the preview route only exists while the dev server is running.
		find('content-preview').hidden = !active || published;
		if (!active) find('content-preview').removeAttribute('href');
		else find('content-preview').href = writingPreviewAddress(encodeURIComponent(slug), this.#view === 'en' ? 'en' : 'zh');
	}

	// The photo count belongs to the bundle, so it is rendered apart from the message beside it and is
	// never cleared by a save, an upload, or an error.
	#renderImages() {
		find('content-count').textContent = text('count.photographs', { count: this.#bundle.images.length });
		this.#images.render(this.#bundle);
	}

	// ---- Editing ----

	#readEditors() { if (this.#bundle) this.#editors.readInto(this.#bundle, this.#view); }

	#remember() {
		this.#readEditors();
		this.#bundle?.remember();
	}

	#markDirty() {
		this.#bundle?.touch();
		this.#say(text('unsaved'));
		this.#wechat.invalidate();
	}

	#onTyped() {
		this.#readEditors();
		this.#markDirty();
		if (!this.#bundle) return;
		// Keep the form showing what the source now says. Safe to rebuild: focus is in the textarea.
		this.#form.refresh();
		if (this.#view === 'index') this.#form.showTags();
	}

	#edit(file, markdown) {
		this.#remember();
		this.#bundle.setText(file, markdown);
		if (this.#view === file) this.#editors.setText(markdown);
		this.#markDirty();
	}

	#insert(make) {
		this.#remember();
		this.#editors.insert(make);
		this.#readEditors();
		this.#markDirty();
	}

	#insertImage(filename) { if (this.#view !== 'index') this.#insert(() => markdownImage(filename)); }

	// ---- Photographs ----

	async #upload(files, { insert = false } = {}) {
		const images = imagesAmong(files);
		const bundle = this.#bundle;
		await uploadImages(images, {
			route: '/api/content/upload',
			target: () => ({ type: bundle.type, id: bundle.id }),
			say: (message) => this.#say(message),
			added: (filename, bytes) => {
				bundle.addImage(filename, bytes);
				this.#renderImages();
				if (insert && bundle === this.#bundle) this.#insertImage(filename);
			},
		});
		this.#form.render();
		this.#say(images.length ? text('content.uploaded', { count: images.length }) : text('content.nothingToUpload'));
	}

	async #deleteImage(filename) {
		if (!confirm(text('content.confirmDeleteImage', { filename }))) return;
		this.#say(text('deleting', { filename }));
		await this.#attempt(async () => {
			// Take only the image list from the reread bundle. The rest of the response is the Markdown
			// as it sits on disk, and adopting that would throw away edits the author has not saved yet
			// -- deleting a file never touches them.
			const bundle = this.#bundle;
			const { images } = await postContent('delete-image', { type: bundle.type, id: bundle.id, filename });
			bundle.setImages(images);
			this.#renderImages();
			this.#form.render();
			this.#say(text('deleted', { name: filename }));
		});
	}

	// ---- The bundle as a whole ----

	async #create() {
		const isWriting = this.#type === 'writing';
		const slug = isWriting ? prompt(text('content.askName')) : '';
		if (isWriting && !slug) return;
		await this.#attempt(async () => {
			const { id } = await postContent('create', { type: this.#type, slug });
			await this.#loadEntries(id);
			this.#say(text('content.created', { id }));
		});
	}

	async #rename() {
		if (!this.#bundle) return;
		// The rename moves the directory on disk, so any buffered edit would be lost with it.
		if (this.isDirty && !confirm(text('content.confirmRename'))) return;
		const oldId = this.#bundle.id;
		const newId = prompt(text('content.newName', { hint: renameHints[this.#type] }), oldId)?.trim();
		if (!newId || newId === oldId) return;
		await this.#attempt(async () => {
			const { id, index } = await postContent('rename', { type: this.#type, id: oldId, newId });
			this.#bundle.abandon();
			await this.#loadEntries(id);
			if (this.#type !== 'writing') { this.#say(text('renamed', { id })); return; }
			// A rename may or may not move the public page, so say which of the two just happened.
			const [before, slug] = [oldId, id].map((name) => writingSlug(name, readScalar(index, 'urlSlug')));
			this.#say(text(slug === before ? 'renamed-same-address' : 'renamed-new-address', { id, slug }));
		});
	}

	// The whole bundle goes, so the confirmation spells out what that includes: unlike the editor's
	// own undo there is no way back except git.
	async #delete() {
		if (!this.#bundle) return;
		const { id, images } = this.#bundle;
		const label = this.#type === 'writing' ? 'Writing' : 'Journal';
		if (!confirm(text('content.confirmDelete', { label, id, count: images.length }))) return;
		await this.#attempt(async () => {
			const result = await postContent('delete', { type: this.#type, id });
			this.#bundle = undefined;
			await this.#loadEntries();
			this.#say(text('deleted', { name: result.deleted }));
		});
	}

	// ---- Layout ----

	#bindWidth() {
		bindResizer(find('entry-resizer'), {
			storageKey: 'editor-entry-width',
			defaultWidth: 240,
			layout: document.querySelector('.content-layout'),
			property: '--entry-width',
			column: find('entry-panel'),
			side: 'left',
			min: minWidth,
			max: (room) => (room > 0 ? Math.max(minWidth, room - minEditorWidth) : Number.POSITIVE_INFINITY),
		});
	}
}
