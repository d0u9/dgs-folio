// Typography sampled from an exported WeChat article.
// Keep these values inline: WeChat may discard stylesheet rules when saving a draft.
const BODY_FONT = 'mp-quote,\'PingFang SC\',-apple-system-font,\'system-ui\',\'Helvetica Neue\',\'Hiragino Sans GB\',\'Microsoft YaHei UI\',\'Microsoft YaHei\',Arial,sans-serif';
const INLINE_INHERIT_STYLE = 'margin:0;padding:0;border:0;background:transparent;color:inherit;font-family:inherit;font-size:inherit;letter-spacing:inherit;line-height:inherit;';

const TYPOGRAPHY = {
	zh: { letterSpacing: '.8px', lineHeight: '2.2em', paragraphMargin: '25px 0', textAlign: 'justify', listLineHeight: '1.5em', listMargin: '25px 0', listItemMargin: '8px 0' },
	en: { letterSpacing: '.15px', lineHeight: '1.8em', paragraphMargin: '20px 0', textAlign: 'left', listLineHeight: '1.45em', listMargin: '20px 0', listItemMargin: '6px 0' },
};

const addInlineStyle = (html, selector, style) => html.replace(selector, (tag) => {
	if (/\sstyle="/i.test(tag)) return tag.replace(/\sstyle="([^"]*)"/i, ` style="${style}$1"`);
	return tag.replace(/>$/, ` style="${style}">`);
});

const appendInlineStyle = (html, selector, style) => html.replace(selector, (tag) => {
	if (/\sstyle="/i.test(tag)) return tag.replace(/\sstyle="([^"]*)"/i, ` style="$1${style}"`);
	return tag.replace(/>$/, ` style="${style}">`);
});

const lastStyleValue = (tag, property, fallback) => {
	const style = tag.match(/\sstyle="([^"]*)"/i)?.[1] ?? '';
	const pattern = new RegExp(`(?:^|;)${property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:([^;]*)`, 'gi');
	let value = fallback;
	for (const match of style.matchAll(pattern)) value = match[1].trim();
	return value;
};

const halfCssLength = (value) => {
	const match = String(value ?? '').match(/^(\d*\.?\d+)([a-z]+)$/i);
	if (!match) return '0';
	return `${Number(match[1]) / 2}${match[2]}`;
};

/** Everything that differs by language, worked out once per article. */
const createPreset = (lang) => {
	const typography = TYPOGRAPHY[lang] ?? TYPOGRAPHY.zh;
	const isEnglish = lang === 'en';
	const bodyTextBaseStyle = `color:rgb(54,54,54);font-family:${BODY_FONT};font-size:14px;font-style:normal;font-weight:400;letter-spacing:${typography.letterSpacing};`;
	const bodyTextStyle = `${bodyTextBaseStyle}line-height:${typography.lineHeight};`;
	// Each display block states its typography once: the container carries it for the block as a
	// whole, and every paragraph inside repeats it so the article shell cannot reclaim a nested run.
	const displayTypography = {
		'essay-lead': `color:rgb(102,102,102);font-size:14px;font-style:normal;font-weight:400;letter-spacing:normal;line-height:${isEnglish ? '1.6' : '1.7'};text-align:left;`,
		'essay-epigraph': `color:rgb(100,100,100);font-size:12px;line-height:1.75;text-align:right;`,
		'essay-aside': `color:rgb(100,100,100);font-size:13px;line-height:1.75;text-align:left;`,
	};
	const preset = { typography, isEnglish, bodyTextBaseStyle, bodyTextStyle, displayTypography };
	return { ...preset, paragraphStyle: blockParagraphStyles(preset), runGap: isEnglish ? '12px' : '14px', paragraphGap: { 'essay-poem': isEnglish ? '20px' : '25px' } };
};

const blockParagraphStyles = ({ isEnglish, displayTypography }) => {
	const captionText = `color:rgb(136,136,136);font-family:${BODY_FONT};font-size:11px;letter-spacing:normal;`;
	return {
		'essay-poem': `line-height:${isEnglish ? '1.65' : '1.75'};text-align:left;`,
		'essay-lead': displayTypography['essay-lead'],
		'essay-epigraph': displayTypography['essay-epigraph'],
		'essay-aside': displayTypography['essay-aside'],
		'essay-image-caption': `${captionText}line-height:${isEnglish ? '1.55' : '1.7'};text-align:left;`,
		'essay-comp-note': `${captionText}line-height:1.6;text-align:right;`,
		'essay-center': 'text-align:center;',
	};
};

const blockContainerStyles = ({ isEnglish, displayTypography }) => ({
	'essay-image-caption': `margin:0 0 ${isEnglish ? '20px' : '25px'};padding:0 0 16px;color:rgb(136,136,136);font-family:${BODY_FONT};font-size:11px;letter-spacing:normal;line-height:${isEnglish ? '1.55' : '1.7'};text-align:left;`,
	'essay-caption-list': `margin:6px 0 0;padding:0 0 0 22px;color:rgb(136,136,136);font-family:${BODY_FONT};font-size:11px;letter-spacing:normal;line-height:${isEnglish ? '1.55' : '1.7'};list-style-position:outside;text-align:left;`,
	'essay-caption-item': `display:list-item;margin:0;padding:0;color:rgb(136,136,136);font-family:${BODY_FONT};font-size:11px;letter-spacing:normal;line-height:${isEnglish ? '1.55' : '1.7'};text-align:left;`,
	'essay-poem': `margin:${isEnglish ? '20px' : '25px'} 0;padding:0;padding-left:16px;color:rgb(54,54,54);font-family:${BODY_FONT};font-size:14px;font-weight:400;letter-spacing:normal;line-height:${isEnglish ? '1.65' : '1.75'};text-align:left;`,
	'essay-comp-note': `margin:50px 0 0;color:rgb(136,136,136);font-family:${BODY_FONT};font-size:11px;letter-spacing:normal;line-height:1.6;text-align:right;`,
	'essay-lead': `margin:0 0 ${isEnglish ? '20px' : '24px'};padding:14px 16px;border:0;border-left:3px solid rgb(216,216,216);background:rgb(247,247,247);font-family:${BODY_FONT};${displayTypography['essay-lead']}`,
	'essay-epigraph': `margin:40px 0;padding-top:16px;border-top:1px solid rgba(0,0,0,.1);font-family:${BODY_FONT};${displayTypography['essay-epigraph']}`,
	'essay-aside': `margin:25px 0;padding:2px 0 2px 14px;border-left:2px solid rgba(0,128,128,.45);font-family:${BODY_FONT};${displayTypography['essay-aside']}`,
});

const tagStyles = ({ typography, isEnglish, bodyTextBaseStyle, bodyTextStyle }) => [
	['p', `display:block;width:auto;max-width:100%;margin:${typography.paragraphMargin};padding:0;border:0;background:transparent;box-sizing:border-box;${bodyTextStyle}overflow-wrap:break-word;text-align:${typography.textAlign};text-decoration:none;word-break:normal;`],
	['h1', `margin:${isEnglish ? '48px 0 24px' : '56px 20px 30px'};padding:0;border:0;background:transparent;color:rgb(0,128,128);font-family:${BODY_FONT};font-size:22px;font-style:normal;font-weight:400;letter-spacing:${isEnglish ? '.1px' : 'normal'};line-height:${isEnglish ? '1.25' : '1.4'};text-align:${isEnglish ? 'left' : 'center'};text-decoration:none;`],
	['h2', `margin:${isEnglish ? '42px 0 22px' : '50px 20px 28px'};padding:0;border:0;background:transparent;color:rgb(0,128,128);font-family:${BODY_FONT};font-size:20px;font-style:normal;font-weight:400;letter-spacing:${isEnglish ? '.1px' : 'normal'};line-height:${isEnglish ? '1.3' : '1.4'};text-align:${isEnglish ? 'left' : 'center'};text-decoration:none;`],
	['h3', `margin:${isEnglish ? '34px 0 20px' : '40px 20px 25px'};padding:0;border:0;background:transparent;color:rgb(0,128,128);font-family:${BODY_FONT};font-size:17px;font-style:normal;font-weight:400;letter-spacing:${isEnglish ? '.1px' : 'normal'};line-height:${isEnglish ? '1.35' : '1.5'};text-align:${isEnglish ? 'left' : 'center'};text-decoration:none;`],
	['h4', `margin:34px 0 20px;padding:0;border:0;background:transparent;color:rgb(0,128,128);font-family:${BODY_FONT};font-size:15px;font-style:normal;font-weight:400;letter-spacing:normal;line-height:1.5;text-align:left;text-decoration:none;`],
	['blockquote', `margin:${isEnglish ? '20px' : '25px'} 0;padding:2px 0 2px 14px;border:0;border-left:2px solid rgba(0,128,128,.45);background:transparent;color:rgb(100,100,100);font-family:${BODY_FONT};font-size:13px;font-style:normal;font-weight:400;letter-spacing:normal;line-height:${isEnglish ? '1.6' : '1.75'};text-align:left;text-decoration:none;`],
	['ul', `margin:${typography.listMargin};padding:0 0 0 24px;border:0;background:transparent;${bodyTextBaseStyle}line-height:${typography.listLineHeight};list-style-position:outside;list-style-type:disc;text-align:left;`],
	['ol', `margin:${typography.listMargin};padding:0 0 0 24px;border:0;background:transparent;${bodyTextBaseStyle}line-height:${typography.listLineHeight};list-style-position:outside;list-style-type:decimal;text-align:left;`],
	['li', `display:list-item;margin:${typography.listItemMargin};padding:0;border:0;background:transparent;${bodyTextBaseStyle}line-height:${typography.listLineHeight};text-align:left;`],
	['img', 'display:block;width:auto;max-width:100%;height:auto;margin:25px auto 0;padding:0;border:0;background:transparent;box-sizing:border-box;'],
	['span', `${INLINE_INHERIT_STYLE}font-style:inherit;font-weight:inherit;text-decoration:inherit;`],
	['strong', `${INLINE_INHERIT_STYLE}font-style:inherit;font-weight:700;text-decoration:inherit;`],
	['b', `${INLINE_INHERIT_STYLE}font-style:inherit;font-weight:700;text-decoration:inherit;`],
	['em', `${INLINE_INHERIT_STYLE}font-style:italic;font-weight:inherit;text-decoration:inherit;`],
	['i', `${INLINE_INHERIT_STYLE}font-style:italic;font-weight:inherit;text-decoration:inherit;`],
	['del', `${INLINE_INHERIT_STYLE}font-style:inherit;font-weight:inherit;text-decoration:line-through;`],
	['a', `${INLINE_INHERIT_STYLE}font-style:inherit;font-weight:inherit;color:#576b95;text-decoration:none;`],
	['code', 'margin:0;padding:0;border:0;background:transparent;color:inherit;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em;font-style:normal;font-weight:400;letter-spacing:normal;line-height:inherit;text-decoration:none;'],
	['hr', 'display:block;width:auto;height:1px;margin:40px auto;padding:0;border:0;background:rgba(0,0,0,.1);transform:scaleY(.5);transform-origin:0 0;'],
	['pre', 'display:block;margin:24px 0;padding:14px;border:0;overflow:auto;background:#f6f6f6;color:#333;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;font-style:normal;font-weight:400;letter-spacing:normal;line-height:1.65;text-align:left;text-decoration:none;white-space:pre-wrap;'],
	['table', `display:table;width:100%;margin:24px 0;padding:0;border:0;border-collapse:collapse;background:transparent;${bodyTextStyle}text-align:left;`],
	['thead', 'display:table-header-group;margin:0;padding:0;border:0;background:transparent;color:inherit;font:inherit;'],
	['tbody', 'display:table-row-group;margin:0;padding:0;border:0;background:transparent;color:inherit;font:inherit;'],
	['tr', 'display:table-row;margin:0;padding:0;border:0;background:transparent;color:inherit;font:inherit;'],
	['th', `display:table-cell;margin:0;padding:8px;border:1px solid #ddd;background:#f6f6f6;${bodyTextBaseStyle}line-height:1.6;text-align:left;vertical-align:top;`],
	['td', `display:table-cell;margin:0;padding:8px;border:1px solid #ddd;background:transparent;${bodyTextBaseStyle}line-height:1.6;text-align:left;vertical-align:top;`],
];

// Serialized HTML carries newlines between block elements. They meant nothing on the website
// once `white-space` was dropped, and here they would become stray breaks.
const compactBlock = (content) => content.trim()
	.replace(/(<\/(?:p|ul|ol|li)>)\s+(?=<)/gi, '$1')
	.replace(/(<(?:ul|ol|li)\b[^>]*>)\s+(?=<)/gi, '$1')
	.replace(/(<br>)\s+/gi, '$1');

// The last paragraph carries no trailing gap, so the container's own padding stays true.
const styleBlockParagraphs = (content, className, { paragraphStyle, paragraphGap, runGap }) => {
	const total = [...content.matchAll(/<p\b[^>]*>/gi)].length;
	let index = 0;
	return content.replace(/<p\b[^>]*>/gi, (tag) => {
		index += 1;
		const gap = paragraphGap[className] ?? runGap;
		const margin = index === total ? '0' : `0 0 ${gap}`;
		return addInlineStyle(tag, /<p\b[^>]*>/i, `margin:${margin};${paragraphStyle[className]}`);
	});
};

// Blocks arrive as a container holding real paragraphs, with authored line breaks already
// expressed as <br>. WeChat drops block elements nested inside a <p>, so the container
// becomes a <section> and its paragraphs stay siblings. Nothing is rebuilt from plain text.
const convertBlocks = (source, preset) => {
	let html = source;
	for (const [tag, className] of [
		['div', 'essay-poem'],
		['div', 'essay-lead'],
		['div', 'essay-epigraph'],
		['aside', 'essay-aside'],
		['div', 'essay-comp-note'],
		['div', 'essay-image-caption'],
	]) {
		html = html.replace(new RegExp(`<${tag} class="${className}"[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'), (_, content) =>
			`<section class="${className}">${styleBlockParagraphs(compactBlock(content), className, preset)}</section>`);
	}
	html = html.replace(/<div class="essay-center"(?: data-height="([^"]+)")?[^>]*>([\s\S]*?)<\/div>/gi, (_, height, content) => {
		const padding = height ? `${halfCssLength(height)} 0` : '0';
		const margin = height ? '0' : '20px 0';
		return `<section class="essay-center" style="padding:${padding};margin:${margin};text-align:center;">${styleBlockParagraphs(compactBlock(content), 'essay-center', preset)}</section>`;
	});
	return html.replace(/<div class="essay-spacer" data-height="([^"]+)"[^>]*><\/div>/gi, (_, height) =>
		`<p class="essay-spacer" style="padding:${height} 0 0;margin:0;font-size:0;line-height:0;" aria-hidden="true">&#8203;<br></p>`);
};

const styleElements = (source, preset) => {
	let html = source;
	for (const [className, style] of Object.entries(blockContainerStyles(preset))) {
		html = addInlineStyle(html, new RegExp(`<([a-z][\\w-]*)\\b[^>]*\\bclass="[^"]*\\b${className}\\b[^"]*"[^>]*>`, 'gi'), style);
	}
	for (const [tag, style] of tagStyles(preset)) html = addInlineStyle(html, new RegExp(`<${tag}\\b[^>]*>`, 'gi'), style);
	return html;
};

// Nested blocks receive their own final declarations so generic paragraph rules cannot leak
// into quotes, list items, or table cells.
const isolateNestedParagraphs = (html, { isEnglish }) => [
	[/(<blockquote\b[^>]*>\s*)(<p\b[^>]*>)/gi, `margin:0;color:rgb(100,100,100);font-size:13px;line-height:${isEnglish ? '1.6' : '1.75'};`],
	[/(<li\b[^>]*>\s*)(<p\b[^>]*>)/gi, 'margin:0;color:inherit;font-size:inherit;line-height:inherit;'],
	[/(<(?:th|td)\b[^>]*>\s*)(<p\b[^>]*>)/gi, 'margin:0;color:inherit;font-size:inherit;line-height:inherit;'],
].reduce((current, [pattern, style]) => current.replace(pattern, (_, parent, paragraph) =>
	parent + appendInlineStyle(paragraph, /<p\b[^>]*>/i, style)), html);

// An image paragraph only tightens its bottom margin when a caption follows it. Without one,
// the next block would otherwise sit 6px under the photograph. The caption block is still
// class-marked here; classes are stripped last.
const spaceImageParagraphs = (html, { isEnglish }) => html.replace(/(<p\b[^>]*>)(\s*<img\b[^>]*>\s*)(<\/p>)/gi, (paragraph, opening, image, closing, offset, whole) => {
	const captioned = /^\s*<[a-z][\w-]*\b[^>]*\bclass="[^"]*\bessay-image-caption\b/i.test(whole.slice(offset + paragraph.length));
	const margin = captioned ? 'margin:25px 0 6px;' : `margin:25px 0 ${isEnglish ? '20px' : '25px'};`;
	return appendInlineStyle(opening, /<p\b[^>]*>/i, `${margin}font-size:0;line-height:0;`) + image + closing;
});

// WeChat's article shell defines its own default text size. Put the final computed typography
// on an inline text carrier inside every textual paragraph so the shell cannot replace it.
const carryTextStyle = (html, { typography }) => html.replace(/(<p\b[^>]*>)([\s\S]*?)(<\/p>)/gi, (paragraph, opening, content, closing) => {
	if (/^\s*<img\b[^>]*>\s*$/i.test(content) || /\saria-hidden="true"/i.test(opening)) return paragraph;
	const textStyle = [
		'display:inline',
		'width:auto',
		'max-width:100%',
		'margin:0',
		'padding:0',
		'border:0',
		'background:transparent',
		'box-sizing:border-box',
		`color:${lastStyleValue(opening, 'color', 'rgb(54,54,54)')}`,
		`font-family:${lastStyleValue(opening, 'font-family', BODY_FONT)}`,
		`font-size:${lastStyleValue(opening, 'font-size', '14px')}`,
		`font-style:${lastStyleValue(opening, 'font-style', 'normal')}`,
		`font-weight:${lastStyleValue(opening, 'font-weight', '400')}`,
		`letter-spacing:${lastStyleValue(opening, 'letter-spacing', typography.letterSpacing)}`,
		`line-height:${lastStyleValue(opening, 'line-height', typography.lineHeight)}`,
		'overflow-wrap:break-word',
		`text-align:${lastStyleValue(opening, 'text-align', typography.textAlign)}`,
		'text-decoration:none',
		'text-size-adjust:100%',
		'vertical-align:baseline',
		'white-space:normal',
		'word-break:normal',
	].join(';');
	return `${opening}<span style="${textStyle};">${content}</span>${closing}`;
});

// WeChat turns whitespace-only nodes directly inside ul/ol into empty list items. Remove only
// structural whitespace around li elements; preserve authored whitespace inside each item.
const compactLists = (html) => html.replace(/<(ul|ol)\b[^>]*>[\s\S]*?<\/\1>/gi, (list) => list
	.replace(/(<(?:ul|ol)\b[^>]*>)\s+(<li\b)/i, '$1$2')
	.replace(/(<\/li>)\s+(<li\b)/gi, '$1$2')
	.replace(/(<\/li>)\s+(<\/(?:ul|ol)>)/i, '$1$2'));

/**
 * Adapt a rendered HTML fragment into the conservative HTML accepted by the WeChat Official
 * Account editor.
 *
 * This is the whole port. The module takes HTML and returns HTML: it never renders Markdown, and
 * it knows nothing about files, images, credentials, or HTTP. Rendering Markdown belongs to the
 * host application that owns the Markdown dialect; uploading belongs to the publishing service.
 *
 * The input is expected to carry the block class vocabulary documented in README.md
 * (`essay-poem`, `essay-lead`, `essay-image-caption`, ...). Those class names are the contract
 * between a host application and this converter.
 */
export class WechatPublisher {
	toWechatHtml(renderedHtml, { lang = 'zh' } = {}) {
		const preset = createPreset(lang);
		// The publishing format owns all presentation. Remove inherited/browser-authored styles first
		// so a trailing declaration such as font-size:16px cannot override the WeChat baseline.
		let html = renderedHtml.replace(/\sstyle=(?:"[^"]*"|'[^']*')/gi, '');
		// The figure only exists so the website can size a caption to its photograph. WeChat stacks
		// blocks in one column, so unwrap it and keep the image paragraph and caption as siblings.
		html = html.replace(/<figure class="essay-figure">([\s\S]*?)<\/figure>/gi, '$1');
		html = convertBlocks(html, preset);
		html = styleElements(html, preset);
		html = isolateNestedParagraphs(html, preset);
		html = spaceImageParagraphs(html, preset);
		html = carryTextStyle(html, preset);
		html = compactLists(html);
		// The API fragment is inline-only; classes and generated heading ids are website details.
		html = html.replace(/\s(?:class|id)="[^"]*"/gi, '');
		return `<section style="display:block;width:auto;max-width:none;margin:0;padding:0;border:0;background:transparent;box-sizing:border-box;${preset.bodyTextStyle}overflow-wrap:break-word;text-align:${preset.typography.textAlign};text-decoration:none;word-break:normal;">${html}</section>`;
	}
}

export const wechatPublisher = new WechatPublisher();
