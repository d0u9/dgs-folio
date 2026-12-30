// Photo lists show what the file costs the repository, and the pixel size the browser reports
// once the thumbnail has decoded.
export const formatBytes = (bytes) => (typeof bytes !== 'number' ? '' : bytes >= 1024 * 1024
	? `${(bytes / 1024 / 1024).toFixed(1)} MB`
	: `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Says in `element` how big a photograph is: `bytes`, and the pixels of `image` once they are known. */
export const sizeLabel = (element, image, bytes) => {
	const update = () => {
		// File size first: in the narrow asset panel the line is clipped from the right, and the
		// pixel size is the half that can be lost without much cost.
		element.textContent = [formatBytes(bytes), image.naturalWidth ? `${image.naturalWidth}×${image.naturalHeight}` : ''].filter(Boolean).join(' · ');
		element.title = element.textContent;
	};
	update();
	// The pixel size only exists once the thumbnail has decoded, which for a cached file can happen
	// either side of this call, so take whichever signal arrives.
	image.addEventListener('load', update);
	image.decode?.().then(update, () => {});
};
