// One photograph of a gallery beside its details: when it was taken, and its words in both languages.
import { isBlankDate, parseDateParts } from './date-parts.js';
import { defaultDateParts, unreadableCapturedAt } from './gallery.js';
import { imageUrl } from './gallery-list.js';
import { formatBytes } from './photo-size.js';
import { text } from './server.js';

const find = (name) => document.querySelector(`#drawer-${name}`);
const twoDigits = (number) => String(number).padStart(2, '0');
const orientationOf = ({ naturalWidth, naturalHeight }) => {
	if (naturalWidth === naturalHeight) return text('photo.square');
	return naturalWidth > naturalHeight ? text('photo.landscape') : text('photo.portrait');
};

export class PhotoDrawer {
	#drawer = document.querySelector('#drawer');
	#scrim = document.querySelector('#scrim');
	#form = document.querySelector('#metadata');
	#warning = document.querySelector('#date-warning');
	#picture = find('image');
	#gallery;
	#index = 0;
	#onChange;
	#onClose;

	/** `onChange` runs after a field was typed in, `onClose` when the drawer closes, `onDelete` with the photograph. */
	constructor({ onChange, onClose, onDelete }) {
		this.#onChange = onChange;
		this.#onClose = onClose;
		this.#bindForm();
		for (const [id, step] of [['previous', -1], ['next', 1]]) document.querySelector(`#${id}`).addEventListener('click', () => this.#step(step));
		document.querySelector('#close-drawer').addEventListener('click', () => this.close());
		this.#scrim.addEventListener('click', () => this.close());
		document.querySelector('#delete-image').addEventListener('click', () => onDelete(this.#image));
		window.addEventListener('keydown', (event) => this.#onKey(event));
	}

	get isOpen() { return !this.#drawer.hidden; }

	get #image() { return this.#gallery.images[this.#index]; }

	open(gallery, index) {
		this.#gallery = gallery;
		this.#index = index;
		this.render();
		this.#setOpen(true);
	}

	close() {
		this.#setOpen(false);
		this.#onClose();
	}

	/** Shows the photograph as the gallery has it now. */
	render() {
		const image = this.#image;
		const unreadable = unreadableCapturedAt(image);
		if (!unreadable) image.dateParts ??= parseDateParts(image.capturedAt);
		this.#renderFacts(image);
		this.#renderPicture(image);
		this.#warning.hidden = !unreadable;
		this.#warning.textContent = unreadable ? text('gallery.unreadableDate', { value: image.capturedAt, path: this.#gallery.configPath }) : '';
		const defaults = defaultDateParts(image);
		this.#form.querySelectorAll('[data-date-part]').forEach((field) => {
			field.value = image.dateParts?.[field.dataset.datePart] ?? '';
			field.disabled = unreadable;
			field.placeholder = text('gallery.defaultValue', { value: defaults[field.dataset.datePart] });
		});
		this.#form.querySelectorAll('[data-lang]').forEach((field) => { field.value = image[field.dataset.lang][field.dataset.field]; });
	}

	#setOpen(open) {
		this.#drawer.hidden = !open;
		this.#scrim.hidden = !open;
		document.body.classList.toggle('drawer-open', open);
	}

	#step(step) {
		const { length } = this.#gallery.images;
		this.#index = (this.#index + step + length) % length;
		this.render();
	}

	#onKey(event) {
		if (!this.isOpen) return;
		if (event.key === 'Escape') this.close();
		if (event.target.matches('input, textarea, select')) return;
		if (event.key === 'ArrowLeft') this.#step(-1);
		if (event.key === 'ArrowRight') this.#step(1);
	}

	#renderFacts(image) {
		find('filename').textContent = image.filename;
		find('counter').textContent = `${twoDigits(this.#index + 1)} / ${twoDigits(this.#gallery.images.length)}`;
		find('photo-dimensions').textContent = text('photo.reading');
		find('photo-size').textContent = formatBytes(this.#gallery.bytesOf(image.filename)) || text('photo.unknown');
		find('photo-visibility').textContent = image.hidden ? text('state.hidden') : text('state.shown');
		find('photo-role').textContent = this.#gallery.cover === image.filename ? 'Cover' : text('photo.ordinary');
		find('photo-path').textContent = this.#gallery.configPath.replace(/gallery\.jsonc$/, `images/${image.filename}`);
	}

	#renderPicture(image) {
		const picture = this.#picture;
		const extension = image.filename.split('.').at(-1)?.toUpperCase() || text('photo.image');
		find('photo-kind').textContent = extension;
		// The pixels are known once the picture has loaded, when another photograph may be open.
		const showPixels = () => {
			if (!picture.naturalWidth || this.#image !== image) return;
			find('photo-dimensions').textContent = `${picture.naturalWidth} × ${picture.naturalHeight} px`;
			find('photo-kind').textContent = `${extension} · ${orientationOf(picture)}`;
		};
		picture.onload = showPixels;
		picture.alt = image.zh.title || image.en.title || image.filename;
		picture.src = imageUrl(this.#gallery, image);
		picture.decode?.().then(showPixels, () => {});
	}

	#bindForm() {
		this.#form.addEventListener('beforeinput', () => this.#gallery.remember());
		this.#form.addEventListener('input', ({ target }) => {
			const image = this.#image;
			const { datePart, lang, field } = target.dataset;
			if (datePart) this.#setDatePart(image, datePart, target.value.trim());
			if (lang) image[lang][field] = target.value;
			this.#onChange();
		});
		// A field that is left empty falls back to its default once the date has another part.
		this.#form.addEventListener('focusout', (event) => {
			const field = event.target.closest('[data-date-part]');
			if (!field || field.value.trim()) return;
			const image = this.#image;
			if (isBlankDate(image.dateParts)) return;
			field.value = defaultDateParts(image)[field.dataset.datePart];
			this.#setDatePart(image, field.dataset.datePart, field.value);
			this.#onChange();
		});
	}

	#setDatePart(image, part, value) {
		image.dateParts ??= parseDateParts(image.capturedAt);
		image.dateParts[part] = value;
	}
}
