// The text boxes of a bundle: one for a file at a time, and two side by side for a Journal entry.
import { imageDragType } from './image-panel.js';
import { bindLineNumbers, updateLineNumbers } from './line-numbers.js';

export class MarkdownEditors {
	#single = document.querySelector('#markdown-editor');
	#pair = [...document.querySelectorAll('[data-journal-language]')];
	#active = this.#single;

	/**
	 * `onBeforeInput` and `onInput` follow the typing. `onFiles(files)` gets what is dropped from the
	 * desktop and `onImage(filename)` a photograph of the bundle, both for the box they are dropped on.
	 */
	constructor({ onBeforeInput, onInput, onFiles, onImage }) {
		for (const box of [this.#single, ...this.#pair]) {
			bindLineNumbers(box);
			box.addEventListener('beforeinput', onBeforeInput);
			box.addEventListener('input', onInput);
			box.addEventListener('dragover', (event) => { event.preventDefault(); box.classList.add('is-drop-target'); });
			box.addEventListener('dragleave', () => box.classList.remove('is-drop-target'));
			box.addEventListener('drop', (event) => {
				event.preventDefault();
				box.classList.remove('is-drop-target');
				this.#active = box;
				const filename = event.dataTransfer.getData(imageDragType);
				if (event.dataTransfer.files.length) onFiles(event.dataTransfer.files);
				else if (filename) onImage(filename);
			});
		}
		for (const box of this.#pair) box.addEventListener('focus', () => { this.#active = box; });
	}

	/** Shows a file of the bundle, or both bodies for the view `journal`. */
	show(bundle, view) {
		const both = view === 'journal';
		if (both) for (const box of this.#pair) box.value = bundle.textOf(box.dataset.journalLanguage);
		else this.#single.value = bundle.textOf(view);
		this.#active = both ? this.#pair[0] : this.#single;
		this.#single.hidden = both;
		this.#single.parentElement.hidden = both;
		document.querySelector('#journal-editors').hidden = !both;
		this.#single.spellcheck = view !== 'index';
	}

	/** Writes what the boxes hold into the bundle. */
	readInto(bundle, view) {
		if (view === 'journal') for (const box of this.#pair) bundle.setText(box.dataset.journalLanguage, box.value);
		else bundle.setText(view, this.#single.value);
	}

	setText(value) {
		this.#single.value = value;
		updateLineNumbers(this.#single);
	}

	/** Counts the lines again, after the width of the boxes changed. */
	renumber() { for (const box of [this.#single, ...this.#pair]) updateLineNumbers(box); }

	/** Replaces what is selected in the box in use with what `make` returns for it. */
	insert(make) {
		const box = this.#active;
		const { value, selectionStart: start, selectionEnd: end } = box;
		box.setRangeText(make({ value, start, end, selection: value.slice(start, end) }), start, end, 'end');
		updateLineNumbers(box);
		box.focus();
	}
}
