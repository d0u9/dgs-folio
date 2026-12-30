// The lists of changed and staged files, grouped by directory, with the buttons that act on them.
import { el, emptyRow } from './elements.js';
import { text } from './server.js';

// Files at the root of the repository are grouped under no directory at all.
export const rootDirectory = '';
export const directoryName = (directory) => directory || text('git.rootDirectory');

/** Asks `question` first when there is one. The button works again when `run` says it failed. */
const actionButton = ({ className, sign, title, label = title, question, run }) => {
	const button = el('button', { type: 'button', className: `stage-action ${className}`.trim(), textContent: sign, title, ariaLabel: label });
	button.addEventListener('click', async (event) => {
		event.stopPropagation();
		if (question && !confirm(question)) return;
		button.disabled = true;
		if (!await run()) button.disabled = false;
	});
	return button;
};

const stageButton = (file, area, actions) => {
	const staged = area === 'staged';
	return actionButton({
		className: '',
		sign: staged ? '−' : '+',
		title: staged ? text('git.unstage') : text('git.stageFile'),
		label: staged ? text('git.unstageNamed', { path: file.path }) : text('git.stageNamed', { path: file.path }),
		run: () => actions.moveFile(file, area),
	});
};
const discardButton = (file, actions) => {
	const untracked = file.code === 'U';
	return actionButton({
		className: 'discard-action',
		sign: '↺',
		title: untracked ? text('git.deleteUntracked') : text('git.discardFile'),
		label: text('git.discardNamed', { path: file.path }),
		question: untracked ? text('git.confirmDeleteUntracked', { path: file.path }) : text('git.confirmDiscard', { path: file.path }),
		run: () => actions.discardFile(file),
	});
};
const stageDirectoryButton = (directory, entries, area, actions) => {
	const staged = area === 'staged';
	return actionButton({
		className: 'directory-action',
		sign: staged ? '−' : '+',
		title: text(staged ? 'git.unstageDirectory' : 'git.stageDirectory', { directory: directoryName(directory) }),
		run: () => actions.moveDirectory(directory, entries, area),
	});
};
const discardDirectoryButton = (directory, entries, actions) => actionButton({
	className: 'discard-action directory-action',
	sign: '↺',
	title: text('git.discardDirectory', { directory }),
	question: text('git.confirmDiscardDirectory', { directory, count: entries.length }),
	run: () => actions.discardDirectory(directory),
});

const fileRow = (file, area, directory, actions) => {
	const filename = directory !== rootDirectory && file.path.startsWith(`${directory}/`) ? file.path.slice(directory.length + 1) : file.path;
	const row = el('div', { tabIndex: 0, className: 'source-file' },
		el('span', { className: 'status-code', textContent: file.code }),
		el('span', { className: 'file-path', textContent: filename, title: file.path }),
		el('span', { className: 'file-state', textContent: text(area === 'staged' ? 'git.isStaged' : file.code === 'U' ? 'git.isUntracked' : 'git.isModified') }),
		area === 'changes' ? discardButton(file, actions) : null,
		stageButton(file, area, actions));
	row.setAttribute('role', 'button');
	Object.assign(row.dataset, { file: file.path, area });
	row.addEventListener('click', () => actions.open(file.path, area));
	row.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); actions.open(file.path, area); } });
	return row;
};

const directorySection = (directory, entries, area, actions) => el('section', { className: 'source-directory' },
	el('header', { title: directoryName(directory) },
		el('span', { className: 'directory-name', textContent: directoryName(directory) }),
		el('span', { className: 'directory-count', textContent: entries.length }),
		area === 'changes' && directory !== rootDirectory ? discardDirectoryButton(directory, entries, actions) : null,
		stageDirectoryButton(directory, entries, area, actions)),
	el('div', { className: 'directory-files' }, entries.map((file) => fileRow(file, area, directory, actions))),
);

const groupByDirectory = (files) => {
	const byName = (left, right) => left.localeCompare(right, 'zh-CN', { numeric: true });
	const directories = Map.groupBy(files, (file) => {
		const parts = file.path.split('/').slice(0, -1);
		// Content entries are the useful review unit. Keep nested assets such as
		// `images/` in their article group instead of creating another tiny group.
		const directoryParts = parts[0] === 'src' && parts[1] === 'content' && parts.length > 4 ? parts.slice(0, 4) : parts;
		return directoryParts.join('/') || rootDirectory;
	});
	return [...directories]
		.sort(([left], [right]) => byName(directoryName(left), directoryName(right)))
		.map(([directory, entries]) => [directory, entries.sort((left, right) => byName(left.path, right.path))]);
};

/** Shows the files of an area. `actions` holds what a row and its buttons do. */
export const renderChanges = (list, files, area, actions) => {
	if (!files.length) list.replaceChildren(emptyRow(area === 'staged' ? text('git.nothingStaged') : text('git.nothingChanged')));
	else list.replaceChildren(...groupByDirectory(files).map(([directory, entries]) => directorySection(directory, entries, area, actions)));
};
