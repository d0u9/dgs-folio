import { Draft } from './draft.js';

/** An open Writing or Journal bundle as the page edits it: its three files and its images. */
export class Bundle extends Draft {
	#dirty = false;

	get type() { return this.data.type; }
	/** The time zone of the website, or nothing when its configuration names none. */
	get timeZone() { return this.data.timeZone; }
	/** Whether it holds changes that are not on disk yet. */
	get isDirty() { return this.#dirty; }

	/** The text of `index`, `zh` or `en`. */
	textOf(file) { return this.data[file]; }

	setText(file, value) { this.data[file] = value; }

	addImage(filename, bytes) {
		this.keepBytes(filename, bytes);
		this.data.images.push(filename);
	}

	setImages(images) { this.data.images = images; }

	touch() { this.#dirty = true; }

	/** Gives up what is not saved, before the bundle is moved or deleted. */
	abandon() { this.#dirty = false; }

	restore(forth) {
		const restored = super.restore(forth);
		if (restored) this.#dirty = true;
		return restored;
	}

	accept(answer) {
		super.accept(answer);
		this.#dirty = false;
	}
}
