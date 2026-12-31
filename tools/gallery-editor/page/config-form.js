// The form of a configuration file. A file is arbitrary JSON with comments, so the form is built from
// the value rather than from a schema: objects and arrays become groups, everything else becomes one
// control. A change is handed to `edit`; the form itself writes nothing.
import { resolveNavigation, validNavigation } from '../lib/navigation.mjs';
import { countOf, describe, rawNameOf, searchTextOf, stateOf, treeMatches } from './config-names.js';
import { el } from './elements.js';
import { text } from './server.js';

const isContainer = (value) => Boolean(value) && typeof value === 'object';
const entriesOf = (value) => (Array.isArray(value) ? value.map((item, index) => [index, item]) : Object.entries(value));

// An emptied copy of a sibling, so adding to a list of contacts gives a contact rather than a
// bare string the file has no use for.
const emptyLike = (sample) => {
	if (Array.isArray(sample)) return [];
	if (isContainer(sample)) return Object.fromEntries(Object.entries(sample).map(([key, item]) => [key, emptyLike(item)]));
	if (typeof sample === 'boolean') return false;
	if (typeof sample === 'number') return 0;
	return '';
};

const fieldHead = ({ title, raw, description }) => {
	const label = el('div', { className: 'config-field-label' }, el('span', { textContent: title }));
	if (title !== raw) label.append(el('code', { textContent: raw }));
	if (description) {
		const helpButton = el('button', { type: 'button', textContent: '?', title: text('help.about', { label: title }) });
		helpButton.setAttribute('aria-label', text('help.about', { label: title }));
		label.append(el('span', { className: 'config-help' }, helpButton,
			el('span', { className: 'config-help-tooltip', role: 'tooltip', textContent: description })));
	}
	return el('div', { className: 'config-field-head' }, label);
};

export class ConfigForm {
	#container;
	#edit;
	#refuse;
	#query = '';
	#opened = new Set();
	#closed = new Set();

	/** `edit(path, value, options)` changes the file, and `refuse(message)` says why nothing was changed. */
	constructor(container, { edit, refuse }) {
		this.#container = container;
		this.#edit = edit;
		this.#refuse = refuse;
	}

	/** Shows `value`, or only what `query` finds in it. Returns how many settings are shown. */
	render(value, query, kind) {
		this.#query = query;
		const focused = document.activeElement?.closest('.config-navigation .config-field');
		const section = focused?.querySelector('input')?.value;
		const scroll = this.#container.scrollTop;
		this.#container.replaceChildren(this.#formFor(value, kind));
		if (section) this.#container.querySelector(`.config-navigation input[value="${section}"]`)?.focus({ preventScroll: true });
		this.#container.scrollTop = scroll;
		return this.#container.querySelectorAll('.config-field').length;
	}

	/** Forgets which groups were opened and closed, for another file. */
	forgetGroups() {
		this.#opened.clear();
		this.#closed.clear();
	}

	setAllOpen(open) {
		this.#container.querySelectorAll('.config-group').forEach((group) => { group.open = open; });
	}

	#formFor(value, kind) {
		if (Array.isArray(value)) return this.#group([], value);
		if (isContainer(value)) return this.#root(value, kind);
		// An old editor process still serving the previous build answers without a parsed value, and
		// that reads nothing like a malformed file -- so the two are reported apart.
		return el('p', { className: 'config-empty', textContent: value === undefined ? text('config.oldServer') : text('config.notObject') });
	}

	#root(value, kind) {
		const root = el('div', { className: 'config-root' });
		const site = kind === 'site';
		if (site) this.#navigation(root, value);
		for (const [name, item] of Object.entries(value)) {
			if (site && name === 'navigation') continue;
			if (this.#query && !treeMatches([name], item, this.#query)) continue;
			root.append(this.#withActions(this.#node([name], item), [], value, name));
		}
		if (!root.childElementCount) root.append(el('div', { className: 'config-no-results' }, el('strong', { textContent: text('config.noResults') }), el('span', { textContent: text('config.noResultsHint') })));
		else if (!this.#query) root.append(this.#addButton([], value));
		return root;
	}

	#navigation(root, value) {
		const path = ['navigation'];
		const meta = describe(path, value.navigation);
		if (!validNavigation(value.navigation)) {
			root.append(el('p', { className: 'config-empty', textContent: text('invalid-navigation') }));
			return;
		}
		// Only the menu is edited here, so a layout still being typed does not matter.
		const menu = resolveNavigation({ navigation: value.navigation });
		const choices = menu.choices();
		const terms = [meta.title, meta.raw, ...choices.map(({ section, enabled }) => searchTextOf([...path, section], enabled))];
		if (this.#query && !terms.join(' ').toLocaleLowerCase().includes(this.#query)) return;
		const body = el('div', { className: 'config-group-body' });
		for (const [index, { section, enabled }] of choices.entries()) {
			const field = describe([...path, section], enabled);
			const update = (on) => this.#changeMenu(menu.toggle(section, on));
			const [, input, toggle] = this.#toggle(path, enabled, update);
			input.setAttribute('aria-label', field.title);
			input.value = section;
			input.defaultChecked = enabled;
			const actions = el('div', { className: 'config-row-actions' });
			if (enabled) {
				const [up, down] = this.#moveButtons(path, menu.sections, index, (next) => this.#changeMenu(next));
				up.disabled = index === 0;
				down.disabled = index === menu.sections.length - 1;
				actions.append(up, down);
			}
			const head = fieldHead(field);
			head.append(actions);
			body.append(el('div', { className: 'config-field config-field-boolean' }, head, toggle));
		}
		const group = this.#details(path, menu.sections, body);
		group.classList.add('config-navigation');
		root.append(group);
	}

	// Until the new order arrives, each arrow on this form still points to the previous list.
	async #changeMenu(next) {
		const panel = this.#container.querySelector('.config-navigation');
		if (panel.hasAttribute('aria-busy')) return;
		panel.setAttribute('aria-busy', 'true');
		try {
			await this.#edit(['navigation'], next);
		} finally {
			panel.removeAttribute('aria-busy');
			if (panel.isConnected) panel.querySelectorAll('input').forEach((input) => { input.checked = input.defaultChecked; });
		}
	}

	#node(path, value, inheritedMatch) {
		return isContainer(value) ? this.#group(path, value, inheritedMatch) : this.#field(path, value);
	}

	#field(path, value) {
		const meta = describe(path, value);
		const [className, control, node = control] = this.#controlFor(path, value);
		control.setAttribute('aria-label', meta.title);
		return el('div', { className }, fieldHead(meta), node);
	}

	// The class of the field, its control, and what is shown when that is more than the control.
	#controlFor(path, value) {
		if (typeof value === 'boolean') return this.#toggle(path, value);
		if (typeof value === 'number') {
			const input = el('input', { type: 'number', value: String(value) });
			input.addEventListener('change', () => {
				const next = Number(input.value);
				if (input.value.trim() && Number.isFinite(next)) this.#edit(path, next, { rerender: false });
				else input.value = String(value);
			});
			return ['config-field', input];
		}
		const shown = value === null ? '' : String(value);
		// An About paragraph needs room to read; a name, a slug, or a URL does not.
		const control = shown.length > 70 || shown.includes('\n')
			? el('textarea', { value: shown, rows: Math.min(9, Math.ceil(shown.length / 58) + 1) })
			: el('input', { type: 'text', value: shown, placeholder: value === null ? 'null' : '' });
		control.addEventListener('change', () => this.#edit(path, control.value, { rerender: false }));
		return ['config-field', control];
	}

	#toggle(path, value, change = (next) => this.#edit(path, next, { rerender: false })) {
		const input = el('input', { type: 'checkbox', checked: value });
		const state = el('span', { className: 'config-toggle-state', textContent: stateOf(path, value) });
		input.addEventListener('change', () => {
			state.textContent = stateOf(path, input.checked);
			const groupState = rawNameOf(path) === 'enabled' && input.closest('.config-group')?.querySelector(':scope > summary .config-state');
			if (groupState) {
				groupState.textContent = input.checked ? text('state.enabled') : text('state.disabled');
				groupState.classList.toggle('is-on', input.checked);
			}
			change(input.checked);
		});
		const toggle = el('label', { className: 'config-toggle' }, input, el('span', { className: 'config-toggle-track', 'aria-hidden': 'true' }), state);
		return ['config-field config-field-boolean', input, toggle];
	}

	#group(path, value, inheritedMatch = false) {
		const body = el('div', { className: 'config-group-body' });
		const entries = entriesOf(value);
		const showAll = inheritedMatch || Boolean(this.#query && searchTextOf(path, value).includes(this.#query));
		if (!entries.length) body.append(el('p', { className: 'config-empty', textContent: text('config.emptyValue') }));
		for (const [name, item] of entries) {
			const childPath = [...path, name];
			if (this.#query && !showAll && !treeMatches(childPath, item, this.#query)) continue;
			body.append(this.#withActions(this.#node(childPath, item, showAll), path, value, name));
		}
		if (!this.#query) body.append(this.#addButton(path, value));
		return this.#details(path, value, body);
	}

	#details(path, value, body) {
		const key = path.join('.');
		const group = el('details', { className: 'config-group', open: this.#isOpen(path, key) }, this.#summary(path, value), body);
		group.addEventListener('toggle', () => {
			(group.open ? this.#opened : this.#closed).add(key);
			(group.open ? this.#closed : this.#opened).delete(key);
		});
		return group;
	}

	// Search opens the matching path. At rest the first top-level section opens; the page begins as
	// a short directory rather than a fully expanded JSON dump.
	#isOpen(path, key) {
		if (this.#query || this.#opened.has(key)) return true;
		return !this.#closed.has(key) && path.length === 1 && ['site', 'navigation'].includes(path[0]);
	}

	#summary(path, value) {
		const meta = describe(path, value);
		const title = el('div', { className: 'config-group-title' }, el('span', { textContent: meta.title }));
		if (meta.title !== meta.raw && !meta.isItem) title.append(el('code', { textContent: meta.raw }));
		const main = el('div', { className: 'config-group-summary-main' }, title);
		if (meta.description) main.append(el('p', { textContent: meta.description }));
		const aside = el('div', { className: 'config-group-summary-aside' });
		if (!Array.isArray(value) && typeof value.enabled === 'boolean') aside.append(el('span', { className: `config-state ${value.enabled ? 'is-on' : ''}`, textContent: value.enabled ? text('state.enabled') : text('state.disabled') }));
		aside.append(el('span', { className: 'config-kind', textContent: countOf(value) }));
		return el('summary', {}, main, aside);
	}

	// The buttons go into the row that carries the name -- a field's head or a group's summary -- so
	// they stay attached to the exact setting they act on.
	#withActions(node, path, container, key) {
		const isItem = Array.isArray(container);
		const actions = el('div', { className: 'config-row-actions' }, isItem ? this.#moveButtons(path, container, key) : []);
		// A lone × says nothing about what it removes, and these buttons sit beside values that break
		// the site when they go missing. They say the word instead.
		const label = isItem ? text('config.deleteItem', { number: key + 1 }) : text('config.deleteField', { name: key });
		const remove = el('button', { type: 'button', className: 'config-remove', textContent: text('delete'), title: label, 'aria-label': label });
		remove.addEventListener('click', () => { if (confirm(`${label}？`)) this.#edit([...path, key], undefined, { remove: true }); });
		actions.append(remove);
		node.querySelector(':scope > .config-field-head, :scope > summary').append(actions);
		return node;
	}

	#moveButtons(path, list, index, change = (next) => this.#edit(path, next)) {
		const move = (to) => {
			if (to < 0 || to >= list.length) return;
			const next = [...list];
			next.splice(to, 0, ...next.splice(index, 1));
			change(next);
		};
		const up = el('button', { type: 'button', textContent: '↑', title: text('row.moveUp', { number: index + 1 }), 'aria-label': text('row.up') });
		const down = el('button', { type: 'button', textContent: '↓', title: text('row.moveDown', { number: index + 1 }), 'aria-label': text('row.down') });
		up.addEventListener('click', () => move(index - 1));
		down.addEventListener('click', () => move(index + 1));
		return [up, down];
	}

	#addButton(path, container) {
		const isArray = Array.isArray(container);
		const button = el('button', { type: 'button', className: 'config-add', textContent: isArray ? text('config.addItem') : text('config.addField') });
		button.addEventListener('click', () => {
			if (isArray) return this.#edit([...path, container.length], emptyLike(container.at(-1) ?? ''), { insert: true });
			const name = prompt(text('config.newFieldName'))?.trim();
			if (!name) return;
			if (Object.hasOwn(container, name)) return this.#refuse(text('config.fieldExists', { name }));
			this.#edit([...path, name], '');
		});
		return button;
	}
}
