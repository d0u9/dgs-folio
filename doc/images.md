# Photograph loading handbook

How a photograph is sized, loaded and fetched ahead, and why. `src/lib/images.ts` owns every size, for
gallery photographs, covers, inline images, random covers and share previews.

## One owner for sizes

A photograph's URL is derived from the width it is rendered at. Fetching it ahead pays off only when
that names the *byte-identical* URL the destination page renders. This broke once: the gallery pages
clamped the width to the source and the prefetch beside them did not, so every frame narrower than 1920,
in practice every portrait, was fetched as a second file no page asked for. The bytes were spent twice
and no click was faster.

So both sides take their widths from the same place: `src/components/Photo.astro` shows a photograph
with `photoWidths`, and `fullPhotoSrcSet` names the same candidates ahead. Whatever changes the URL (quality, format, the ladder of widths) changes there, for both
sides at once.

## Warming up

With a `srcset` the *browser* picks the candidate, from viewport and pixel density. Two ways of naming
it ahead do not work:

- `<link rel="prefetch">` names exactly one URL, often not the one the destination asks for.
- `imagesrcset` states the choice but exists only on `rel="preload"`, whose priority competes with the
  photograph already on screen.

So `src/components/PhotoWarmup.astro` gives a detached `new Image()` the same `srcset` and `sizes` as the
destination `<img>`, at idle and with `fetchPriority = 'low'`, and the browser makes the same choice.

That makes `fullPhotoSizes` part of the contract. It lives in `src/lib/images.ts`, while every other
`sizes` string sits beside the CSS that explains it, because only full-view photographs share theirs
with another page. When a warm-up seems not to land, compare those two strings first.

## Deliberate behaviour

- **Slides of a photo essay.** A slide that is not current is `display: none`, and a browser never
  fetches a lazy image that is not displayed. The slides script therefore sets the neighbours to
  `loading = 'eager'`, after `load`, so that they never share bandwidth with the slide being read.
- **Pages.** `prefetch: { prefetchAll: true, defaultStrategy: 'hover' }` in `astro.config.mjs` warms the
  HTML. It is `hover`, not `viewport`: a thumbnail index puts dozens of links on screen at once, and
  fetching them all spends more than the click saves.

## A silent trap

A `width` attribute is only a presentational hint, so any `width` in a stylesheet beats it. An image with
`width: auto` in a `fit-content` container has no width until its bytes arrive. The container measures
0, the image never meets the viewport, and `loading="lazy"` never fires: the image does not load, and
nothing reports an error. This happened to the Journal images. In a container that shrinks to fit, give
a lazy image a width that does not depend on its content.

## Checking a build

In `dist/`, every pair of `srcset` and `sizes` that a warm-up names must appear verbatim on some
destination `<img>`. If one does not, the two sides have drifted apart.
