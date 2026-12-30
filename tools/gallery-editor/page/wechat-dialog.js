// The dialog that checks an article for WeChat and saves it as a draft.
import { el } from './elements.js';
import { languageName, post, request, text } from './server.js';
import { previewDocument } from './wechat-preview.js';

const find = (name) => document.querySelector(`#wechat-${name}`);

const explanations = [
	[/invalid ip/i, text('wechat.badIp')],
	[/invalid appid|invalid credential|appsecret/i, text('wechat.badCredentials')],
	[/api unauthorized/i, text('wechat.noPermission')],
];

export class WechatDialog {
	#dialog = find('draft-dialog');
	#author = find('author');
	#result = find('draft-result');
	#buttons = { check: find('draft-check'), preview: find('draft-preview'), save: find('draft-save') };
	#languages = [...this.#dialog.querySelectorAll('input[name="wechat-language"]')];
	#defaultAuthor;
	// The last check that passed: what was checked, as text, and the answer.
	#checked;
	#article;
	#imageUrl;

	/** `article(language)` is the bundle as the page holds it, `imageUrl(filename)` a photograph of it. */
	constructor({ article, imageUrl }) {
		this.#article = article;
		this.#imageUrl = imageUrl;
		find('draft-open').addEventListener('click', () => this.#open());
		this.#dialog.addEventListener('close', () => this.#reset());
		this.#author.addEventListener('input', () => { if (this.#checked) this.invalidate(text('wechat.authorChanged')); });
		this.#languages.forEach((input) => input.addEventListener('change', () => this.invalidate(text('wechat.languageChosen', { language: languageName(input.value) }))));
		this.#buttons.check.addEventListener('click', () => this.#check());
		this.#buttons.preview.addEventListener('click', () => this.#preview());
		this.#buttons.save.addEventListener('click', () => this.#save());
	}

	setOffered(offered) { find('draft-open').hidden = !offered; }

	/** Forgets the check, because what was checked is no longer what would be sent. */
	invalidate(message = text('wechat.recheck')) {
		this.#checked = undefined;
		this.#buttons.preview.disabled = true;
		this.#buttons.save.disabled = true;
		if (this.#dialog.open) this.#say(message);
	}

	#say(message, kind = '') {
		this.#result.className = `wechat-draft-result ${kind}`.trim();
		this.#result.textContent = message;
	}

	#sayDone(...lines) {
		this.#say('', 'is-success');
		this.#result.append(...lines);
	}

	#explain(error) {
		this.#say(explanations.find(([pattern]) => pattern.test(error.message))?.[1] ?? error.message, 'is-error');
	}

	#setBusy(busy) {
		for (const control of [this.#buttons.check, this.#author, ...this.#languages]) control.disabled = busy;
		this.#buttons.preview.disabled = busy || !this.#checked;
		this.#buttons.save.disabled = busy || !this.#checked;
	}

	async #open() {
		this.#dialog.showModal();
		const author = await this.#readDefaultAuthor();
		this.#author.placeholder = author;
		// Whatever was typed while the default was being read stays.
		if (!this.#author.value) this.#author.value = author;
	}

	async #readDefaultAuthor() {
		if (this.#defaultAuthor !== undefined) return this.#defaultAuthor;
		try {
			this.#defaultAuthor = (await request('/api/wechat/author')).author;
		} catch (error) {
			// The field can still be filled in by hand. Nothing is remembered, so reopening tries again.
			this.#explain(error);
		}
		return this.#defaultAuthor ?? '';
	}

	// Cleared on closing rather than on opening, so an upload that ends while the dialog is closed
	// still has its result there the next time it is opened.
	#reset() {
		if (this.#buttons.check.disabled) return;
		this.#languages.forEach((input) => { input.checked = false; });
		this.#author.value = '';
		this.invalidate();
		this.#say(text('wechat.chooseFirst'));
	}

	#payload() {
		const lang = this.#languages.find((input) => input.checked)?.value;
		return { ...this.#article(lang), lang, author: this.#author.value.trim() };
	}

	async #check() {
		const payload = this.#payload();
		if (!payload.lang) { this.#say(text('wechat.languageNeeded'), 'is-error'); return; }
		this.#setBusy(true);
		this.#say(text('wechat.checking'));
		try {
			const result = await post('/api/wechat/draft/check', payload);
			this.#checked = { payload: JSON.stringify(payload), result };
			this.#sayDone(
				el('strong', { textContent: text('wechat.passed', { language: languageName(result.lang) }) }),
				el('span', { textContent: result.title }),
				el('span', { textContent: text('wechat.digest', { digest: result.digest }) }),
				el('span', { textContent: text('wechat.images', { count: result.imageCount }) }),
			);
		} catch (error) {
			this.#checked = undefined;
			this.#explain(error);
		} finally { this.#setBusy(false); }
	}

	#preview() {
		if (!this.#checked) return;
		const blob = new Blob([previewDocument(this.#checked.result, this.#imageUrl)], { type: 'text/html' });
		window.open(URL.createObjectURL(blob), '_blank', 'noopener');
	}

	async #save() {
		const payload = this.#payload();
		if (this.#checked?.payload !== JSON.stringify(payload)) { this.invalidate(); return; }
		const language = languageName(payload.lang);
		if (!confirm(text('wechat.confirmSave', { language, title: this.#checked.result.title }))) return;
		this.#setBusy(true);
		this.#say(text('wechat.saving'));
		try {
			const result = await post('/api/wechat/draft/save', payload);
			this.#checked = undefined;
			this.#sayDone(
				el('strong', { textContent: text('wechat.saved') }),
				el('span', { textContent: `${language} · ${result.title}` }),
				el('code', { textContent: `media_id: ${result.mediaId}` }),
				el('span', { textContent: text('wechat.notPublished') }),
			);
		} catch (error) {
			this.#explain(error);
		} finally { this.#setBusy(false); }
	}
}
