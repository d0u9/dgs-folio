// The form of a configuration file. A file is arbitrary JSON with comments, so the form is built from
// the value rather than from a schema: objects and arrays become groups, everything else becomes one
// control. A change is handed to `edit`; the form itself writes nothing.
import { homeLayoutNames, homeLayouts } from '../lib/homepage.mjs';
import { resolveNavigation, validPublish } from '../lib/navigation.mjs';
import { countOf, describe, isGroup, rawNameOf, searchTextOf, stateOf, treeMatches } from './config-names.js';
import { hasProblem, showProblems } from './config-problems.js';
import { el } from './elements.js';
import { homepageChoice, homeTitle } from './homepage-choice.js';
import { isOfferedGroup, isUnset, offeredAt, withOffered } from './offered-settings.js';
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
	#problems = [];
	// What the site makes of its settings. Other files have none.
	#menu;
	#opened = new Set();
	#closed = new Set();

	/** `edit(path, value, options)` changes the file, and `refuse(message)` says why nothing was changed. */
	constructor(container, { edit, refuse }) {
		this.#container = container;
		this.#edit = edit;
		this.#refuse = refuse;
	}

	/** Shows `value`, or only what `query` finds in it, and the `problems` it has. Returns how many settings are shown. */
	render(value, query, kind, problems) {
		this.#query = query;
		this.#problems = problems;
		this.#menu = kind === 'site' && isGroup(value) ? resolveNavigation({
			publish: validPublish(value.publish) ? value.publish : undefined,
			homepage: isGroup(value.homepage) ? value.homepage : undefined,
		}) : undefined;
		const focused = document.activeElement?.closest('.config-navigation .config-field');
		const section = focused?.querySelector('input')?.value;
		const choosing = document.activeElement?.closest('.config-home-choices');
		const scroll = this.#container.scrollTop;
		this.#container.replaceChildren(this.#formFor(value, kind));
		if (section) this.#container.querySelector(`.config-navigation input[value="${section}"]`)?.focus({ preventScroll: true });
		if (choosing) this.#container.querySelector('.config-home-choices input:checked')?.focus({ preventScroll: true });
		this.showProblems(problems);
		this.#container.scrollTop = scroll;
		return this.#container.querySelectorAll('.config-field').length;
	}

	/** Marks the settings that are wrong, without building the form again. */
	showProblems(problems) {
		this.#problems = problems;
		showProblems(this.#container, problems);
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
		if (isContainer(value)) return this.#root(value);
		// An old editor process still serving the previous build answers without a parsed value, and
		// that reads nothing like a malformed file -- so the two are reported apart.
		return el('p', { className: 'config-empty', textContent: value === undefined ? text('config.oldServer') : text('config.notObject') });
	}

	#root(file) {
		const value = this.#menu ? withOffered(file) : file;
		const root = el('div', { className: 'config-root' });
		if (this.#menu) {
			this.#homepage(root, value);
			this.#navigation(root, value);
		}
		for (const [name, item] of Object.entries(value)) {
			if (this.#menu && (name === 'publish' || (name === 'homepage' && isGroup(item)))) continue;
			if (this.#query && !treeMatches([name], item, this.#query)) continue;
			root.append(this.#withActions(this.#node([name], item), [], value, name));
		}
		if (!root.childElementCount) root.append(el('div', { className: 'config-no-results' }, el('strong', { textContent: text('config.noResults') }), el('span', { textContent: text('config.noResultsHint') })));
		else if (!this.#query) root.append(this.#addButton([], value));
		return root;
	}

	#navigation(root, value) {
		const path = ['publish'];
		const meta = describe(path, value.publish);
		if (!validPublish(value.publish)) {
			root.append(el('p', { className: 'config-empty', textContent: text('invalid-publish') }));
			return;
		}
		const menu = this.#menu;
		const choices = menu.choices();
		const terms = [meta.title, meta.raw, ...choices.map(({ section, enabled }) => searchTextOf([...path, section], enabled))];
		if (this.#query && !terms.join(' ').toLocaleLowerCase().includes(this.#query)) return;
		const body = el('div', { className: 'config-group-body' });
		for (const [index, { section, enabled }] of choices.entries()) {
			const field = describe([...path, section], enabled);
			if (enabled && homeLayoutNames.includes(menu.layout)) field.description += text(`home.${menu.layout}.${section}`);
			const update = (on) => this.#changeMenu(menu.toggle(section, on));
			const [, input, toggle] = this.#toggle(path, enabled, update);
			input.setAttribute('aria-label', field.title);
			input.value = section;
			input.defaultChecked = enabled;
			const locked = enabled && section === menu.needed;
			input.disabled = locked;
			const actions = el('div', { className: 'config-row-actions' });
			if (enabled) {
				const [up, down] = this.#moveButtons(path, menu.published, index, (next) => this.#changeMenu(next));
				up.disabled = index === 0;
				down.disabled = index === menu.published.length - 1;
				actions.append(up, down);
			}
			const head = fieldHead(field);
			head.append(actions);
			body.append(el('div', { className: 'config-field config-field-boolean' }, head, toggle,
				locked ? el('p', { className: 'config-note', textContent: text('home.locked', { home: homeTitle(menu.layout) }) }) : null));
		}
		const group = this.#details(path, menu.published, body);
		group.classList.add('config-navigation');
		root.append(group);
	}

	#changeMenu(next) {
		return this.#whileBusy('.config-navigation', () => this.#edit(['publish'], next));
	}

	// Until the answer arrives, the controls of the panel still belong to the previous value.
	async #whileBusy(selector, change) {
		const panel = this.#container.querySelector(selector);
		if (panel.hasAttribute('aria-busy')) return;
		panel.setAttribute('aria-busy', 'true');
		try {
			await change();
		} finally {
			panel.removeAttribute('aria-busy');
			if (panel.isConnected) panel.querySelectorAll('input:is([type="checkbox"], [type="radio"])').forEach((input) => { input.checked = input.defaultChecked; });
		}
	}

	/** The home page: the choice of one, its own settings, and what every one of them has. */
	#homepage(root, value) {
		const path = ['homepage'];
		const { homepage = {} } = value;
		// Shown as any other setting, with what is wrong with it.
		if (!isGroup(homepage)) return;
		const { layout } = this.#menu;
		const choices = homeLayoutNames.map((name) => `${homeTitle(name)} ${text(`home.${name}.help`)}`).join(' ');
		const whole = !this.#query || `${searchTextOf(path, homepage)} ${searchTextOf([...path, 'layout'], layout)} ${choices}`.toLocaleLowerCase().includes(this.#query);
		const body = el('div', { className: 'config-group-body' });
		if (whole) body.append(homepageChoice(this.#menu, (name, section) => this.#chooseHome(name, section)));
		const own = isGroup(homepage[layout] ?? {}) ? Object.entries(homeLayouts[layout]?.settings ?? {}) : [];
		for (const [name] of own) {
			const place = [...path, layout, name];
			const current = homepage[layout]?.[name];
			if (whole || treeMatches(place, current, this.#query)) body.append(this.#limit(place, current));
		}
		const rest = Object.fromEntries(Object.entries(homepage).filter(([name, item]) => name !== 'layout'
			&& (name !== layout || !isGroup(item) || Object.keys(item).some((key) => !own.some(([known]) => known === key)))));
		this.#appendEntries(body, path, rest, whole, homepage);
		if (!body.childElementCount) return;
		if (!this.#query) body.append(this.#addButton(path, homepage));
		const group = this.#details(path, homepage, body);
		group.classList.add('config-homepage');
		root.append(group);
	}

	#chooseHome(layout, section) {
		return this.#whileBusy('.config-homepage', async () => {
			if (section) await this.#edit(['publish'], this.#menu.toggle(section, true), { rerender: false });
			await this.#edit(['homepage', 'layout'], layout);
		});
	}

	// A number a home page declares. The file can leave it out, so an empty box takes it out of there.
	#limit(path, value) {
		const meta = describe(path, value);
		const input = el('input', { type: 'number', min: '1', step: '1', value: value ?? '', placeholder: text('config.noLimit'), ariaLabel: meta.title });
		input.addEventListener('change', () => {
			// What cannot be read as a number is empty too, and is no wish to remove the setting.
			if (input.validity.badInput) input.value = value ?? '';
			else if (input.value) this.#edit(path, Number(input.value), { rerender: false });
			else this.#edit(path, undefined, { remove: true, rerender: false });
		});
		return this.#placed(el('div', { className: 'config-field' }, fieldHead(meta), input), path);
	}

	#placed(node, path) {
		node.dataset.path = path.join('.');
		return node;
	}

	/** Whether a setting is put away: it has no effect now, nobody looks for it, and nothing is wrong with it. */
	#putAway(path) {
		return Boolean(this.#menu) && !this.#query && !this.#menu.uses(path) && !hasProblem(this.#problems, path);
	}

	#node(path, value, inheritedMatch) {
		return isContainer(value) ? this.#group(path, value, inheritedMatch) : this.#field(path, value);
	}

	#field(path, value) {
		const meta = describe(path, value);
		const [className, control, node = control] = this.#controlFor(path, value);
		control.setAttribute('aria-label', meta.title);
		return this.#placed(el('div', { className }, fieldHead(meta), node), path);
	}

	// The class of the field, its control, and what is shown when that is more than the control.
	#controlFor(path, value) {
		const offer = this.#menu && offeredAt(path);
		if (offer?.control) return ['config-field', offer.control(value, (next) => this.#edit(path, next, { remove: next === undefined, rerender: false }))];
		if (offer && value === undefined) return this.#controlFor(path, offer.initial);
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
		const showAll = inheritedMatch || Boolean(this.#query && searchTextOf(path, value).includes(this.#query));
		if (!entriesOf(value).length) body.append(el('p', { className: 'config-empty', textContent: text('config.emptyValue') }));
		this.#appendEntries(body, path, value, showAll);
		if (!this.#query && !(this.#menu && isOfferedGroup(path))) body.append(this.#addButton(path, value));
		return this.#details(path, value, body);
	}

	/** The settings of a group. `container` is the group in the file, when `value` is only a part of it. */
	#appendEntries(body, path, value, showAll, container = value) {
		const away = [];
		for (const [name, item] of entriesOf(value)) {
			const childPath = [...path, name];
			if (this.#query && !showAll && !treeMatches(childPath, item, this.#query)) continue;
			if (this.#putAway(childPath)) away.push(describe(childPath, item).title);
			else {
				const node = this.#node(childPath, item, showAll);
				body.append(isUnset(item) ? node : this.#withActions(node, path, container, name));
			}
		}
		const separator = text('config.nameSeparator');
		if (away.length) body.append(el('p', { className: 'config-note', textContent: text('config.putAway', { names: away.join(separator) }) }));
	}

	#details(path, value, body) {
		const key = path.join('.');
		const group = el('details', { className: 'config-group', open: this.#isOpen(path, key) }, this.#summary(path, value), body);
		this.#placed(group, path);
		group.addEventListener('toggle', () => {
			(group.open ? this.#opened : this.#closed).add(key);
			(group.open ? this.#closed : this.#opened).delete(key);
		});
		return group;
	}

	// Search opens the matching path. At rest the groups a site is set up with open; the page begins as
	// a short directory rather than a fully expanded JSON dump.
	#isOpen(path, key) {
		if (this.#query || this.#opened.has(key)) return true;
		return !this.#closed.has(key) && path.length === 1 && ['homepage', 'publish', 'site'].includes(path[0]);
	}

	#summary(path, value) {
		const meta = describe(path, value);
		const title = el('div', { className: 'config-group-title' }, el('span', { textContent: meta.title }));
		if (meta.title !== meta.raw && !meta.isItem) title.append(el('code', { textContent: meta.raw }));
		const main = el('div', { className: 'config-group-summary-main' }, title);
		if (meta.description) main.append(el('p', { textContent: meta.description }));
		const aside = el('div', { className: 'config-group-summary-aside' });
		if (!Array.isArray(value) && typeof value.enabled === 'boolean') aside.append(el('span', { className: `config-state ${value.enabled ? 'is-on' : ''}`, textContent: value.enabled ? text('state.enabled') : text('state.disabled') }));
		if (this.#menu && !this.#menu.uses(path)) aside.append(el('span', { className: 'config-state', textContent: text('config.unused') }));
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
