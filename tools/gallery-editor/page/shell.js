// The page around the workspaces: which one is shown, its address, and the keys they share.
import { readAddress, sectionOf, writeAddress } from './address.js';
import { showBrokenConfigs } from './broken-configs.js';
import { ConfigWorkspace } from './config-workspace.js';
import { ContentWorkspace } from './content-workspace.js';
import { GalleryWorkspace } from './gallery-workspace.js';
import { PublishWorkspace } from './publish-workspace.js';
import { request, text } from './server.js';
import { Latest } from './latest.js';
import { TemplateWorkspace } from './template-workspace.js';

export class Shell {
	#content = new ContentWorkspace({ onOpen: (id, view) => this.#writeAddress(id, view) });
	#galleries = new GalleryWorkspace({ onOpen: (id) => this.#writeAddress(id) });
	#config = new ConfigWorkspace();
	#templates = new TemplateWorkspace();
	#publish = new PublishWorkspace({ hasUnsaved: () => this.#hasUnsaved() });
	#workspaces = {
		collection: this.#galleries, project: this.#galleries, writing: this.#content, journal: this.#content,
		template: this.#templates, config: this.#config, publish: this.#publish,
	};
	#name = 'collection';
	#entryId;
	#replacesAddress = false;

	constructor() {
		document.querySelectorAll('[data-workspace]').forEach((button) => button.addEventListener('click', async () => {
			if (this.#hasUnsaved() && !confirm(text('confirmLeave'))) return;
			await this.#show(button.dataset.workspace);
		}));
		window.addEventListener('focus', () => this.#refreshPublication());
		window.addEventListener('pageshow', (event) => { if (event.persisted) this.#refreshPublication(); });
		window.addEventListener('beforeunload', (event) => { if (this.#hasUnsaved()) event.preventDefault(); });
	}

	/** Opens what the address names, and then listens for the keys. */
	async start() {
		const { workspace = 'collection', entryId, view } = this.#readAddress();
		await showBrokenConfigs();
		await this.#show(workspace, { entryId, view, replace: true });
		window.addEventListener('popstate', () => this.#followAddress());
		await this.#content.readTags();
		window.addEventListener('keydown', (event) => this.#onKey(event), true);
	}

	#hasUnsaved() { return Object.values(this.#workspaces).some(({ isDirty }) => isDirty); }

	#readAddress() { return readAddress(Object.keys(this.#workspaces)); }

	#writeAddress(id, view) {
		this.#entryId = id || undefined;
		writeAddress({ workspace: this.#name, id, view }, { replace: this.#replacesAddress });
	}

	#publication = new Latest();

	// Keep unsaved text in place while another editor or server changes the links.
	async #refreshPublication() {
		const current = this.#publication.next();
		const workspace = this.#workspaces[this.#name];
		if (!workspace.setPublication) return;
		workspace.setPublication(undefined);
		try {
			const { visible, pending } = await request('/api/sections');
			const section = sectionOf(this.#name);
			if (current()) workspace.setPublication(visible.includes(section), { note: pending.includes(section) ? text('menu.pending') : text('menu.off') });
		} catch (error) {
			if (!current()) return;
			workspace.setPublication(false, { note: error.message });
			workspace.publicationFailed(error.message);
		}
	}

	async #show(name, { entryId, view, replace = false } = {}) {
		const shown = this.#workspaces[name];
		this.#name = name;
		for (const workspace of new Set(Object.values(this.#workspaces))) workspace.setVisible(workspace === shown, name);
		document.querySelectorAll('[data-workspace]').forEach((button) => button.classList.toggle('is-active', button.dataset.workspace === name));
		await this.#withAddress(replace, async () => {
			// Only these two hold entries, and write the address of the one they open.
			if (shown !== this.#galleries && shown !== this.#content) this.#writeAddress('');
			await Promise.all([shown.load(name, entryId, view), this.#refreshPublication()]);
		});
	}

	async #withAddress(replace, action) {
		this.#replacesAddress = replace;
		try { await action(); } finally { this.#replacesAddress = false; }
	}

	async #followAddress() {
		const { workspace = 'collection', entryId, view } = this.#readAddress();
		const sameEntry = workspace === this.#name && (!entryId || entryId === this.#entryId);
		if (sameEntry && (!view || view === this.#content.view)) return;
		// Moving between views of the same entry only needs the view swapped; the buffer stays.
		if (sameEntry) await this.#withAddress(true, () => this.#content.showView(view));
		else await this.#show(workspace, { entryId, view, replace: true });
	}

	#onKey(event) {
		if (!(event.metaKey || event.ctrlKey)) return;
		const shown = this.#workspaces[this.#name];
		if (event.key.toLowerCase() === 's') {
			event.preventDefault();
			// Publishing has nothing to save. The browser is still kept from saving the page itself.
			shown.save?.();
		}
		// A workspace without a history of its own leaves the key to the text box that is typed in.
		if (event.key.toLowerCase() === 'z' && shown.restore?.(event.shiftKey)) event.preventDefault();
	}
}
