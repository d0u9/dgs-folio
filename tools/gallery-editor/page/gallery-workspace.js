// The Collection and Project workspaces: one gallery at a time, its photographs and gallery.jsonc beside them.
import { optionsOf, showMessage } from './elements.js';
import { Gallery } from './gallery.js';
import { GalleryColumns } from './gallery-columns.js';
import { GalleryList } from './gallery-list.js';
import { Latest } from './latest.js';
import { togglePanel } from './panels.js';
import { PhotoDrawer } from './photo-drawer.js';
import { bindResizer } from './resizer.js';
import { post, request, text } from './server.js';
import { imagesAmong, uploadImages } from './upload.js';

const find = (id) => document.querySelector(`#${id}`);

// Clamped so the drag can never squeeze either side into uselessness.
const minSourceWidth = 240;
const minListWidth = 560;

export class GalleryWorkspace {
	#select = find('gallery');
	#saveButton = find('save');
	#layout = find('gallery-layout');
	#columns = new GalleryColumns(find('photo-list'));
	#list = new GalleryList(find('photo-list'), {
		open: (index) => this.#drawer.open(this.#gallery, index),
		move: (from, to) => this.#change(() => this.#gallery.move(from, to), text('gallery.orderChanged')),
		// Hiding keeps the entry, its metadata, and its position; only the site skips it.
		setHidden: (image, hidden) => this.#change(() => { image.hidden = hidden; }, hidden ? text('gallery.photoHidden', { filename: image.filename }) : text('gallery.photoShown', { filename: image.filename })),
		setCover: (filename) => this.#change(() => this.#gallery.setCover(filename), text('gallery.coverChanged'), { rerender: false }),
		setWords: (image, language, field, value, label) => this.#change(() => { image[language][field] = value; }, text('gallery.fieldChanged', { field: label }), { rerender: false }),
		upload: (files) => this.#upload(files),
	});
	#drawer = new PhotoDrawer({
		onChange: () => this.#compare(text('unsaved')),
		onClose: () => this.#renderList(),
		onDelete: (image) => this.#delete(image),
	});
	#gallery;
	#opening = new Latest();
	// What the bar says while nothing is unsaved.
	#restingMessage = '';
	#onOpen;

	/** `onOpen` gets the id of the gallery that was opened, or nothing when there is none to open. */
	constructor({ onOpen }) {
		this.#onOpen = onOpen;
		this.#bindSource();
		this.#select.addEventListener('change', async () => {
			if (this.isDirty && !confirm(text('gallery.confirmSwitch'))) {
				this.#select.value = this.#gallery.id;
				this.#opening.next();
				this.#compare(text('unsaved'));
				return;
			}
			await this.#open(this.#select.value);
		});
		this.#saveButton.addEventListener('click', () => this.save());
		const upload = find('gallery-upload');
		upload.addEventListener('change', async () => { await this.#upload(upload.files); upload.value = ''; });
	}

	/** Whether the open gallery holds changes that are not on disk yet. */
	get isDirty() { return Boolean(this.#gallery?.isDirty); }

	setVisible(visible) {
		this.#publishedSection = false;
		this.#opening.next();
		for (const id of ['gallery-status', 'gallery-layout', 'gallery-actions']) find(id).hidden = !visible;
	}

	/** Reads which galleries there are, and opens one of `workspace`: the one named `id`, or else the first. */
	async load(workspace, id) {
		this.#columns.load(workspace);
		const isLast = this.#opening.next();
		const galleries = await request('/api/galleries');
		if (!isLast()) return;
		const matching = galleries.filter(({ kind }) => kind === workspace);
		this.#select.replaceChildren(...optionsOf(matching));
		const wanted = matching.some((item) => item.id === id) ? id : matching[0]?.id;
		if (wanted) await this.#open(wanted);
		else this.#onOpen('');
	}

	async save() {
		if (!this.#gallery || !this.#mayDropMissing()) return;
		await this.#whileSaving(text('saving'), async () => {
			// Another gallery may be open by the time the answer arrives.
			const gallery = this.#gallery;
			gallery.normalizeDates();
			if (this.#drawer.isOpen) this.#drawer.render();
			const result = await post('/api/gallery', gallery.toRequest());
			gallery.accept(result);
			if (gallery !== this.#gallery) return;
			this.#renderSource();
			this.#restingMessage = text('saved', { path: result.path });
			this.#say(this.#restingMessage);
		});
	}

	/** Takes the last change back, or with `forth` makes it again. Returns whether there was one. */
	restore(forth) {
		if (!this.#gallery?.restore(forth)) return false;
		this.#renderList();
		if (this.#drawer.isOpen) this.#drawer.render();
		this.#compare(text('undone'));
		return true;
	}

	#say(message, isError) { showMessage(find('message'), message, isError); }

	#compare(changeMessage) {
		this.#say(this.#gallery.compare() ? changeMessage : this.#restingMessage);
		this.#renderSource();
	}

	#change(change, message, { rerender = true } = {}) {
		this.#gallery.remember();
		change();
		if (rerender) this.#renderList();
		this.#compare(message);
	}

	/** Runs `action` with the save button out of reach, and says why it failed. */
	async #whileSaving(message, action) {
		this.#saveButton.disabled = true;
		if (message) this.#say(message);
		try { await action(); } catch (error) { this.#say(error.message, true); } finally { this.#saveButton.disabled = false; }
	}

	// Saving drops the entries whose image is gone, so it asks first.
	#mayDropMissing() {
		const { missingImages } = this.#gallery;
		return !missingImages.length || confirm(text('confirm-drop-missing', { names: missingImages.join('\n') }));
	}

	#publishedSection = false;

	publicationFailed(message) { this.#say(message, true); }

	setPublication(active) {
		this.#publishedSection = active;
		this.#renderLink(this.#gallery?.publicPath);
	}

	#renderLink(publicPath) {
		const view = find('gallery-view');
		view.hidden = !publicPath || !this.#publishedSection;
		if (view.hidden) view.removeAttribute('href');
		else view.href = publicPath;
	}

	async #open(id) {
		const isLast = this.#opening.next();
		await this.#whileSaving(text('loading'), async () => {
			const data = await request(`/api/gallery?id=${encodeURIComponent(id)}`);
			if (!isLast()) return;
			this.#gallery = new Gallery(data);
			const { configPath, publicPath, missingImages } = this.#gallery;
			this.#select.value = id;
			this.#onOpen(id);
			find('path').textContent = configPath;
			this.#renderSource();
			this.#renderLink(publicPath);
			this.#drawer.close();
			this.#restingMessage = missingImages.length ? text('missing-images', { names: missingImages.join('、') }) : '';
			this.#say(this.#restingMessage);
		});
	}

	async #delete({ filename }) {
		if (!confirm(text('gallery.confirmDelete', { filename })) || !this.#mayDropMissing()) return;
		await this.#whileSaving(text('deleting', { filename }), async () => {
			const isLast = this.#opening.watch();
			this.#gallery.normalizeDates();
			const result = await post('/api/gallery/delete', { ...this.#gallery.toRequest(), filename });
			// The gallery is read again, unless another one was asked for meanwhile.
			if (!isLast()) return;
			this.#drawer.close();
			await this.#open(this.#gallery.id);
			this.#say(text('deleted', { name: result.deleted }));
		});
	}

	async #upload(files) {
		const images = imagesAmong(files);
		if (!images.length) return;
		const gallery = this.#gallery;
		await this.#whileSaving('', async () => {
			await uploadImages(images, {
				route: '/api/gallery/upload',
				target: () => ({ id: gallery.id }),
				say: (message) => this.#say(message),
				added: (filename, bytes) => {
					gallery.remember();
					gallery.add(filename, bytes);
				},
			});
			this.#renderList();
			this.#compare(gallery === this.#gallery ? text('gallery.photosAdded', { count: images.length }) : text('unsaved'));
		});
	}

	#renderList() {
		find('gallery-count').textContent = this.#gallery ? text('count.photographs', { count: this.#gallery.images.length }) : '';
		this.#list.render(this.#gallery);
	}

	// Shows the file as it is on disk. It goes stale while there are unsaved edits, which is worth
	// saying out loud rather than showing a guess at what a save would produce.
	#renderSource() {
		find('gallery-source-text').textContent = this.#gallery.source ?? '';
		find('gallery-source-note').textContent = this.isDirty ? text('gallery.sourceStale') : '';
	}

	#bindSource() {
		const panel = find('gallery-source');
		const toggle = find('gallery-source-toggle');
		// gallery.jsonc is the one column offered twice -- as a column and as a link in the status bar,
		// where this workspace has always kept it -- so both controls always say the same thing.
		panel.addEventListener('fold', ({ detail: { collapsed } }) => {
			toggle.textContent = text(collapsed ? 'panel.expandSource' : 'panel.closeSource');
			toggle.setAttribute('aria-expanded', String(!collapsed));
		});
		toggle.addEventListener('click', () => togglePanel(panel));
		bindResizer(find('gallery-source-resizer'), {
			storageKey: 'gallerySourceWidth',
			defaultWidth: 416,
			layout: this.#layout,
			property: '--gallery-source-width',
			column: panel,
			side: 'right',
			min: minSourceWidth,
			max: (room) => (room > 0 ? Math.max(minSourceWidth, room - minListWidth) : Number.POSITIVE_INFINITY),
		});
	}
}
