import type { ImageMetadata } from 'astro';

// The files of an example in `demos/` are its own, whatever they are called.
const translations = import.meta.glob(['/content/writing/**/{en,zh}.md', '!/content/writing/**/demos/**'], { eager: true });

const images = import.meta.glob(['/content/writing/**/images/*.{AVIF,avif,JPEG,jpeg,JPG,jpg,PNG,png,WEBP,webp}', '!/content/writing/**/demos/**'], {
	eager: true,
	import: 'default',
}) as Record<string, ImageMetadata>;

export { translations, images };
