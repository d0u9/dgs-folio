import { wavePath } from './wave.js';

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
	byId('toggle').textContent = open ? 'Hide the formula' : 'Show the formula';
});
draw();

// Keeps the frame as high as the example. A scroll bar in the first moment would leave an empty strip.
if (window.parent !== window && 'requestResize' in window) {
	document.documentElement.style.overflowY = 'hidden';
	new ResizeObserver(() => window.requestResize()).observe(document.body);
}
