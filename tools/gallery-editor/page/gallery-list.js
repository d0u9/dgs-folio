// The photographs of a gallery, one to a row. The list doubles as a proofreading view, so each row
// shows both languages' title and description in full rather than the single filled-in line a
// summary would pick. What the reader does with a row is handed to `actions`.
import { el } from './elements.js';
import { sizeLabel } from './photo-size.js';
import { endpoint, languageName, text } from './server.js';

/** Where the page gets a photograph of a gallery from. */
export const imageUrl = (gallery, { filename }) => endpoint(`/image?id=${encodeURIComponent(gallery.id)}&filename=${encodeURIComponent(filename)}`);

const fillSummary = (row, image) => row.querySelectorAll('[data-lang]').forEach((column) => {
	const { title, description } = image[column.dataset.lang];
	for (const [field, value, missing] of [['title', title, text('gallery.noTitle')], ['description', description, text('gallery.noDescription')]]) {
		const words = column.querySelector(`.summary-${field}`);
		words.textContent = value || missing;
		words.classList.toggle('is-empty', !value);
	}
});

const isFileDrag = (event) => event.dataTransfer.types.includes('Files');

export class GalleryList {
	#list;
	#rows = document.querySelector('#photo-rows');
	#template = document.querySelector('#row-template');
	#gallery;
	#actions;
	#dragged = -1;

	/**
	 * `actions`: `open(index)`, `move(from, to)`, `setHidden(image, hidden)`, `setCover(filename)`,
	 * `setWords(image, language, field, value, label)` and `upload(files)`.
	 */
	constructor(list, actions) {
		this.#list = list;
		this.#actions = actions;
		this.#bindRows();
		this.#bindFiles();
		this.#bindSorting();
	}

	render(gallery) {
		this.#gallery = gallery;
		const previousTops = new Map([...this.#rows.children].map((row) => [row.dataset.filename, row.getBoundingClientRect().top]));
		let shown = 0;
		this.#rows.replaceChildren(...gallery.images.map((image, index) => {
			if (!image.hidden) shown += 1;
			return this.#row(image, index, image.hidden ? '—' : String(shown).padStart(2, '0'));
		}));
		requestAnimationFrame(() => this.#slideFrom(previousTops));
	}

	#row(image, index, number) {
		const row = this.#template.content.firstElementChild.cloneNode(true);
		Object.assign(row.dataset, { index, filename: image.filename });
		row.classList.toggle('is-hidden-image', Boolean(image.hidden));
		row.querySelector('.number').textContent = number;
		row.querySelector('img').src = imageUrl(this.#gallery, image);
		row.querySelector('.open-photo').ariaLabel = text('gallery.editPhoto', { number: index + 1 });
		const size = el('span', { className: 'image-size' });
		row.querySelector('.filename').replaceChildren(image.filename, size);
		sizeLabel(size, row.querySelector('img'), this.#gallery.bytesOf(image.filename));
		fillSummary(row, image);
		Object.assign(row.querySelector('.cover'), { value: image.filename, checked: this.#gallery.cover === image.filename });
		Object.assign(row.querySelector('.visible'), { checked: !image.hidden, title: image.hidden ? text('gallery.photoIsHidden') : text('gallery.photoIsShown') });
		row.querySelector('[data-move="-1"]').disabled = index === 0;
		row.querySelector('[data-move="1"]').disabled = index === this.#gallery.images.length - 1;
		return row;
	}

	#slideFrom(previousTops) {
		for (const row of this.#rows.children) {
			const previousTop = previousTops.get(row.dataset.filename);
			if (previousTop === undefined) continue;
			const delta = previousTop - row.getBoundingClientRect().top;
			if (Math.abs(delta) > 1) row.animate([{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }], { duration: 220, easing: 'cubic-bezier(.2, .8, .2, 1)' });
		}
	}

	#imageOf(row) { return this.#gallery.images[Number(row.dataset.index)]; }

	#bindRows() {
		this.#list.addEventListener('click', (event) => {
			const row = event.target.closest('.photo-row');
			if (!row) return;
			const index = Number(row.dataset.index);
			const moveButton = event.target.closest('[data-move]');
			if (moveButton) this.#actions.move(index, index + Number(moveButton.dataset.move));
			else if (event.target.closest('.open-photo, .open-details')) this.#actions.open(index);
		});
		this.#list.addEventListener('dblclick', (event) => {
			const words = event.target.closest('.summary-title, .summary-description');
			if (!words) return;
			event.preventDefault();
			this.#editWords(words);
		});
		this.#list.addEventListener('change', ({ target }) => {
			if (target.classList.contains('visible')) this.#actions.setHidden(this.#imageOf(target.closest('.photo-row')), !target.checked);
			else if (target.classList.contains('cover')) this.#actions.setCover(target.value);
		});
	}

	#editWords(words) {
		const row = words.closest('.photo-row');
		if (words.classList.contains('is-editing') || !row) return;
		const image = this.#imageOf(row);
		const { lang } = words.closest('.summary-column').dataset;
		const { field } = words.dataset;
		const original = image[lang][field] ?? '';
		const label = `${languageName(lang)}${text(field === 'title' ? 'gallery.title' : 'gallery.description')}`;
		const editor = el(field === 'description' ? 'textarea' : 'input', { className: 'inline-summary-editor', value: original });
		editor.dataset.preserveOnFocus = 'true';
		editor.setAttribute('aria-label', label);
		words.classList.add('is-editing');
		words.replaceChildren(editor);
		let finished = false;
		const finish = (cancel = false) => {
			if (finished) return;
			finished = true;
			if (!cancel && editor.value !== original) this.#actions.setWords(image, lang, field, editor.value, label);
			words.classList.remove('is-editing');
			fillSummary(row, image);
		};
		editor.addEventListener('keydown', (event) => {
			if (event.key === 'Escape') { event.preventDefault(); finish(true); }
			if (event.key === 'Enter' && (editor instanceof HTMLInputElement || event.metaKey || event.ctrlKey)) { event.preventDefault(); finish(); }
		});
		editor.addEventListener('blur', () => finish());
		editor.focus();
		editor.select();
	}

	// Dropping files from the desktop adds them to this gallery. The sorting below ignores these
	// drags because it only acts while a row drag is in progress.
	#bindFiles() {
		this.#list.addEventListener('dragover', (event) => {
			if (!isFileDrag(event)) return;
			event.preventDefault();
			this.#list.classList.add('is-drop-target');
		});
		this.#list.addEventListener('dragleave', (event) => { if (!this.#list.contains(event.relatedTarget)) this.#list.classList.remove('is-drop-target'); });
		this.#list.addEventListener('drop', (event) => {
			if (!isFileDrag(event)) return;
			event.preventDefault();
			this.#list.classList.remove('is-drop-target');
			this.#actions.upload(event.dataTransfer.files);
		});
	}

	#bindSorting() {
		this.#list.addEventListener('dragstart', (event) => {
			if (!event.target.classList.contains('drag-handle')) return;
			const row = event.target.closest('.photo-row');
			this.#dragged = Number(row.dataset.index);
			row.classList.add('is-dragging');
			event.dataTransfer.effectAllowed = 'move';
		});
		this.#list.addEventListener('dragover', (event) => {
			const row = event.target.closest('.photo-row');
			if (this.#dragged < 0 || !row) return;
			event.preventDefault();
			event.dataTransfer.dropEffect = 'move';
			this.#clearDropMarks();
			const { top, height } = row.getBoundingClientRect();
			row.classList.add(event.clientY > top + height / 2 ? 'drop-after' : 'drop-before');
		});
		this.#list.addEventListener('drop', (event) => {
			const row = event.target.closest('.photo-row');
			if (!row || this.#dragged < 0) return;
			event.preventDefault();
			const target = Number(row.dataset.index) + (row.classList.contains('drop-after') ? 1 : 0);
			this.#clearDropMarks();
			this.#actions.move(this.#dragged, this.#dragged < target ? target - 1 : target);
			this.#dragged = -1;
		});
		this.#list.addEventListener('dragleave', (event) => { if (!this.#list.contains(event.relatedTarget)) this.#clearDropMarks(); });
		this.#list.addEventListener('dragend', () => {
			this.#dragged = -1;
			this.#clearDropMarks();
			this.#list.querySelectorAll('.is-dragging').forEach((row) => row.classList.remove('is-dragging'));
		});
	}

	#clearDropMarks() {
		this.#list.querySelectorAll('.drop-before, .drop-after').forEach((row) => row.classList.remove('drop-before', 'drop-after'));
	}
}
