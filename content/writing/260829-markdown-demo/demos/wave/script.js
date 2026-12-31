import { wavePath } from './wave.js';

// The address says in which language the text around the example is. Opened on its own, it is in English.
const texts = {
	en: {
		title: 'Wave', picture: 'The wave', height: 'Height', frequency: 'Frequency', show: 'Show the formula', hide: 'Hide the formula',
		explanation: 'A is the height and f is the number of waves across the picture. Both follow the sliders.',
	},
	zh: {
		title: '波形', picture: '波形', height: '高度', frequency: '频率', show: '显示公式', hide: '隐藏公式',
		explanation: 'A 是高度，f 是画面中波的个数。两者都随滑块变化。',
	},
};
const lang = new URLSearchParams(location.search).get('lang') === 'zh' ? 'zh' : 'en';
const text = texts[lang];

const byId = (id) => document.getElementById(id);
const draw = () => {
	const [amplitude, frequency] = [byId('amplitude').valueAsNumber, byId('frequency').valueAsNumber];
	byId('wave').setAttribute('d', wavePath(amplitude, frequency));
	byId('equation').textContent = `y = ${amplitude} · sin(2π · ${frequency} · x)`;
};
for (const id of ['amplitude', 'frequency']) byId(id).addEventListener('input', draw);
byId('toggle').addEventListener('click', () => {
	const open = byId('formula').toggleAttribute('hidden') === false;
	byId('toggle').setAttribute('aria-expanded', String(open));
	byId('toggle').textContent = open ? text.hide : text.show;
});
document.documentElement.lang = lang;
document.title = text.title;
byId('picture').setAttribute('aria-label', text.picture);
byId('toggle').textContent = text.show;
for (const node of document.querySelectorAll('[data-text]')) node.textContent = text[node.dataset.text];
draw();

// Keeps the frame as high as the example. A scroll bar in the first moment would leave an empty strip.
if (window.parent !== window && 'requestResize' in window) {
	document.documentElement.style.overflowY = 'hidden';
	new ResizeObserver(() => window.requestResize()).observe(document.body);
}
