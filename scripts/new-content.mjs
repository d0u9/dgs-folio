// Creates a Writing or Journal bundle: `new-content.mjs <type> <command> [arguments]`, where
// <command> is the name to show in the help. scripts/new-journal and scripts/new-writing run it.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { FileStore } from '../src/lib/file-store.mjs';
import { parseJsonc } from '../src/lib/jsonc.mjs';
import { newBundle } from '../src/lib/new-bundle.mjs';
import { timeAt, timeFromClock } from '../src/lib/zoned-time.mjs';
import { text } from './locale.mjs';
import { print, printFailure } from './output.mjs';

// The site, which is where its author runs the command.
const root = process.cwd();
const configFile = 'content/site.config.jsonc';

const writingSteps = ({ layout }) => text('new-writing-steps', {
	layout,
	photoessay: layout === 'photoessay' ? `${text('new-writing-photoessay')}\n\n` : '',
});

const readClock = (timestamp, pattern, message) => {
	const match = timestamp.match(pattern);
	if (!match) throw new Error(message);
	const { year, ...rest } = match.groups;
	return { year: year.length === 2 ? `20${year}` : year, ...rest };
};

const readJournalArguments = ([timestamp]) => ({
	clock: timestamp && readClock(timestamp, /^(?<year>\d{2})(?<month>\d{2})(?<day>\d{2})-(?<hour>\d{2})(?<minute>\d{2})$/, text('new.badJournalTimestamp')),
});

const readWritingArguments = ([name, timestamp, givenLayout]) => {
	const layout = givenLayout || 'classic';
	if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) throw new Error(text('new.badSlug'));
	const clock = timestamp && readClock(timestamp, /^(?<year>\d{2}|\d{4})(?<month>\d{2})(?<day>\d{2})-(?<hour>\d{2}):?(?<minute>\d{2})$/, text('new.badWritingTimestamp'));
	if (!['classic', 'photoessay'].includes(layout)) throw new Error(text('new.badLayout'));
	return { name, clock, layout };
};

const kinds = {
	journal: { label: 'Journal', counts: [0, 1], help: 'new-journal-help', steps: () => text('new-journal-steps'), read: readJournalArguments },
	writing: { label: 'Writing', counts: [1, 2, 3], help: 'new-writing-help', steps: writingSteps, read: readWritingArguments },
};

const readTimeZone = async () => {
	const timeZone = parseJsonc(await readFile(path.join(root, configFile), 'utf8'), configFile)?.site?.timezone;
	if (!timeZone) throw new Error(text('new.noTimeZone', { file: configFile }));
	return timeZone;
};

const readTime = (timeZone, clock) => {
	if (!clock) return { ...timeAt(timeZone), second: '00' };
	const time = timeFromClock(timeZone, clock);
	const { year, month, day, hour, minute } = clock;
	if (!time) throw new Error(text('new.noOffset', { year, month, day, hour, minute, timeZone }));
	return time;
};

const create = async (type, values) => {
	const { label, read, steps } = kinds[type];
	const { clock, name, layout } = read(values);
	const timeZone = await readTimeZone();
	const time = readTime(timeZone, clock);
	const { id, files } = await newBundle(root, type, { time, name, layout });
	const relative = path.join('content', type, id);
	const destination = path.join(root, relative);
	if (existsSync(destination)) throw new Error(text('new.exists', { destination }));
	await new FileStore(root, ['content']).createBundle(relative, files);
	print(text('new.created', { label, destination, timeZone, offset: time.offset, steps: steps({ layout }) }));
};

const [type, command, ...values] = process.argv.slice(2);
const { counts, help } = kinds[type];
if (['-h', '--help', 'help'].includes(values[0])) print(text(help, { command }));
else if (!counts.includes(values.length)) printFailure(text(help, { command }));
else await create(type, values).catch((error) => printFailure(text('error', { message: error.message })));
