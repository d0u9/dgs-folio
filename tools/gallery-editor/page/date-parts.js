// A date with its offset, as the seven boxes of a form hold it: one part to a box.
import { text } from './server.js';

const emptyDateParts = () => ({ year: '', month: '', day: '', hour: '', minute: '', second: '', offset: '' });
export const capturedAtPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{1,2}(?::\d{2})?)$/;
export const parseDateParts = (value) => {
	const match = String(value ?? '').match(capturedAtPattern);
	return match
		? { year: match[1], month: match[2], day: match[3], hour: match[4], minute: match[5], second: match[6] ?? '00', offset: match[7] }
		: emptyDateParts();
};

/** Whether nothing was typed into any of the boxes, so that there is no date. */
export const isBlankDate = (parts) => Object.values(parts).every((part) => !part);

const datePartKeys = ['year', 'month', 'day', 'hour', 'minute', 'second', 'offset'];

/** The parts in full, with `defaults` for the empty ones, and the date they make; or the `error` in them. */
export const normalizeDateParts = (parts, defaults) => {
	const values = Object.fromEntries(datePartKeys.map((key) => [key, String(parts?.[key] ?? '').trim() || defaults[key]]));
	if (!/^\d{4}$/.test(values.year)) return { error: text('date.yearDigits') };
	for (const key of ['month', 'day', 'hour', 'minute', 'second']) {
		if (!/^\d{1,2}$/.test(values[key])) return { error: text('date.partDigits', { part: text(`date.${key}`) }) };
		values[key] = values[key].padStart(2, '0');
	}
	if (values.offset !== 'Z') {
		const offset = values.offset.match(/^([+-])(\d{1,2})(?::(\d{1,2}))?$/);
		if (!offset) return { error: text('date.offsetFormat') };
		values.offset = `${offset[1]}${offset[2].padStart(2, '0')}:${(offset[3] ?? '00').padStart(2, '0')}`;
	}
	return { values, capturedAt: `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}:${values.second}${values.offset}` };
};
