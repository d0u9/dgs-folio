// The entries of Writing or Journal: which there are, which box of them is shown, and the open one.
import { el, optionsOf } from './elements.js';
import { request, text } from './server.js';

const find = (id) => document.querySelector(`#${id}`);
const statusKey = 'editor-content-status';

// Writing is split into four boxes. `draft` and `archived` are independent fields, so a draft
// that is also archived is listed as a draft: that is the flag that keeps the page from existing.
const statusOf = (entry) => (entry.draft ? 'draft' : entry.archived ? 'archived' : 'published');
const statusLabels = { draft: text('content.draft'), archived: text('content.archived') };

export class EntryList {
	// The hidden select stays the single source of truth for which entry is open; the list is its view.
	#select = find('content-entry');
	#filter = find('entry-filter');
	#tabs = [...document.querySelectorAll('[data-status]')];
	#type = 'writing';
	#entries = [];
	#status = localStorage.getItem(statusKey) ?? 'all';
	#openId;
	#mayLeave;
	#open;
	#onStay;

	/**
	 * `openId()` is the entry the editor holds, `mayLeave()` asks before its changes are given up,
	 * `open(id)` opens another, and `onStay(message)` gets what to say when none has to be opened, not
	 * even one that was asked for and is still on its way.
	 */
	constructor({ openId, mayLeave, open, onStay }) {
		this.#openId = openId;
		this.#mayLeave = mayLeave;
		this.#open = open;
		this.#onStay = onStay;
		this.#filter.addEventListener('input', () => this.#render());
		this.#tabs.forEach((button) => button.addEventListener('click', () => this.#showStatus(button.dataset.status)));
		this.#select.addEventListener('change', async () => {
			if (this.#mayLeave()) await this.#open(this.#select.value);
			else this.#select.value = this.#openId();
		});
	}

	get isEmpty() { return this.#entries.length === 0; }

	setType(type) {
		this.#type = type;
		this.#renderTabs();
	}

	/** Reads the entries again and returns the one to open: `preferredId` when it is there, or else the first. */
	async load(preferredId) {
		const type = this.#type;
		const found = await request(`/api/content?type=${type}`);
		if (type !== this.#type) return undefined;
		this.#entries = found;
		const entries = this.#fillSelect();
		// A preferred id that no longer exists (a stale bookmark) falls back to the first entry.
		if (preferredId && entries.some((entry) => entry.id === preferredId)) this.#select.value = preferredId;
		this.#render();
		return this.#select.value;
	}

	select(id) {
		this.#select.value = id;
		this.#render();
	}

	#visible() {
		if (this.#type !== 'writing' || this.#status === 'all') return this.#entries;
		return this.#entries.filter((entry) => statusOf(entry) === this.#status);
	}

	#fillSelect() {
		const entries = this.#visible();
		this.#select.replaceChildren(...optionsOf(entries));
		return entries;
	}

	// Switching boxes keeps the open entry when it belongs to the new box, and otherwise opens the
	// first entry of that box, so the list and the editor never disagree.
	async #showStatus(status) {
		if (status === this.#status || !this.#mayLeave()) return;
		this.#status = status;
		localStorage.setItem(statusKey, status);
		this.#renderTabs();
		const entries = this.#fillSelect();
		const openId = this.#openId();
		const keep = entries.some((entry) => entry.id === openId) ? openId : entries[0]?.id;
		if (keep) this.#select.value = keep;
		this.#render();
		if (keep && keep !== openId) await this.#open(keep);
		// The message belongs to the box just opened, so an empty box must not leave its notice behind.
		else this.#onStay(keep ? '' : text('content.emptyBox'));
	}

	#renderTabs() {
		// Journal has neither field, so the boxes only apply to Writing.
		this.#tabs.forEach((button) => {
			button.hidden = this.#type !== 'writing';
			button.classList.toggle('is-active', button.dataset.status === this.#status);
			button.setAttribute('aria-selected', String(button.dataset.status === this.#status));
		});
	}

	#render() {
		const query = this.#filter.value.trim().toLocaleLowerCase();
		const entries = this.#visible();
		const matching = query ? entries.filter((entry) => `${entry.label} ${entry.id}`.toLocaleLowerCase().includes(query)) : entries;
		if (matching.length) find('entry-list').replaceChildren(...matching.map((entry) => this.#option(entry)));
		else find('entry-list').replaceChildren(el('p', { className: 'entry-empty', textContent: query ? text('content.noFolder') : text('content.emptyBox') }));
	}

	#option(entry) {
		const state = this.#type === 'writing' && this.#status === 'all' ? statusLabels[statusOf(entry)] : undefined;
		const button = el('button', { type: 'button', role: 'option' }, el('span', { textContent: entry.label }), state ? el('span', { className: 'entry-state', textContent: state }) : null);
		button.setAttribute('aria-selected', String(entry.id === this.#select.value));
		button.addEventListener('click', async () => {
			if (entry.id === this.#openId()) {
				// Another one was chosen and is not there yet: going back only gives that up.
				if (this.#select.value !== entry.id) { this.select(entry.id); this.#onStay(''); }
				return;
			}
			if (!this.#mayLeave()) return;
			this.select(entry.id);
			await this.#open(entry.id);
		});
		return button;
	}
}
