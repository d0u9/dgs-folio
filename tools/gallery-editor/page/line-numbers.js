// The line numbers beside a text box, one number as high as its wrapped line.
const syncWrappedLineHeights = (editor) => {
	const gutter = editor.parentElement.querySelector('.line-numbers');
	const measurer = editor.parentElement.querySelector('.line-measurer');
	const style = getComputedStyle(editor);
	measurer.style.width = `${editor.clientWidth}px`;
	measurer.style.padding = style.padding;
	measurer.style.font = style.font;
	measurer.style.lineHeight = style.lineHeight;
	measurer.style.letterSpacing = style.letterSpacing;
	measurer.style.tabSize = style.tabSize;
	measurer.replaceChildren(...editor.value.split('\n').map((line) => {
		const row = document.createElement('span');
		row.textContent = line || '\u200b';
		return row;
	}));
	[...gutter.children].forEach((number, index) => {
		number.style.height = `${measurer.children[index].getBoundingClientRect().height}px`;
	});
	gutter.scrollTop = editor.scrollTop;
};
export const updateLineNumbers = (editor) => {
	const gutter = editor.parentElement.querySelector('.line-numbers');
	const count = editor.value.split('\n').length;
	const activeLine = editor.value.slice(0, editor.selectionStart).split('\n').length;
	gutter.replaceChildren(...Array.from({ length: count }, (_, index) => {
		const number = document.createElement('span');
		number.textContent = index + 1;
		number.classList.toggle('is-active', index + 1 === activeLine);
		return number;
	}));
	syncWrappedLineHeights(editor);
};
export const bindLineNumbers = (editor) => {
	const measurer = document.createElement('div');
	measurer.className = 'line-measurer';
	measurer.setAttribute('aria-hidden', 'true');
	editor.parentElement.append(measurer);
	editor.addEventListener('input', () => updateLineNumbers(editor));
	editor.addEventListener('click', () => updateLineNumbers(editor));
	editor.addEventListener('keyup', () => updateLineNumbers(editor));
	editor.addEventListener('select', () => updateLineNumbers(editor));
	editor.addEventListener('scroll', () => { editor.parentElement.querySelector('.line-numbers').scrollTop = editor.scrollTop; });
	new ResizeObserver(() => updateLineNumbers(editor)).observe(editor);
};
