/** Which of several requests was made last, since their answers may arrive in any order. */
export class Latest {
	#count = 0;

	/** Gives up what was asked for before. Returns a function that says whether nothing was asked for since. */
	next() {
		this.#count += 1;
		return this.watch();
	}

	/** Returns the same function without giving anything up. */
	watch() {
		const count = this.#count;
		return () => count === this.#count;
	}
}
