// The configuration of an invented site, for the tests that need one.

/** What every site has to say, and `changes`. */
export const siteConfig = (changes = {}) => ({
	schemaVersion: 1,
	site: { name: 'Example', url: 'https://example.com', description: 'Invented.', timezone: 'Asia/Tokyo' },
	...changes,
});

/** The same as the text of its file. */
export const siteConfigText = (changes) => `${JSON.stringify(siteConfig(changes), null, 2)}\n`;
