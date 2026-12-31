/** Leads with the list of articles. */
export const blog = Object.freeze({
	index: /** @type {const} */ ('writing'),
	settings: { recentWriting: /** @type {const} */ ('count') },
	/** @param {{ recentWriting?: number }} settings */
	limit: ({ recentWriting }) => recentWriting,
});
