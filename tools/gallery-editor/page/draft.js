import { History } from './history.js';

/** What the page edits of an answer of the server: its content, its version on disk and its history. */
export class Draft {
	/** The content as it is now. For the classes that build on this one, not for their callers. */
	data;
	#history = new History();
	// What the files held on disk when they were read or last saved. Kept apart from the content so
	// that undoing an edit never brings back an older version.
	#version;

	/** `data` is the answer of the server. */
	constructor(data) {
		this.data = data;
		this.#version = data.version;
	}

	get id() { return this.data.id; }
	get images() { return this.data.images; }

	bytesOf(filename) { return this.data.imageSizes?.[filename]; }

	keepBytes(filename, bytes) { this.data.imageSizes = { ...this.data.imageSizes, [filename]: bytes }; }

	/** Keeps the present state for `restore`. Call it before a change. */
	remember() { this.#history.remember(this.data); }

	/** Goes back a change, or forth again. Returns whether there was one. */
	restore(forth) {
		const state = forth ? this.#history.forth(this.data) : this.#history.back(this.data);
		if (state) this.data = state;
		return Boolean(state);
	}

	/** What the server is sent. */
	toRequest() { return { ...this.data, version: this.#version }; }

	/** Takes over what the server wrote. */
	accept({ version }) { this.#version = version; }
}
