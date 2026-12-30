import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';

/**
 * One ladder of output widths for the whole site. Every `<Image>` picks one of these rather than
 * inventing a number, so the build emits a small, predictable set of files.
 */
const [small, medium, large] = [640, 1280, 1920] as const;

/**
 * The rungs a `srcset` may offer. Wider than the three named sizes below, because a `srcset`
 * describes what a *device* might want -- a 390px phone at 3x and a 1440px desktop at 1x are
 * both asking for a photograph the layout calls one size.
 */
const ladder = [320, 480, 640, 960, 1280, 1600, 1920];

/** Thumbnails in an index grid: about 260 CSS px on desktop, full width on a phone. */
const thumbnailWidth = small;
/** Images inside a reading column: Journal entries, essay covers, feature cards. */
const inlineWidth = medium;
/** Link preview cards. Fixed by the platforms, not by our layout. */
const shareWidth = medium;
/** A photograph shown on its own, and the pages of a book. */
const fullWidth = large;

/** The first `span` indices of a sequence: worth preloading before anything is clicked. */
export const leadingIndices = (count: number, span = 3) => Array.from({ length: Math.min(span, count) }, (_, i) => i);

/**
 * Up to `span` indices before and after `index`, wrapping like the prev/next links do. Excludes
 * `index` itself and de-duplicates, so a short gallery does not preload the same photo twice.
 */
export const neighborIndices = (index: number, count: number, span = 3) => {
	const indices = new Set<number>();
	for (let offset = 1; offset <= span; offset += 1) {
		indices.add((index - offset + count * span) % count);
		indices.add((index + offset) % count);
	}
	indices.delete(index);
	return [...indices];
};

/**
 * The width a photograph's fallback `src` is rendered at. Clamped to the source width so an
 * image narrower than the ladder rung is never upscaled.
 *
 * Why these exist rather than `Math.min(image.width, fullWidth)` written out at each call site:
 * a warm-up fetch only pays off if it resolves to the byte-identical URL the destination page
 * renders, and that URL is derived from the width. The two used to be computed separately -- the
 * page clamped, the prefetch beside it did not -- so every photograph narrower than 1920 (in
 * practice, every portrait frame) was prefetched as a second, differently-sized file that no page
 * ever asked for: the bytes were spent twice and the click was not one frame faster. Routing both
 * through one function is what makes the two sides impossible to drift apart again.
 *
 * Anything that changes how a photograph's URL is built -- quality, format, the width ladder --
 * changes it here, for both sides at once, or reintroduces the same bug.
 */
const fullPhotoWidth = (image: { width: number }) => Math.min(image.width, fullWidth);

/** The width a photograph's fallback `src` uses in an index grid. Same contract as above. */
const thumbnailPhotoWidth = (image: { width: number }) => Math.min(image.width, thumbnailWidth);

/** The width a photograph's fallback `src` uses in a reading column. Same contract as above. */
const inlinePhotoWidth = (image: { width: number }) => Math.min(image.width, inlineWidth);

/**
 * The width a lone Journal photograph is laid out at, in CSS px: its own width, capped by the
 * 20rem that JournalStream's stylesheet allows. A display width, not the width of a file.
 */
export const soloPhotoDisplayWidth = (image: { width: number }) => Math.min(image.width, 320);

/**
 * The candidate widths offered to the browser for an image capped at `cap`: every rung below the
 * cap, plus the cap itself. Capping at the source width keeps a small original from being
 * upscaled into candidates that carry no more detail than the one below them.
 */
const candidateWidths = (image: { width: number }, cap: number) => {
	const capped = Math.min(image.width, cap);
	return [...ladder.filter((rung) => rung < capped), capped];
};

const fullPhotoWidths = (image: { width: number }) => candidateWidths(image, fullWidth);
const thumbnailPhotoWidths = (image: { width: number }) => candidateWidths(image, thumbnailWidth);
const inlinePhotoWidths = (image: { width: number }) => candidateWidths(image, inlineWidth);

const photoSizes = {
	full: { width: fullPhotoWidth, widths: fullPhotoWidths },
	thumbnail: { width: thumbnailPhotoWidth, widths: thumbnailPhotoWidths },
	inline: { width: inlinePhotoWidth, widths: inlinePhotoWidths },
};
export type PhotoSize = keyof typeof photoSizes;

/** The width and the candidate widths of a photograph at a size. `Photo.astro` renders with them. */
export const photoWidths = (image: { width: number }, size: PhotoSize) => ({
	width: photoSizes[size].width(image),
	widths: photoSizes[size].widths(image),
});

/**
 * How wide a full-view photograph is laid out. Both gallery components size the photo the same
 * way -- roughly two thirds of a desktop viewport, the whole of a phone -- and unlike the other
 * `sizes` strings on the site this one cannot live next to its CSS: the warm-up on the *previous*
 * page has to hand the browser the identical string, or it selects a different candidate and the
 * warm-up misses. Same single-source rule as the widths above, for the same reason.
 */
export const fullPhotoSizes = '(max-width: 900px) 100vw, 62vw';

/**
 * The `srcset` for a photograph at full-view size. This is what a warm-up names instead of a
 * single URL: with a `srcset` the browser -- not the build -- picks the candidate, so the only
 * way to warm the right file is to hand it the same `srcset` and `sizes` the destination `<img>`
 * carries and let it run the same selection. That is why the warm-up is now an idle-time
 * `new Image()` rather than a `<link rel="prefetch">`: a prefetch link can only name one URL,
 * and `imagesrcset` exists on `preload` alone, which would fetch at a priority that competes
 * with the photograph the reader is actually looking at.
 */
export const fullPhotoSrcSet = async (image: ImageMetadata) =>
	(await getImage({ src: image, widths: fullPhotoWidths(image), sizes: fullPhotoSizes, quality: 'high' })).srcSet.attribute;

/** One inline-size file with its dimensions, for a photograph the browser swaps in by itself. */
export const inlinePhotoFile = async (image: ImageMetadata) => {
	const width = inlinePhotoWidth(image);
	const { src } = await getImage({ src: image, width, quality: 'high', format: 'webp' });
	return { src, width, height: Math.round(image.height * width / image.width) };
};

/** The file a link preview card shows. */
export const sharePhotoSrc = async (image: ImageMetadata) =>
	(await getImage({ src: image, width: shareWidth, format: 'webp' })).src;
