const limit = 200;

/** The states a value had, to go back to and forth between. States are kept as text, never shared. */
export class History {
	#undo = [];
	#redo = [];

	/** Keeps the state from before a change. */
	remember(value) {
		const state = JSON.stringify(value);
		if (this.#undo.at(-1) !== state) this.#undo.push(state);
		if (this.#undo.length > limit) this.#undo.shift();
		this.#redo.length = 0;
	}

	forget() {
		this.#undo.length = 0;
		this.#redo.length = 0;
	}

	/** The state before `current`, or `undefined` when there is none. */
	back(current) { return this.#step(this.#undo, this.#redo, current); }

	/** The state that was left with `back`, or `undefined`. */
	forth(current) { return this.#step(this.#redo, this.#undo, current); }

	#step(from, to, current) {
		if (!from.length) return undefined;
		to.push(JSON.stringify(current));
		return JSON.parse(from.pop());
	}
}
