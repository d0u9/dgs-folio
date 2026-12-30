// How a changed file differs: a text line by line, an image side by side.
import { parseDiff } from '../diff.js';
import { el, emptyRow } from './elements.js';
import { sizeLabel } from './photo-size.js';
import { endpoint, request, text } from './server.js';

// Building this many rows takes a few seconds; far beyond it the page would look frozen.
const maxRows = 50_000;

const columnsOf = (area) => (area === 'staged' ? [text('diff.head'), text('diff.index')] : [text('diff.index'), text('diff.worktree')]);
const heading = (area) => el('div', { className: 'diff-columns' }, columnsOf(area).map((textContent) => el('span', { textContent })));

const cell = (side, { number, text: line, change }) => el('div', { className: `diff-cell diff-${side} ${change ? `diff-${change}` : ''}` },
	el('span', { className: 'diff-number', textContent: number ?? '' }),
	el('span', { className: 'diff-marker', textContent: change === 'add' ? '+' : change === 'delete' ? '−' : '', 'aria-hidden': 'true' }),
	el('span', { className: 'diff-code', textContent: line || ' ' }),
);

const imagePane = ({ file }, area, side, available, bytes) => {
	if (!available) return el('div', { className: `image-diff-pane image-${side}` }, el('span', { className: 'image-missing', textContent: text('diff.noImage') }));
	const image = el('img', { src: endpoint(`/api/git/image?file=${encodeURIComponent(file)}&area=${area}&side=${side}`), alt: `${file} · ${columnsOf(area)[side === 'left' ? 0 : 1]}` });
	const caption = el('span', { className: 'image-diff-size' });
	sizeLabel(caption, image, bytes);
	return el('div', { className: `image-diff-pane image-${side}` }, el('div', { className: 'image-diff-figure' }, image, caption));
};

export class DiffView {
	#filename = document.querySelector('#diff-filename');
	#summary = document.querySelector('#diff-summary');
	#view = document.querySelector('#diff-view');
	#file;
	#area;

	get file() { return this.#file; }

	/** Where the open file is listed: `changes` or `staged`. */
	get area() { return this.#area; }

	isShowing(file, area) { return this.#file === file && this.#area === area; }

	/** Opens a file. `full` shows the unchanged parts too. */
	async show(file, area, full = false) {
		this.#file = file;
		this.#area = area;
		this.#filename.textContent = file;
		this.#summary.textContent = text('diff.reading');
		try {
			const result = await request(`/api/git/diff?file=${encodeURIComponent(file)}&area=${area}&full=${full}`);
			this.#summary.textContent = area === 'staged' ? text('diff.stagedSummary') : text('diff.changesSummary');
			if (result.kind === 'image') this.#showImage(result, area);
			else this.#showText(result, area, full);
		} catch (error) {
			this.#summary.textContent = error.message;
			this.#view.replaceChildren(emptyRow(text('diff.failed')));
		}
	}

	close() {
		this.#file = undefined;
		this.#area = undefined;
		this.#filename.textContent = text('diff.choose');
		this.#summary.textContent = '';
		this.#view.replaceChildren(emptyRow(text('diff.none')));
	}

	#showText({ patch, notice }, area, full) {
		const hunks = parseDiff(patch);
		const rowCount = hunks.reduce((total, { rows }) => total + rows.length, 0);
		if (rowCount > maxRows) this.#view.replaceChildren(emptyRow(text('diff-too-long', { rows: rowCount })));
		else if (!hunks.length) this.#view.replaceChildren(emptyRow(notice ? text(notice.code, notice.values) : patch || text('diff.noText')));
		else this.#view.replaceChildren(heading(area), ...hunks.flatMap((hunk) => this.#hunkRows(hunk, full)));
	}

	#hunkRows({ oldLine, newLine, title, rows }, full) {
		return [
			el('div', { className: 'diff-hunk-row' },
				el('span', { textContent: `… ${title || text('diff.lines', { oldLine, newLine })} …` }),
				full ? null : el('button', { type: 'button', textContent: text('diff.expand'), onclick: () => this.show(this.#file, this.#area, true) })),
			...rows.map(({ left, right }) => el('div', { className: 'diff-row' }, cell('left', left), cell('right', right))),
		];
	}

	#showImage(result, area) {
		this.#view.replaceChildren(heading(area), el('div', { className: 'image-diff' },
			imagePane(result, area, 'left', result.left, result.leftSize),
			imagePane(result, area, 'right', result.right, result.rightSize)));
	}
}
