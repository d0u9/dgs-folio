import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { needsChrome } from '../../../scripts/test-chrome.mjs';
import { message, messages, openContent, second } from './content-page.mjs';

// An adapter that hands back what it was given, and refuses what an article asks it to.
const adapter = `export const defaultAuthor = () => 'alice';
const seen = [];
const answer = (name, options) => {
	seen.push({ name, ...options });
	const refusal = options.markdownSource.match(/refuse: (.*)/)?.[1];
	if (refusal) throw new Error(refusal);
	return { lang: options.lang, title: 'A <b>title</b>', digest: 'Short', imageCount: 2, author: options.author ?? 'alice', html: '<p>Text <a href="https://example.com">link</a></p><img src="./images/1.jpg"><img src="https://example.com/2.jpg">', mediaId: 'invented-id', seen };
};
export const checkWechatDraft = async (options) => answer('check', options);
export const saveWechatDraft = async (options) => answer('save', options);
`;

const openDialog = async (t) => {
	const page = await openContent(t, '/writing/260102-second/en', { 'scripts/wechat-draft.mjs': adapter, '.env': '' });
	await page.evaluate(async () => {
		window.part = (name) => find(`#wechat-${name}`);
		window.told = () => part('draft-result').textContent;
		window.kind = () => part('draft-result').className.replace('wechat-draft-result', '').trim();
		window.choose = (language) => find(`input[name="wechat-language"][value="${language}"]`).click();
		window.buttons = () => ['check', 'preview', 'save'].map((name) => part(`draft-${name}`).disabled);
		window.check = async () => { part('draft-check').click(); await until(() => !part('draft-check').disabled); };
		window.opened = [];
		window.open = (url) => opened.push(url);
		part('draft-open').click();
		await until(() => part('author').value === 'alice');
	});
	return page;
};

test('checks a draft before it can be shown or saved, and again after every change', needsChrome, async (t) => {
	const { evaluate } = await openDialog(t);
	const page = await evaluate(async () => {
		const result = { start: [[told(), kind()], buttons(), part('author').placeholder] };
		part('draft-check').click();
		result.noLanguage = [told(), kind()];
		choose('en');
		result.chosen = [told(), kind()];
		part('draft-check').click();
		result.checking = [[told(), kind()], buttons(), part('author').disabled, find('input[name="wechat-language"]').disabled];
		await until(() => !part('draft-check').disabled);
		result.checked = [[...part('draft-result').children].map(({ textContent }) => textContent), kind(), buttons()];
		part('author').value = 'bob';
		part('author').dispatchEvent(new Event('input'));
		result.author = [[told(), kind()], buttons()];
		await check();
		choose('zh');
		result.language = [[told(), kind()], buttons()];
		await check();
		type(editor, 'Changed');
		result.text = [[told(), kind()], buttons()];
		return result;
	});
	const off = [false, true, true];
	const checked = (language) => [message('wechat.passed', { language: messages[`language.${language}`] }), 'A <b>title</b>', message('wechat.digest', { digest: 'Short' }), message('wechat.images', { count: 2 })];
	const chosen = (language) => [message('wechat.languageChosen', { language: messages[`language.${language}`] }), ''];
	assert.deepEqual(page, {
		start: [[messages['wechat.chooseFirst'], ''], off, 'alice'], noLanguage: [messages['wechat.languageNeeded'], 'is-error'], chosen: chosen('en'), checking: [[messages['wechat.checking'], ''], [true, true, true], true, true],
		checked: [checked('en'), 'is-success', [false, false, false]], author: [[messages['wechat.authorChanged'], ''], off], language: [chosen('zh'), off], text: [[messages['wechat.recheck'], ''], off],
	});
});

test('saves the checked draft after asking, with the text of the page', needsChrome, async (t) => {
	const { editor, evaluate } = await openDialog(t);
	const page = await evaluate(async () => {
		type(editor, 'Unsaved');
		choose('en');
		await check();
		answers.push(false, true);
		part('draft-save').click();
		const refused = kind();
		let seen;
		const send = window.fetch;
		window.fetch = async (...request) => { const response = await send(...request); seen = (await response.clone().json()).seen; return response; };
		part('draft-save').click();
		const saving = [told(), buttons()];
		await until(() => !part('draft-check').disabled);
		return { refused, saving, saved: [...part('draft-result').children].map(({ textContent }) => textContent), kind: kind(), buttons: buttons(), asked, seen };
	});
	const { seen, ...shown } = page;
	const question = message('wechat.confirmSave', { language: 'English', title: 'A <b>title</b>' });
	assert.deepEqual(shown, { refused: 'is-success', saving: [messages['wechat.saving'], [true, true, true]], saved: [messages['wechat.saved'], 'English · A <b>title</b>', 'media_id: invented-id', messages['wechat.notPublished']], kind: 'is-success', buttons: [false, true, true], asked: [question, question] });
	const given = { root: editor.root, bundleDirectory: path.join(editor.root, second), lang: 'en', indexSource: await editor.read(`${second}/index.md`), markdownSource: 'Unsaved', author: 'alice' };
	assert.deepEqual(seen, [{ name: 'check', ...given }, { name: 'save', ...given }]);
});

test('shows the draft on a page of its own', needsChrome, async (t) => {
	const { evaluate } = await openDialog(t);
	const page = await evaluate(async () => {
		choose('zh');
		await check();
		part('draft-preview').click();
		const source = await (await fetch(opened[0])).text();
		const shown = new DOMParser().parseFromString(source, 'text/html');
		return { count: opened.length, title: shown.title, lang: shown.documentElement.lang, heading: shown.querySelector('h1').textContent, bold: shown.querySelectorAll('h1 b').length, meta: [...shown.querySelectorAll('.meta span')].map(({ textContent }) => textContent), notice: shown.querySelector('.notice').textContent, images: [...shown.querySelectorAll('img')].map((image) => image.getAttribute('src').replace(location.origin, '')), link: [shown.querySelector('.content a').target, shown.querySelector('.content a').rel], policy: shown.querySelector('[http-equiv]').content.slice(0, 18) };
	});
	assert.deepEqual(page, {
		count: 1, title: message('wechat.previewTitle', { title: 'A <b>title</b>' }), lang: 'zh-CN', heading: 'A <b>title</b>', bold: 0, meta: ['alice', messages['language.zh']], notice: messages['wechat.previewNotice'],
		images: ['/content-image?type=writing&id=260102-second&filename=1.jpg', 'https://example.com/2.jpg'], link: ['_blank', 'noreferrer'], policy: "default-src 'none'",
	});
});

test('explains what WeChat refused, and starts over when the dialog is closed', needsChrome, async (t) => {
	const { evaluate } = await openDialog(t);
	const page = await evaluate(async () => {
		choose('en');
		const said = [];
		for (const reason of ['invalid ip 192.0.2.1', 'invalid appsecret', 'api unauthorized', 'something else']) {
			type(editor, `refuse: ${reason}`);
			await check();
			said.push([told(), kind(), buttons()[2]]);
		}
		const closed = new Promise((resolve) => { part('draft-dialog').addEventListener('close', resolve, { once: true }); });
		part('draft-dialog').close();
		await closed;
		part('draft-open').click();
		await until(() => part('author').value);
		return { said, again: [told(), Boolean(find('input[name="wechat-language"]:checked')), part('author').value] };
	});
	assert.deepEqual(page, {
		said: [messages['wechat.badIp'], messages['wechat.badCredentials'], messages['wechat.noPermission'], 'something else'].map((reason) => [reason, 'is-error', true]), again: [messages['wechat.chooseFirst'], false, 'alice'],
	});
});
