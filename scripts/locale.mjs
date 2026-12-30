// What the commands in this directory say. Short texts are in locales/en/messages.json; a longer one,
// such as the help of a command, is a text file beside it, and its key is the name of the file.
import { readFileSync, readdirSync } from 'node:fs';
import { textsFrom } from '../src/lib/texts.mjs';

const directory = new URL('./locales/en/', import.meta.url);
const read = (file) => readFileSync(new URL(file, directory), 'utf8');

export const messages = {
	...JSON.parse(read('messages.json')),
	...Object.fromEntries(readdirSync(directory)
		.filter((file) => file.endsWith('.txt'))
		.map((file) => [file.slice(0, -'.txt'.length), read(file).replace(/\n$/, '')])),
};
export const text = textsFrom(messages, { tag: 'en', name: 'scripts/locales/en/' });
