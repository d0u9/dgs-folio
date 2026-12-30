/**
 * The directory of a content bundle below its collection, such as `2026/260102-0304`. It locates
 * the files beside index.md, whatever address the bundle has on the site.
 */
export const bundleDirectory = (entry: { id: string }) => entry.id.replace(/\/index(?:\.md)?$/, '');
