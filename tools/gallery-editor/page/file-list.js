import { el, optionsOf } from './elements.js';
import { text } from './server.js';

// Config and Template are small file directories rather than content streams. Grouping gives the
// file a human name first and keeps its implementation filename as secondary context.
const renderGroupedFileList = (container, groups, currentId, pick) => {
	const sections = groups.filter((group) => group.entries.length).map((group) => {
		const section = el('section', { className: 'file-group', role: 'group' });
		section.setAttribute('aria-label', group.label);
		section.append(el('div', { className: 'file-group-heading' },
			el('strong', { textContent: group.label }),
			el('span', { textContent: String(group.entries.length) })));
		const entries = el('div', { className: 'file-group-entries' });
		for (const entry of group.entries) {
			const button = el('button', { type: 'button', role: 'option' },
				el('span', { className: 'file-entry-title', textContent: entry.title }),
				el('span', { className: 'file-entry-detail', textContent: entry.detail }));
			button.setAttribute('aria-selected', String(entry.id === currentId));
			button.addEventListener('click', () => pick(entry.id));
			entries.append(button);
		}
		section.append(entries);
		return section;
	});
	container.replaceChildren(...(sections.length ? sections : [el('p', { className: 'entry-empty', textContent: text('files.noMatch') })]));
};

/** Which file of a workspace is open: a hidden select that holds the choice, and the grouped list that shows it. */
export class FileChooser {
	#select;
	#list;
	#entries = [];
	#openId;
	#mayLeave;
	#open;
	#stay;

	/**
	 * `openId()` is the file the editor holds, `mayLeave()` asks before its changes are given up,
	 * `open(id)` opens another, and `stay()` gives up one that was asked for and is still on its way.
	 */
	constructor({ select, list, openId, mayLeave, open, stay }) {
		this.#select = select;
		this.#list = list;
		this.#openId = openId;
		this.#mayLeave = mayLeave;
		this.#open = open;
		this.#stay = stay;
		select.addEventListener('change', async () => {
			if (!mayLeave()) { select.value = openId(); stay(); return; }
			await open(select.value);
		});
	}

	get entries() { return this.#entries; }

	/** Takes the files there are to choose from. */
	offer(entries) {
		this.#entries = entries;
		this.#select.replaceChildren(...optionsOf(entries));
	}

	select(id) { this.#select.value = id; }

	/** Opens the file that is chosen, when there is one. */
	async openChosen() { if (this.#select.value) await this.#open(this.#select.value); }

	render(groups) {
		renderGroupedFileList(this.#list, groups, this.#select.value, async (id) => {
			if (id === this.#openId()) {
				this.select(id);
				this.#stay();
				return;
			}
			if (!this.#mayLeave()) return;
			this.select(id);
			await this.#open(id);
		});
	}
}
