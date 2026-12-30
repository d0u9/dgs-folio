const hunkPattern = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/;

// The run of lines starting with `marker` at `start`, without the marker. Inside a hunk the first
// character alone says what a line is: `----` is a deleted `---`, never a file header.
const takeRun = (lines, start, marker) => {
	let end = start;
	while (end < lines.length && lines[end].startsWith(marker)) end += 1;
	return lines.slice(start, end).map((line) => line.slice(1));
};

// Deleted and added lines side by side; the shorter side is filled with placeholders.
const pairChanges = (deleted, added, oldLine, newLine) => Array.from({ length: Math.max(deleted.length, added.length) }, (_, index) => ({
	left: index < deleted.length ? { number: oldLine + index, text: deleted[index], change: 'delete' } : { change: 'placeholder' },
	right: index < added.length ? { number: newLine + index, text: added[index], change: 'add' } : { change: 'placeholder' },
}));

// Reads the rows of the hunk whose header is at `start - 1`, and where the next one begins.
const readRows = (lines, start, oldStart, newStart) => {
	const rows = [];
	let index = start;
	let oldLine = oldStart;
	let newLine = newStart;
	while (index < lines.length && !lines[index].startsWith('@@')) {
		if (lines[index].startsWith(' ')) {
			const text = lines[index].slice(1);
			rows.push({ left: { number: oldLine++, text }, right: { number: newLine++, text } });
			index += 1;
			continue;
		}
		const deleted = takeRun(lines, index, '-');
		const added = takeRun(lines, index + deleted.length, '+');
		// One at a time: a call cannot take a hundred thousand arguments.
		for (const row of pairChanges(deleted, added, oldLine, newLine)) rows.push(row);
		oldLine += deleted.length;
		newLine += added.length;
		// Anything else, such as `\ No newline at end of file`, is stepped over.
		index += deleted.length + added.length || 1;
	}
	return { rows, next: index };
};

/** The hunks of a one-file unified diff, each with its rows for a side-by-side view. */
export const parseDiff = (patch) => {
	const lines = patch.split('\n');
	const hunks = [];
	let index = 0;
	while (index < lines.length) {
		const header = lines[index].match(hunkPattern);
		index += 1;
		if (!header) continue;
		const [oldLine, newLine] = [Number(header[1]), Number(header[2])];
		const { rows, next } = readRows(lines, index, oldLine, newLine);
		hunks.push({ oldLine, newLine, title: header[3].trim(), rows });
		index = next;
	}
	return hunks;
};
