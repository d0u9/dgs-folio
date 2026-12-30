/**
 * Only tags under this prefix are published. Everything else in a Writing bundle's
 * `tags:` list stays private to the vault the essay was written in.
 *
 * The site and the vault share one `tags:` field on purpose: an Obsidian tag pane,
 * its autocomplete, and `tag:` search all keep working, and `pub/` gathers into a
 * visible branch of its own so a glance at one note says what it exposes. The
 * important half is the default -- a tag is private unless it was opted in, so
 * forgetting to strip one before copying a note across cannot leak it.
 *
 * Writing only. Journal entries and the `tags` selectors in project.jsonc are
 * written here rather than in a vault, so they carry no prefix and are not filtered.
 * The Editor loads this file too, in the browser as well.
 */
const prefix = 'pub/';

/** The name the site shows for a tag, or an empty string when the tag is private. */
export const publishedTag = (tag) => (tag.startsWith(prefix) ? tag.slice(prefix.length).trim() : '');

/** The tag to write into a Writing bundle for a name the site is to show. */
export const taggedAsPublished = (name) => `${prefix}${name}`;

/**
 * The published subset of a `tags:` list, with the prefix removed. Everything
 * downstream -- routes, indexes, and the `tags` selectors in project.jsonc --
 * therefore sees plain tag names and needs to know nothing about the prefix.
 */
export const publishedTags = (tags) => [...new Set(tags.map(publishedTag).filter(Boolean))];
