// The clock and the UTC offset of a named time zone. The Editor loads this file in the browser too.

/** Whether `timeZone` names a time zone that dates can be written in. */
export const isTimeZone = (timeZone) => {
	if (typeof timeZone !== 'string' || !timeZone) return false;
	try {
		new Intl.DateTimeFormat('en', { timeZone });
		return true;
	} catch (error) {
		if (error instanceof RangeError) return false;
		throw error;
	}
};

const padded = (value) => String(value).padStart(2, '0');

const utcOffset = (timeZone, instant) => new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' })
	.formatToParts(instant).find(({ type }) => type === 'timeZoneName').value.replace('GMT', '') || '+00:00';

const offsetInMinutes = (offset) => {
	const [hours, minutes] = offset.slice(1).split(':').map(Number);
	return (offset.startsWith('-') ? -1 : 1) * (hours * 60 + minutes);
};

/** What the clock shows in `timeZone` at `instant`, as text parts, with the UTC offset in force then. */
export const timeAt = (timeZone, instant = new Date()) => {
	const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
		timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
	}).formatToParts(instant).map(({ type, value }) => [type, value]));
	const { year, month, day, hour, minute, second } = parts;
	return { year, month, day, hour, minute, second, offset: utcOffset(timeZone, instant) };
};

/**
 * The same parts for a time read off the clock in `timeZone`, or `undefined` when no such date or
 * time exists. Starting from the offset of the day before settles the two odd hours of a year: one
 * that occurs twice is taken as its first occurrence, and one that is skipped gets the new offset.
 */
export const timeFromClock = (timeZone, { year, month, day, hour, minute }) => {
	const asUtc = new Date(Date.UTC(year, month - 1, day, hour, minute));
	if (Number.isNaN(asUtc.getTime())) return undefined;
	const wanted = [year, month, day, hour, minute].map(Number).join();
	if ([asUtc.getUTCFullYear(), asUtc.getUTCMonth() + 1, asUtc.getUTCDate(), asUtc.getUTCHours(), asUtc.getUTCMinutes()].join() !== wanted) return undefined;
	const guess = utcOffset(timeZone, new Date(asUtc.getTime() - 24 * 60 * 60_000));
	const offset = utcOffset(timeZone, new Date(asUtc.getTime() - offsetInMinutes(guess) * 60_000));
	return { year: String(year), month: padded(month), day: padded(day), hour: padded(hour), minute: padded(minute), second: '00', offset };
};
