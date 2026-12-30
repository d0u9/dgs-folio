// The guide for the owner of a site in README.md, as the tests read it. Used by tests only.
import { readSource } from './source-rules.mjs';

const between = (source, start, end) => {
	const [, after] = source.split(`\n${start}`);
	if (!after?.includes(`\n${end}`)) throw new Error(`README.md has no "${start}" before "${end}"`);
	return after.split(`\n${end}`)[0];
};

/** What the owner of a site reads: nothing in it is about developing the framework. */
export const siteGuide = () => between(readSource('README.md'), '## Build your own site', '## Working on the framework');

/** The commands that create a site, exactly as the guide gives them. */
export const createCommands = () => siteGuide().match(/^```sh\n(.*?)^```/ms)[1];
