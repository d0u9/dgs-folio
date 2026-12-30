// The tags of a bundle, by the names the site shows.
import { frontmatterList } from '../lib/frontmatter.mjs';
import { publishedTag, taggedAsPublished } from '../lib/published-tags.mjs';
import { el } from './elements.js';
import { writeList } from './frontmatter-edit.js';
import { text } from './server.js';

const find = (id) => document.querySelector(`#${id}`);
const sameWords = (tags) => [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];

export class TagEditor {
	#panel = find('tag-editor');
	#input = find('tag-input');
	#filter = find('tag-filter');
	#available = new Set();
	#markdown = '';
	// Journal entries are written in this repository rather than in a vault, so they carry no
	// prefix and every tag they name is published.
	#prefixed = true;
	#onChange;

	/** `onChange(markdown)` gets the text with the tags that were chosen. */
	constructor({ onChange }) {
		this.#onChange = onChange;
		this.#filter.addEventListener('input', () => this.#render());
		find('add-tags').addEventListener('click', () => this.#addTyped());
		this.#input.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); this.#addTyped(); } });
	}

	/** Where the tags are edited, for the form to put in its place. */
	get panel() { return this.#panel; }

	/** Adds tags to choose from. */
	offer(tags) { for (const tag of tags) this.#available.add(tag); }

	/** Shows the tags of index.md. Those of a Writing are `prefixed` when the site is to show them. */
	show(markdown, prefixed) {
		this.#markdown = markdown;
		this.#prefixed = prefixed;
		this.#render();
	}

	// The panel deals in the names the site shows, never in the prefix.
	#chosen() {
		const tags = frontmatterList(this.#markdown, 'tags');
		return this.#prefixed ? tags.map(publishedTag).filter(Boolean) : tags;
	}

	// writeList rewrites the whole block, so the vault-private tags -- which the panel never shows
	// and the author therefore cannot have meant to drop -- are read back out of the file and kept.
	#withTags(tags) {
		if (!this.#prefixed) return writeList(this.#markdown, 'tags', tags);
		const vaultOnly = frontmatterList(this.#markdown, 'tags').filter((tag) => !publishedTag(tag));
		return writeList(this.#markdown, 'tags', [...tags.map(taggedAsPublished), ...vaultOnly]);
	}

	#choose(tags) {
		const chosen = sameWords(tags);
		const next = this.#withTags(chosen);
		if (next === this.#markdown) return;
		this.offer(chosen);
		this.#onChange(next);
		this.show(next, this.#prefixed);
	}

	#addTyped() {
		const typed = sameWords(this.#input.value.split(/[,，\n]+/));
		if (!typed.length) return;
		this.#choose([...this.#chosen(), ...typed]);
		this.#input.value = '';
	}

	#render() {
		const chosen = this.#chosen();
		find('selected-tags').replaceChildren(...chosen.map((tag) => {
			const chip = el('button', { type: 'button', className: 'tag-chip', textContent: `${tag} ×`, title: text('tags.remove', { tag }) });
			chip.addEventListener('click', () => this.#choose(chosen.filter((item) => item !== tag)));
			return chip;
		}));
		const others = [...this.#available].filter((tag) => !chosen.includes(tag)).sort((a, b) => a.localeCompare(b));
		const query = this.#filter.value.trim().toLocaleLowerCase();
		const visible = query ? others.filter((tag) => tag.toLocaleLowerCase().includes(query)) : others;
		find('tag-options').replaceChildren(...others.map((tag) => el('option', { value: tag })));
		find('tag-available-count').textContent = query ? `${visible.length} / ${others.length}` : text('tags.available', { count: others.length });
		find('tag-available-empty').hidden = visible.length > 0;
		find('available-tags').replaceChildren(...visible.map((tag) => {
			const button = el('button', { type: 'button', className: 'available-tag', textContent: `+ ${tag}` });
			button.addEventListener('click', () => this.#choose([...chosen, tag]));
			return button;
		}));
	}
}
