// The overview has three useful width decisions: how much room the thumbnail receives, how much
// room a long filename receives, and where the bilingual copy divides. They are view preferences,
// remembered independently for Project and Collection, and never alter gallery.jsonc.
import { log } from './log.js';
import { bindDrag } from './resizer.js';

const defaults = { preview: 104, filename: 192, zh: null };
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const storageKeyOf = (workspace) => `editor-gallery-columns-${workspace}`;

export class GalleryColumns {
	#list;
	#workspace;
	#widths = { ...defaults };

	constructor(list) {
		this.#list = list;
		document.querySelectorAll('[data-gallery-column]').forEach((handle) => this.#bind(handle));
	}

	/** Shows the columns the way they were left in `workspace`. */
	load(workspace) {
		this.#workspace = workspace;
		try {
			const stored = JSON.parse(localStorage.getItem(storageKeyOf(workspace)) || '{}');
			this.#widths = Object.fromEntries(Object.entries(defaults).map(([column, width]) => [column, Number.isFinite(stored[column]) ? stored[column] : width]));
		} catch (error) {
			log.warn('Stored column widths are unreadable, using the defaults', { workspace, type: error.name });
			this.#widths = { ...defaults };
		}
		this.#apply();
	}

	#apply() {
		for (const [column, width] of Object.entries(this.#widths)) {
			if (width === null) this.#list.style.removeProperty(`--gallery-${column}-width`);
			else this.#list.style.setProperty(`--gallery-${column}-width`, `${width}px`);
		}
	}

	#keep() { localStorage.setItem(storageKeyOf(this.#workspace), JSON.stringify(this.#widths)); }

	#set(column, width, summaryWidth) {
		if (column === 'preview') this.#widths.preview = clamp(width, 80, 176);
		if (column === 'filename') this.#widths.filename = clamp(width, 128, 384);
		if (column === 'zh') this.#widths.zh = summaryWidth < 224 ? summaryWidth / 2 : clamp(width, 112, summaryWidth - 112);
		this.#apply();
	}

	#bind(handle) {
		const column = handle.dataset.galleryColumn;
		const widthNow = () => handle.parentElement.getBoundingClientRect().width;
		const summaryNow = () => handle.closest('.gallery-column-summary')?.getBoundingClientRect().width ?? 0;
		let from;
		bindDrag(handle, {
			start: (event) => { from = { x: event.clientX, width: widthNow(), summaryWidth: summaryNow() }; },
			move: (event) => this.#set(column, from.width + event.clientX - from.x, from.summaryWidth),
			end: () => this.#keep(),
		});
		handle.addEventListener('dblclick', () => {
			this.#widths[column] = defaults[column];
			this.#apply();
			this.#keep();
		});
		handle.addEventListener('keydown', (event) => {
			if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
			event.preventDefault();
			const step = (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 24 : 8);
			this.#set(column, widthNow() + step, summaryNow());
			this.#keep();
		});
	}
}
