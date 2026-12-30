// A setting in the form of a bundle: its name, its explanation, its control and the way back to its default.
import { timeAt, timeFromClock } from '../lib/zoned-time.mjs';
import { capturedAtPattern, normalizeDateParts, parseDateParts } from './date-parts.js';
import { el } from './elements.js';
import { text } from './server.js';

export const warning = (message) => el('p', { className: 'warn', textContent: message });
/** A warning that is shown once there is something to say. */
export const quietWarning = () => el('p', { className: 'warn', hidden: true });
export const say = (warn, message) => { warn.hidden = !message; warn.textContent = message ?? ''; };

// Help follows Config's progressive-disclosure pattern: hover or focus shows an overlay, so a
// long explanation never pushes the controls below it and keyboard users get the same content.
export const field = (label, hint, ...controls) => {
	const helpId = `index-field-help-${crypto.randomUUID()}`;
	const helpButton = el('button', { type: 'button', className: 'hint-toggle', textContent: '?', title: text('help.about', { label }) });
	helpButton.setAttribute('aria-label', text('help.about', { label }));
	helpButton.setAttribute('aria-describedby', helpId);
	const help = el('span', { className: 'index-help' }, helpButton, el('span', { id: helpId, className: 'index-help-tooltip', role: 'tooltip', textContent: hint }));
	const title = el('div', { className: 'index-field-title' }, el('strong', { textContent: label }), help);
	return el('div', { className: 'index-field' }, el('div', { className: 'index-field-head' }, title, el('div', { className: 'index-field-actions' })), ...controls);
};

const partFields = [['year', 4], ['month', 2], ['day', 2], ['hour', 2], ['minute', 2], ['second', 2]].map(([key, length]) => [key, text(`date.${key}`), length]);

// The site's UTC offset on a date, or today's while the parts do not make up a date yet.
const siteOffset = (timeZone, parts) => (timeZone ? (timeFromClock(timeZone, parts) ?? timeAt(timeZone)).offset : '');
const fallbackFor = (timeZone, draft) => {
	const start = { year: String(new Date().getFullYear()), month: '1', day: '1', hour: '0', minute: '0', second: '0' };
	const typed = Object.fromEntries(Object.entries(draft).filter(([, value]) => value));
	return { ...start, offset: siteOffset(timeZone, { ...start, ...typed }) };
};

/**
 * One timestamp, one box per part. `date` and `createdAt` are the same kind of value, in index.md
 * and in a language file alike, so they are all edited the same way. An optional timestamp is
 * cleared by emptying every box, which reads as "inherit" rather than as midnight: `commit(null)`.
 */
export const dateControls = ({ raw, timeZone, optional = false, commit }) => {
	const parts = parseDateParts(raw);
	const readable = Boolean(raw) && capturedAtPattern.test(raw);
	const inputs = new Map(partFields.map(([key, , maxLength]) => [key, el('input', { type: 'text', value: parts[key], maxLength, inputMode: 'numeric' })]));
	const offset = el('input', { type: 'text', value: parts.offset, maxLength: 6, placeholder: siteOffset(timeZone, parts) });
	const grid = el('div', { className: 'index-datetime' },
		partFields.map(([key, label]) => el('label', {}, label, inputs.get(key))),
		el('label', { className: 'wide' }, text('date.offset'), offset));
	inputs.set('offset', offset);
	const error = quietWarning();
	const change = () => {
		const draft = Object.fromEntries([...inputs].map(([key, input]) => [key, input.value.trim()]));
		if (optional && Object.values(draft).every((value) => !value)) {
			error.hidden = true;
			return commit(null);
		}
		const fallback = readable ? parts : fallbackFor(timeZone, draft);
		offset.placeholder = fallback.offset;
		const normalized = normalizeDateParts(draft, fallback);
		say(error, normalized.error);
		if (!normalized.error) commit(normalized.capturedAt);
	};
	for (const input of inputs.values()) input.addEventListener('change', change);
	return [grid, error, readable || !raw ? null : warning(text('field.unparsed', { value: raw }))];
};
