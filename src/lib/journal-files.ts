import type { ImageMetadata } from 'astro';

const translations = {
	...import.meta.glob('/content/journal/**/en.md', { eager: true }),
	...import.meta.glob('/content/journal/**/zh.md', { eager: true }),
};

const images = import.meta.glob<ImageMetadata>('/content/journal/**/images/*.{AVIF,avif,GIF,gif,JPEG,jpeg,JPG,jpg,PNG,png,WEBP,webp}', {
	eager: true,
	import: 'default',
});

export { translations, images };
