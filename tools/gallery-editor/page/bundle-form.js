// The settings of a bundle as a form. It writes into the same text the editor beside it shows, so both
// stay one source of truth. index.md holds the shared settings. zh.md and en.md hold those of one
// language, where an empty box means "use the shared value" and never "none".
import { frontmatterList } from '../lib/frontmatter.mjs';
import { provenanceValues } from '../lib/provenance.mjs';
import { writingSlug } from '../lib/writing-slug.mjs';
import { el } from './elements.js';
import { dateControls, field, quietWarning, say, warning } from './form-field.js';
import { editFrontmatter, frontmatterOf, readScalar, writeList, writeOptional, writeScalar, yamlScalar } from './frontmatter-edit.js';
import { languageName, text } from './server.js';

const imagePath = (filename) => `./images/${filename}`;
const isWebAddress = (value) => /^https?:\/\/\S+$/.test(value);
const isSlug = (value) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const options = (entries) => entries.map(([value, textContent]) => el('option', { value, textContent }));

export class BundleForm {
	#panel = document.querySelector('#index-form');
	#fields = document.querySelector('#index-fields');
	#tags;
	#edit;
	#bundle;
	#file;
	// The text the fields were built from, so typing in the body -- which cannot change any of them --
	// does not rebuild the form on every keystroke.
	#source = '';
	// The templates ship a visible default for most settings -- `auto`, `default`, `none`, `classic`,
	// `[]` -- and a field that has one gets a one-click way back to it. The button has to follow the
	// value rather than the render: rebuilding the whole form after every commit would pull focus out
	// of the timestamp row halfway through tabbing across it. So each field registers how to tell
	// whether it sits at its default, and those checks run again after every commit.
	#defaultChecks = [];

	/** `edit(file, text)` changes a file of the bundle. */
	constructor({ tags, edit }) {
		this.#tags = tags;
		this.#edit = edit;
	}

	/** Shows the settings of a file, or hides the form when the view has none. */
	show(bundle, file) {
		const hasForm = file === 'index' || (bundle.type === 'writing' && file !== 'journal');
		this.#bundle = bundle;
		this.#file = file;
		this.#panel.hidden = !hasForm;
		document.querySelector('#markdown-body').classList.toggle('has-index-form', hasForm);
	}

	render() {
		if (this.#panel.hidden) return;
		this.#defaultChecks = [];
		this.#source = this.#read();
		if (this.#file !== 'index') this.#fields.replaceChildren(...this.#languageFields());
		else {
			this.#fields.replaceChildren(...(this.#bundle.type === 'writing' ? this.#writingFields() : this.#journalFields()));
			this.showTags();
		}
	}

	/** Follows a change made in the text. */
	refresh() { if (!this.#panel.hidden && this.#read() !== this.#source) this.render(); }

	showTags() { this.#tags.show(this.#bundle.textOf('index'), this.#bundle.type === 'writing'); }

	// ---- The text behind the form ----

	#read() {
		const source = this.#bundle.textOf(this.#file);
		return this.#file === 'index' ? source : frontmatterOf(source);
	}

	#write(change, { rerender = false } = {}) {
		const source = this.#bundle.textOf(this.#file);
		const next = this.#file === 'index' ? change(source) : editFrontmatter(source, change);
		// A control that fires without changing anything -- a field left as it was, a `change` event on
		// the way out of a box the user only visited -- must not mark the buffer dirty or push an undo
		// step. Whether this counts as an edit is decided by the text, not by the event.
		if (next === source) return;
		this.#edit(this.#file, next);
		if (rerender) this.render();
		this.#defaultChecks.forEach((check) => check());
	}

	#get(key) { return readScalar(this.#read(), key); }

	/** The value of a setting, or nothing while it holds the word of the template. */
	#stated(key, placeholder) {
		const raw = this.#get(key);
		return raw === placeholder ? '' : raw;
	}

	#set(key, value, how) { this.#write((source) => writeScalar(source, key, value), how); }

	#setOptional(key, value, placeholder) { this.#write((source) => writeOptional(source, key, value, placeholder)); }

	#withDefault(node, key, initial) {
		// An absent key reads as its default: the site already treats it that way, and offering to write a
		// value into a file that never mentioned the key would be the opposite of a reset.
		const isDefault = () => [initial, ''].includes(this.#get(key));
		const button = el('button', { type: 'button', className: 'reset-default', textContent: text('field.reset'), title: text('field.resetHelp'), hidden: isDefault() });
		button.addEventListener('click', () => this.#set(key, initial, { rerender: true }));
		node.querySelector('.index-field-actions').append(button);
		this.#defaultChecks.push(() => { button.hidden = isDefault(); });
		return node;
	}

	// ---- The kinds of field ----

	#dateField(key, label, hint, { placeholder, commit }) {
		const optional = placeholder !== undefined;
		return field(label, hint, ...dateControls({ raw: this.#stated(key, placeholder), timeZone: this.#bundle.timeZone, optional, commit }));
	}

	#checkField(key, initial, label, hint, choice) {
		const input = el('input', { type: 'checkbox', checked: this.#get(key) === 'true' });
		input.addEventListener('change', () => this.#set(key, String(input.checked)));
		return this.#withDefault(field(label, hint, el('label', { className: 'inline' }, input, choice)), key, initial);
	}

	/** `fault` says what is wrong with a text, which is then not written. */
	#optionalField(key, placeholder, label, hint, control, fault = () => undefined) {
		const error = quietWarning();
		control.value = this.#stated(key, placeholder);
		control.addEventListener('change', () => {
			const next = control.value.trim();
			const message = next ? fault(next) : undefined;
			say(error, message);
			if (!message) this.#setOptional(key, next, placeholder);
		});
		return this.#withDefault(field(label, hint, control, error), key, placeholder);
	}

	#linkField(label, hint, hintInBox) {
		return this.#optionalField('link', 'none', label, hint, el('input', { type: 'url', placeholder: hintInBox }), (next) => (isWebAddress(next) ? undefined : text('field.linkFormat')));
	}

	#coverField(placeholder, hint, unset) {
		const value = this.#stated('cover', placeholder);
		const paths = this.#bundle.images.map((filename) => [imagePath(filename), filename]);
		const select = el('select', {}, options([['', unset], ...paths]));
		select.value = paths.some(([path]) => path === value) ? value : '';
		select.addEventListener('change', () => this.#setOptional('cover', select.value, placeholder));
		const missing = value && select.value !== value ? warning(text('field.notInImages', { value })) : null;
		return this.#withDefault(field(text('field.cover'), hint, select, missing), 'cover', placeholder);
	}

	// ---- index.md ----

	// Grouped the way templates/writing/index.md is, so the form and the file read alike:
	// timing, publication state, identity, presentation, attribution.
	#writingFields() {
		return [
			this.#publicationField(),
			this.#dateField('createdAt', text('field.createdAt'), text('field.createdAtHelp'), { placeholder: 'none', commit: (value) => this.#set('createdAt', value ?? 'none') }),
			this.#checkField('draft', 'true', text('field.draft'), text('field.draftHelp'), text('field.draftChoice')),
			this.#checkField('archived', 'false', text('field.archived'), text('field.archivedHelp'), text('field.archivedChoice')),
			this.#slugField(),
			this.#tags.panel,
			this.#layoutField(),
			this.#coverField('default', text('field.coverHelp'), text('field.unset')),
			this.#checkField('showCover', 'true', text('field.showCover'), text('field.showCoverHelp'), text('field.showCoverChoice')),
			this.#optionalField('author', 'none', text('field.author'), text('field.authorHelp'), el('input', { type: 'text', maxLength: 120, placeholder: text('field.unset') })),
			this.#linkField(text('field.link'), text('field.writingLinkHelp'), 'https://example.com'),
		];
	}

	// Journal keeps its publishing essentials first, followed by tags. Image selection and the
	// optional outbound link are less frequently used, so they finish the form.
	#journalFields() {
		return [this.#publicationField(), this.#tags.panel, this.#imagesField(), this.#linkField(text('field.link'), text('field.journalLinkHelp'), 'https://example.com')];
	}

	#publicationField() {
		return this.#dateField('date', text('field.date'), text('field.dateHelp'), { commit: (value) => this.#set('date', value) });
	}

	#slugField() {
		const hint = text('field.urlSlugHelp', { slug: writingSlug(this.#bundle.id, this.#get('urlSlug')) });
		return this.#optionalField('urlSlug', 'auto', text('field.urlSlug'), hint, el('input', { type: 'text', placeholder: 'notes-on-printing' }), (next) => (isSlug(next) ? undefined : text('field.slugFormat')));
	}

	#layoutField() {
		const select = el('select', {}, options([['classic', text('field.layoutClassic')], ['photoessay', text('field.layoutPhotoessay')]]));
		select.value = this.#get('layout') === 'photoessay' ? 'photoessay' : 'classic';
		select.addEventListener('change', () => this.#set('layout', select.value));
		return this.#withDefault(field(text('field.layout'), text('field.layoutHelp'), select), 'layout', 'classic');
	}

	// `images` is three-state: `auto` means every file in images/, `[]` means none, and a list means
	// exactly those in that order. The three read very differently on the site, so name them plainly.
	#imagesField() {
		const picked = frontmatterList(this.#read(), 'images');
		const mode = this.#get('images') === 'auto' ? 'auto' : picked.length ? 'manual' : 'none';
		const all = this.#bundle.images.map(imagePath);
		const select = el('select', {}, options([['auto', text('field.imagesAuto')], ['none', text('field.imagesNone')], ['manual', text('field.imagesManual')]]));
		select.value = mode;
		select.addEventListener('change', () => {
			if (select.value === 'auto') this.#set('images', 'auto', { rerender: true });
			else this.#pickImages(select.value === 'none' ? [] : picked.length ? picked : all);
		});
		const chooser = mode === 'manual' ? [this.#pickedImages(picked), this.#unpickedImages(picked, all)] : [];
		return this.#withDefault(field(text('field.images'), text('field.imagesHelp'), el('div', { className: 'index-images' }, select, chooser)), 'images', 'auto');
	}

	#pickImages(paths) { this.#write((source) => writeList(source, 'images', paths), { rerender: true }); }

	#pickedImages(picked) {
		const move = (from, to) => {
			if (to < 0 || to >= picked.length) return;
			const next = [...picked];
			next.splice(to, 0, ...next.splice(from, 1));
			this.#pickImages(next);
		};
		const button = (props, act) => el('button', { type: 'button', ...props, onclick: act });
		return el('div', { className: 'picked' }, picked.map((path, index) => el('div', { className: 'row' },
			el('span', { textContent: `${String(index + 1).padStart(2, '0')} ${path.replace('./images/', '')}` }),
			button({ textContent: '↑', title: text('row.moveUp', { number: index + 1 }), 'aria-label': text('row.up') }, () => move(index, index - 1)),
			button({ textContent: '↓', title: text('row.moveDown', { number: index + 1 }), 'aria-label': text('row.down') }, () => move(index, index + 1)),
			button({ textContent: '×', title: text('row.remove') }, () => this.#pickImages(picked.filter((item) => item !== path))))));
	}

	#unpickedImages(picked, all) {
		return el('div', { className: 'available-tags' }, all.filter((path) => !picked.includes(path)).map((path) => el('button', {
			type: 'button', className: 'available-tag', textContent: `+ ${path.replace('./images/', '')}`, onclick: () => this.#pickImages([...picked, path]),
		})));
	}

	// ---- zh.md and en.md ----

	#languageFields() {
		const language = languageName(this.#file);
		const inherited = (key, label, hint) => this.#withDefault(this.#dateField(key, label, hint, { placeholder: 'none', commit: (value) => this.#setOptional(key, value ?? '', 'none') }), key, 'none');
		return [
			this.#wordsField('title', text('language.title', { language }), text('language.titleHelp'), el('input', { type: 'text' })),
			this.#wordsField('description', text('language.description', { language }), text('language.descriptionHelp'), el('textarea', { rows: 3 })),
			inherited('date', text('language.date'), text('language.dateHelp')),
			inherited('createdAt', text('field.createdAt'), text('language.createdAtHelp')),
			this.#coverField('none', text('language.coverHelp'), text('language.inheritCover')),
			this.#withDefault(this.#wordsField('author', text('field.author'), text('language.authorHelp'), el('input', { type: 'text', placeholder: text('language.inherit'), maxLength: 120 }), 'none'), 'author', 'none'),
			this.#linkField(text('language.link'), text('language.linkHelp'), text('language.inherit')),
			this.#provenanceField(),
		];
	}

	// `inherit` is the placeholder the templates use for "fall back to index.md"; a field without one
	// is required, and an emptied box writes an explicit empty string rather than a null.
	#wordsField(key, label, hint, control, inherit) {
		control.value = this.#stated(key, inherit);
		control.addEventListener('change', () => {
			const next = control.value.trim();
			if (next) this.#set(key, yamlScalar(next));
			else this.#setOptional(key, '', inherit ?? '""');
		});
		return field(label, hint, control);
	}

	#provenanceField() {
		const raw = this.#get('provenance') || 'original';
		const known = provenanceValues.includes(raw);
		const select = el('select', {}, options(provenanceValues.map((value) => [value, text(`provenance.${value}`)])));
		select.value = known ? raw : 'original';
		select.addEventListener('change', () => this.#set('provenance', select.value));
		return this.#withDefault(field(text('language.provenance'), text('language.provenanceHelp'), select, known ? null : warning(text('language.notAnOption', { value: raw }))), 'provenance', 'original');
	}
}
