import type { ImageMetadata } from 'astro';

const translations = import.meta.glob('/content/writing/**/{en,zh}.md', { eager: true });

const images = import.meta.glob('/content/writing/**/images/*.{AVIF,avif,JPEG,jpeg,JPG,jpg,PNG,png,WEBP,webp}', {
	eager: true,
	import: 'default',
}) as Record<string, ImageMetadata>;

export { translations, images };
