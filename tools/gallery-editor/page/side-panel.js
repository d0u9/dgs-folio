// Photos and reusable blocks share the right-hand column, one at a time.
import { text } from './server.js';

const paneKey = 'editor-side-pane';
const placeholders = {
	lead: text('block.lead'), epigraph: text('block.epigraph'), poem: text('block.poem'), aside: text('block.aside'),
	imgcap: text('block.caption'), compnote: text('block.note'), center: text('block.center'), spacer: '',
};
const openings = { center: ':::center{height=8rem}', spacer: ':::spacer{height=4rem}' };

/** A reusable block around what is selected, on lines of its own. */
const blockAround = (name, { value, start, end, selection }) => {
	const content = name === 'spacer' ? '' : selection || placeholders[name];
	const opening = openings[name] ?? `:::${name}`;
	const before = start > 0 && value[start - 1] !== '\n' ? '\n\n' : '';
	const after = end < value.length && value[end] !== '\n' ? '\n\n' : '';
	return `${before}${opening}\n${content ? `${content}\n` : ''}:::${after}`;
};

export class SidePanel {
	#panes = { images: document.querySelector('#asset-panel'), blocks: document.querySelector('#writing-blocks') };
	#tabs = [...document.querySelectorAll('[data-side]')];
	// The chosen tab is a preference that outlives a view where the blocks do not apply, so it comes
	// back when the blocks do rather than being reset to photos.
	#chosen = localStorage.getItem(paneKey) ?? 'images';
	#hasBlocks = false;

	/** `onInsert(make)` puts what `make` returns for the selection into the text. */
	constructor({ onInsert }) {
		this.#tabs.forEach((button) => button.addEventListener('click', () => {
			this.#chosen = button.dataset.side;
			localStorage.setItem(paneKey, this.#chosen);
			this.#render();
		}));
		this.#panes.blocks.querySelectorAll('[data-block]').forEach((button) => button.addEventListener('click', () => onInsert((selected) => blockAround(button.dataset.block, selected))));
	}

	/** The blocks only insert into a Writing body, so the tab disappears elsewhere. */
	offerBlocks(offered) {
		this.#hasBlocks = offered;
		this.#tabs.find((button) => button.dataset.side === 'blocks').hidden = !offered;
		this.#render();
	}

	#render() {
		const shown = this.#hasBlocks ? this.#chosen : 'images';
		for (const [name, pane] of Object.entries(this.#panes)) pane.hidden = name !== shown;
		this.#tabs.forEach((button) => {
			button.classList.toggle('is-active', button.dataset.side === shown);
			button.setAttribute('aria-selected', String(button.dataset.side === shown));
		});
	}
}
