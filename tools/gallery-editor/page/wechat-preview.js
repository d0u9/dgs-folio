// A checked draft as a page of its own, to look at before it is uploaded.
import { languageName, text } from './server.js';

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

/** The document that shows `result`, the answer of a check. `imageUrl` gives the address of a photograph of the bundle. */
export const previewDocument = (result, imageUrl) => {
	const parsed = new DOMParser().parseFromString(result.html, 'text/html');
	parsed.querySelectorAll('img[src]').forEach((image) => {
		const source = image.getAttribute('src');
		if (!/^https?:\/\//i.test(source) && !source.startsWith('data:')) image.src = imageUrl(source.split('/').pop());
	});
	parsed.querySelectorAll('a').forEach((link) => { link.target = '_blank'; link.rel = 'noreferrer'; });
	return `<!doctype html><html lang="${result.lang === 'zh' ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src http://localhost:* http://127.0.0.1:* https: data:; style-src 'unsafe-inline';"><title>${text('wechat.previewTitle', { title: escapeHtml(result.title) })}</title><style>
		:root{color:#222;background:#f2f2f2;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Helvetica Neue",Arial,sans-serif}body{margin:0}.notice{position:sticky;top:0;z-index:2;padding:10px 16px;background:#20201d;color:#fff;font-size:12px;text-align:center}.article{width:min(677px,100%);min-height:100vh;margin:0 auto;padding:32px 28px 80px;background:#fff;box-sizing:border-box}h1{margin:0 0 14px;font-size:24px;line-height:1.4;font-weight:600}.meta{display:flex;gap:10px;margin-bottom:22px;color:#888;font-size:14px}.content{font-size:14px;line-height:1.75}.content p{margin:0 0 1.25em}.content h2,.content h3{margin:1.8em 0 .8em;line-height:1.5}.content img{display:block;max-width:100%;height:auto;margin:24px auto}.content blockquote{margin:1.4em 0;padding:.2em 1em;border-left:3px solid #ccc;color:#666}.content a{color:#576b95}.content pre{padding:14px;overflow:auto;background:#f6f6f6}.content .poem{white-space:pre-wrap}@media(max-width:600px){.article{padding:25px 20px 60px}h1{font-size:22px}}
	</style></head><body><div class="notice">${text('wechat.previewNotice')}</div><main class="article"><h1>${escapeHtml(result.title)}</h1><div class="meta"><span>${escapeHtml(result.author)}</span><span>${languageName(result.lang)}</span></div><article class="content">${parsed.body.innerHTML}</article></main></body></html>`;
};
