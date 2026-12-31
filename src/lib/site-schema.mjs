// What content/site.config.jsonc may say: every setting, its kind, and what is wrong with a file that says
// something else. The website, the build, the commands and the Editor's server ask here.
// Runs under Node only: a browser cannot load the schema library.
import { z } from 'astro/zod';
import { homeLayoutNames, homeLayouts, resolveHomepage } from './homepage.mjs';
import { parseJsonc } from './jsonc.mjs';
import { resolveNavigation, validPublish } from './navigation.mjs';
import { notedProvenances } from './provenance.mjs';
import { isTimeZone } from './zoned-time.mjs';

export const siteConfigFile = 'content/site.config.jsonc';
// Goes up when a file that was right would be refused or read differently.
const schemaVersion = 2;

// A check names what is wrong by a code of `sentences`; the kinds that name none get theirs from `codeOf`.
const text = z.string();
const filled = text.min(1, 'setting-empty');
const count = z.int('setting-not-count').min(1, 'setting-not-count');
const localized = z.strictObject({ en: text, zh: text }).partial();

// The settings a home page declares for itself, by the kinds it can name.
const kinds = { count };
/** @template {object} T @template U @param {T} record @param {(value: T[keyof T]) => U} change @returns {{ [Key in keyof T]: U }} */
const mapValues = (record, change) => Object.fromEntries(Object.entries(record).map(([key, value]) => [key, change(value)]));
const homeSettings = mapValues(homeLayouts, ({ settings }) => z.strictObject(mapValues(settings, (kind) => kinds[kind])).partial().optional());

const site = z.strictObject({
	name: filled,
	/** The name as the header prints it, in one part or two. */
	wordmark: z.array(filled).refine(({ length }) => length === 1 || length === 2, 'setting-bad-wordmark').optional(),
	/** The photographer's own name, for structured data. Defaults to the wordmark's first half. */
	author: text.optional(),
	url: text.refine((value) => URL.canParse(value), 'setting-bad-url'),
	description: text,
	timezone: text.refine(isTimeZone, 'setting-bad-timezone'),
});

const analyticsProvider = z.strictObject({
	/** Off when false. Absent means on, so a hand-written entry works without the switch. */
	enabled: z.boolean().optional(),
	provider: z.enum(['google', 'baidu', 'cnzz', 'plausible', 'umami', 'cloudflare', 'custom']),
	/** The account identifier: GA4 measurement id, Baidu Tongji id, CNZZ id, Plausible domain, Umami
	 * website id, or Cloudflare beacon token. Unused by 'custom'. */
	siteId: text.optional(),
	/** Replaces the script address: a self-hosted origin, the host a service assigns an account, or
	 * the whole URL for 'custom'. */
	scriptUrl: text.optional(),
	/** Extra attributes for a 'custom' script tag, such as the service's own data-* fields. */
	attributes: z.record(z.string(), text).optional(),
});

const contact = z.strictObject({
	label: text,
	icon: text.optional(),
	hidden: z.boolean().optional(),
	text,
	href: text.optional(),
});

const schema = z.strictObject({
	schemaVersion: z.literal(schemaVersion),
	/** The sections with pages, in the order of the menu; all of them when absent. */
	publish: z.custom(validPublish, 'invalid-publish').optional(),
	site,
	/** Third-party analytics. Without it, or with an empty list, the site loads no measurement script. */
	analytics: z.strictObject({
		providers: z.array(analyticsProvider).optional(),
		/** Count local page views too, which is only ever useful for testing a tag itself. */
		enabledInDev: z.boolean().optional(),
	}).optional(),
	contact: z.strictObject({ email: text.optional(), contacts: z.array(contact).optional() }).optional(),
	/** `description` is the meta description of the page, here and in `sections`. */
	homepage: z.strictObject({
		layout: z.enum(homeLayoutNames).optional(),
		description: localized.optional(),
		...homeSettings,
	}).optional(),
	/** What belongs to one section, whichever home page the site has. */
	sections: z.strictObject({
		/** `featured` is the public name of the Collection that stands for the section on the home page. */
		collection: z.strictObject({ description: localized, featured: filled }).partial(),
		writing: z.strictObject({
			description: localized,
			archiveDescription: localized,
			/** Which provenance values earn a note on the article page. A value absent from the map is not
			 * shown. Without the map every value is. */
			showProvenance: z.strictObject(Object.fromEntries(notedProvenances.map((value) => [value, z.boolean()]))).partial(),
		}).partial(),
		/** `recentEntries` is how many entries the Journal page lists; all of them when absent. */
		journal: z.strictObject({ description: localized, recentEntries: count }).partial(),
	}).partial().optional(),
}).superRefine((config, context) => {
	const { index } = resolveHomepage(config.homepage);
	if (index && !resolveNavigation(config).publishes(index)) {
		context.addIssue({ code: 'custom', message: 'home-needs-section', path: ['publish'], params: { choices: [index] } });
	}
});

/** @typedef {z.infer<typeof schema> & { publish?: import('./navigation.mjs').Section[] }} SiteConfig */
/** @typedef {z.infer<typeof analyticsProvider>} AnalyticsProvider */

// The build says these after the path of the setting. The Editor has its own words for each code.
const sentences = {
	'setting-unknown': 'is not a setting. Check the spelling, or remove it',
	'setting-missing': 'is missing',
	'setting-empty': 'must not be empty',
	'setting-not-object': 'must be a group of settings in braces',
	'setting-not-array': 'must be a list in square brackets',
	'setting-not-string': 'must be text in quotation marks',
	'setting-not-boolean': 'must be true or false',
	'setting-not-count': 'must be a whole number of at least 1',
	'setting-choice': 'must be one of',
	'setting-bad-wordmark': 'must hold one or two parts',
	'setting-bad-url': 'must be a full address, such as https://example.com',
	'setting-bad-timezone': 'must be an IANA time zone, such as Asia/Tokyo',
	'home-needs-section': 'must hold the section that the chosen home page lists:',
	'setting-version': 'belongs to another version of the framework, and CHANGELOG.md says what to change. This one reads version',
	'invalid-publish': 'must list section names, each at most once',
};
export const siteProblemCodes = Object.freeze(Object.keys(sentences));

const codeOf = (issue) => {
	if (issue.code === 'unrecognized_keys') return 'setting-unknown';
	if (issue.input === undefined) return 'setting-missing';
	if (issue.code === 'invalid_value') return 'setting-choice';
	return `setting-not-${issue.expected === 'record' ? 'object' : issue.expected}`;
};

const problemOf = (code, path, choices = '') => {
	const name = path.join('.') || siteConfigFile;
	return { code, message: `${name} ${sentences[code]}${choices && ` ${choices}`}`, values: { path: name, choices } };
};

/**
 * Everything wrong with a configuration: a code, a sentence for a build error, and the values that a text for
 * the code needs. A misspelled name comes first, because it explains the setting that is missing.
 * @param {unknown} value
 * @returns {{ code: string, message: string, values: { path: string, choices: string } }[]}
 */
export function siteProblems(value) {
	const version = Object(value).schemaVersion;
	// Every setting that moved would be reported too, and hide the reason.
	if (Number.isInteger(version) && version !== schemaVersion) return [problemOf('setting-version', ['schemaVersion'], String(schemaVersion))];
	const issues = schema.safeParse(value, { error: codeOf }).error?.issues ?? [];
	const unknown = issues.filter(({ code }) => code === 'unrecognized_keys');
	return [
		...unknown.flatMap(({ message, path, keys }) => keys.map((key) => problemOf(message, [...path, key]))),
		...issues.filter((issue) => !unknown.includes(issue)).map(({ message, path, values, params }) => problemOf(message, path, (values ?? params?.choices)?.join(', '))),
	];
}

/** The configuration of a site from the text of its file, or an error that names everything wrong with it.
 * @param {string} source @returns {SiteConfig} */
export function parseSiteConfig(source) {
	const config = parseJsonc(source, siteConfigFile);
	const problems = siteProblems(config);
	if (problems.length > 0) {
		throw new Error([`${siteConfigFile} has settings to correct:`, ...problems.map(({ message }) => `- ${message}.`)].join('\n'));
	}
	return config;
}
