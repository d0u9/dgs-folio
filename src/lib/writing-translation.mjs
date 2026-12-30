const requireFields = (module, file) => {
	if (!module) throw new Error(`Missing Writing translation: ${file}`);
	if (!module.frontmatter?.title || !module.frontmatter?.description) {
		throw new Error(`Writing translation must define title and description: ${file}`);
	}
	const missing = ['date', 'createdAt', 'link'].filter((field) => !Object.hasOwn(module.frontmatter, field));
	if (missing.length > 0) {
		throw new Error(`Writing translation must state ${missing.join(', ')} (use "none" to inherit): ${file}`);
	}
};

// `none` in a language file means "inherit the bundle's value".
const unlessNone = (value) => (value === 'none' || value == null ? undefined : value);

const readTimestamp = (field, raw, file) => {
	const value = unlessNone(raw);
	if (value !== undefined && Number.isNaN(new Date(value).getTime())) {
		throw new Error(`Writing translation ${field} must be "none" or a valid ISO 8601 timestamp: ${file}`);
	}
	return value;
};

const readLink = (raw, file) => {
	const link = unlessNone(raw);
	if (link !== undefined && !['http:', 'https:'].includes(URL.parse(link)?.protocol)) {
		throw new Error(`Writing translation link must be "none" or a complete HTTP(S) URL: ${file}`);
	}
	return link;
};

// A language version may carry its own cover — a different frame for the Chinese page than the
// English one. It is written the way body images are, relative to the language file, and has to
// resolve to a real file in the bundle so a typo fails the build instead of shipping no cover.
const readCover = (raw, findImage, file) => {
	const declared = String(unlessNone(raw) ?? '').trim();
	if (!declared) return undefined;
	const cover = findImage(declared.replace(/^\.\//, ''));
	if (!cover) throw new Error(`Writing translation cover was not found in the bundle: ${file} declares ${declared}`);
	return cover;
};

/**
 * One language version of a Writing bundle, with what it leaves as `none` taken from `shared`, the
 * bundle's index.md. `file` names it in messages; `findImage` looks up a bundle-relative path.
 */
export const resolveTranslation = ({ file, module, shared, findImage }) => {
	requireFields(module, file);
	const { frontmatter } = module;
	const date = readTimestamp('date', frontmatter.date, file);
	const link = readLink(frontmatter.link, file);
	const createdAt = readTimestamp('createdAt', frontmatter.createdAt, file) ?? shared.createdAt;
	const cover = readCover(frontmatter.cover, findImage, file);
	if (!date && !createdAt) {
		throw new Error(`Writing translation must define date or inherit a createdAt value: ${file}`);
	}
	return {
		...module,
		frontmatter: {
			...frontmatter,
			date: date ?? createdAt,
			link: link ?? shared.link,
			createdAt,
			cover,
			author: (String(unlessNone(frontmatter.author) ?? '').trim() || undefined) ?? shared.author,
			// An unknown value is treated as no note rather than a build error: provenance is authored by
			// hand and a typo should not take the site down over a line of metadata.
			provenance: String(frontmatter.provenance ?? '').trim() || 'original',
		},
	};
};
