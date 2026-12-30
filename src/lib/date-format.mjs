/**
 * A date as the site writes it, for the page and for the script that shows it again in the time zone
 * of the reader. Both use this, so that a date only ever changes by its zone.
 *
 * @param {Date} date
 * @param {string} lang the language of the page
 * @param {{ mode?: 'date' | 'date-time', timeZone?: string }} [options] without a zone, the reader's own
 */
export const formatDate = (date, lang, { mode = 'date', timeZone } = {}) => {
	// Without a language `Intl` takes the one of the machine, and nobody would notice.
	if (!lang) throw new Error('A date needs the language of its page');
	return new Intl.DateTimeFormat(lang, {
		timeZone,
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		...(mode === 'date-time' ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}),
	}).format(date);
};
