import { formatDate } from './date-format.mjs';
import type { Language } from './locale.mjs';
import siteConfig from './site-config';

export const siteTimeZone = siteConfig.site.timezone;

export const formatContentDate = (date: Date, lang: Language, mode: 'date' | 'date-time' = 'date') => formatDate(date, lang, { mode, timeZone: siteTimeZone });

export const getContentYear = (date: Date) => Number(new Intl.DateTimeFormat('en', {
	timeZone: siteTimeZone,
	year: 'numeric',
}).format(date));
