// Astro passes paths relative to the framework's pages directory. Unknown directories
// never acquire a public route just because no section has claimed them yet.
/** @param {ReturnType<typeof import('./navigation.mjs').resolveNavigation>} menu @param {string} file */
export function publishes(menu, file) {
	if (file === 'robots.txt.ts') return true;
	const [root, directory] = file.split('/');
	if (root === 'demos') return menu.publishes('writing');
	if (root !== '[...lang]') return false;
	if (directory === 'index.astro' || directory === '404.astro') return true;
	if (directory === 'tags') return menu.tagged.length > 0;
	const section = /** @type {import('./navigation.mjs').Section} */ (directory);
	// The listing page of a section; the home page can stand in for it.
	if (file === `[...lang]/${section}/index.astro`) return menu.includes(section);
	return menu.publishes(section);
}
