/**
 * How a text came to be, as `provenance` in its frontmatter states it. The website notes every
 * value but `original`, and the Editor offers them all. Each has a text in both catalogs.
 */
export const provenanceValues = ['original', 'ai-translated', 'self-translated', 'reposted', 'adapted'];

/** The values that can earn a note on the article page. An original text says nothing about itself. */
export const notedProvenances = provenanceValues.filter((value) => value !== 'original');
