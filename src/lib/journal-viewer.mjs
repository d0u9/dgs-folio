// `sizes` is the width the photograph will actually occupy: the viewer's box, or less when
// a landscape screen makes height the binding limit. A flat `90vw` would overstate it for
// every photograph that is height-bound. It is re-measured whenever the box changes -- a
// window widened while the viewer is open would otherwise keep the small candidate -- but
// only ever grows, so shrinking the window never fetches a smaller copy of what is shown.
// Returns the function that starts over for a photograph of another shape.
const trackSizes = (viewer, photo) => {
	let aspect = 1;
	let shownWidth = 0;
	const fitSizes = () => {
		const image = photo.querySelector('img');
		if (!image || !viewer.open) return;
		const width = Math.ceil(Math.min(photo.clientWidth, photo.clientHeight * aspect));
		if (width <= shownWidth) return;
		shownWidth = width;
		image.sizes = `${width}px`;
	};
	new ResizeObserver(fitSizes).observe(photo);
	return (nextAspect) => {
		aspect = nextAspect;
		shownWidth = 0;
		fitSizes();
	};
};

// Closing hands focus back to the photograph that opened the viewer. Esc is a key press, so
// the browser rings that photograph with the focus outline even when it was opened by a
// click -- and it restores focus itself, so asking `focus()` not to show the ring is not
// enough. The ring is muted instead, until focus leaves; a viewer opened from the keyboard
// keeps it. Returns the function that records what opened the viewer.
const trackOpener = (viewer) => {
	let opener;
	let openedByPointer = false;
	viewer.addEventListener('close', () => {
		if (opener && openedByPointer) opener.dataset.quietFocus = '';
	});
	return (button, event) => {
		opener = button;
		// A click from Enter or Space reports no pointer presses.
		openedByPointer = event.detail > 0;
	};
};

const showPhoto = (button, viewer, photo, fitTo) => {
	const source = button.querySelector('img');
	if (!source) return;
	viewer.showModal();
	const image = new Image();
	image.alt = source.alt;
	image.decoding = 'async';
	photo.replaceChildren(image);
	// The proportions come from the attributes, not the `width`/`height` properties,
	// which report the letterboxed box.
	fitTo(Number(source.getAttribute('width')) / Number(source.getAttribute('height')) || 1);
	image.srcset = button.dataset.viewerSrcset ?? '';
	image.src = source.currentSrc || source.src;
};

const bindViewer = (viewer) => {
	if (viewer.dataset.bound === 'true') return;
	viewer.dataset.bound = 'true';
	const stream = viewer.closest('.journal-stream');
	const photo = viewer.querySelector('[data-viewer-photo]');
	if (!stream || !photo) return;
	viewer.querySelector('[data-viewer-close]')?.addEventListener('click', () => viewer.close());
	// The photograph closes the viewer as well as the space around it, so a second click on
	// what was just enlarged undoes the enlargement.
	viewer.addEventListener('click', (event) => {
		if (event.target === viewer || (event.target instanceof HTMLImageElement && photo.contains(event.target))) viewer.close();
	});
	viewer.addEventListener('close', () => photo.replaceChildren());
	const fitTo = trackSizes(viewer, photo);
	const recordOpener = trackOpener(viewer);
	stream.querySelectorAll('[data-journal-image-button]').forEach((button) => {
		button.addEventListener('blur', () => delete button.dataset.quietFocus);
		button.addEventListener('click', (event) => {
			recordOpener(button, event);
			showPhoto(button, viewer, photo, fitTo);
		});
	});
};

/** Opens a Journal photograph over the page. Safe to call again: a viewer is bound only once. */
export const bindJournalViewers = () => document.querySelectorAll('[data-journal-viewer]').forEach(bindViewer);
