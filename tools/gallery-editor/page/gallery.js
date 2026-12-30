// An open gallery as the page edits it: what gallery.jsonc says, and how it differs from the file.
import { capturedAtPattern, isBlankDate, normalizeDateParts } from './date-parts.js';
import { Draft } from './draft.js';
import { text } from './server.js';

// A capturedAt that is set but unreadable. Parsing it to blanks would let a save quietly replace
// it with defaults, so it is reported and left untouched instead.
export const unreadableCapturedAt = (image) => Boolean(String(image.capturedAt ?? '').trim()) && !capturedAtPattern.test(image.capturedAt);

/** What the empty parts of a date become: the day a filename starts with, or the first of this year. */
export const defaultDateParts = (image) => {
	const filenameDate = image.filename.match(/^(\d{4})(\d{2})(\d{2})/);
	return {
		year: filenameDate?.[1] ?? String(new Date().getFullYear()),
		month: filenameDate?.[2] ?? '1',
		day: filenameDate?.[3] ?? '1',
		hour: '0',
		minute: '0',
		second: '0',
		offset: '+0',
	};
};

// Looking at a photograph without a date fills the boxes with nothing, which is not a date.
const hasTypedDate = ({ dateParts }) => Boolean(dateParts) && !isBlankDate(dateParts);

const noWords = () => ({ title: '', description: '', location: '' });

export class Gallery extends Draft {
	#missing;
	#saved;
	#dirty = false;

	/** `data` is the answer of the server. */
	constructor(data) {
		super(data);
		this.#missing = data.missingImages;
		this.#saved = this.#canonical();
	}

	get cover() { return this.data.cover; }
	get source() { return this.data.source; }
	get configPath() { return this.data.configPath; }
	get publicPath() { return this.data.publicPath; }
	/** The images the file names that are not on disk. Saving drops them. */
	get missingImages() { return this.#missing; }
	/** Whether the last `compare` found changes that are not on disk yet. */
	get isDirty() { return this.#dirty; }

	/** Looks whether anything differs from the file, so a field typed back to its original value does not count. */
	compare() {
		this.#dirty = this.#canonical() !== this.#saved;
		return this.#dirty;
	}

	setCover(filename) { this.data.cover = filename; }

	move(from, to) {
		const [image] = this.images.splice(from, 1);
		this.images.splice(to, 0, image);
	}

	add(filename, bytes) {
		this.keepBytes(filename, bytes);
		this.images.push({ filename, hidden: false, capturedAt: '', en: noWords(), zh: noWords() });
	}

	/** Writes the typed parts of every date back as a date. Throws at the first one that makes none. */
	normalizeDates() {
		for (const image of this.images) {
			if (!hasTypedDate(image)) continue;
			const normalized = normalizeDateParts(image.dateParts, defaultDateParts(image));
			if (normalized.error) throw new Error(text('gallery.badDate', { filename: image.filename, reason: normalized.error }));
			image.capturedAt = normalized.capturedAt;
			image.dateParts = normalized.values;
		}
	}

	accept(answer) {
		super.accept(answer);
		this.#missing = [];
		this.#dirty = false;
		this.#saved = this.#canonical();
		this.data.source = answer.source ?? this.data.source;
	}

	// What a save would write right now, so change detection ignores scratch state such as `dateParts`.
	#canonical() {
		return JSON.stringify({
			cover: this.cover,
			images: this.images.map(({ dateParts, ...image }) => {
				if (!hasTypedDate({ dateParts })) return image;
				const normalized = normalizeDateParts(dateParts, defaultDateParts(image));
				return { ...image, capturedAt: normalized.error ? `invalid:${JSON.stringify(dateParts)}` : normalized.capturedAt };
			}),
		});
	}
}
