/** Short or mostly vertical gestures belong to page scrolling, not to the photograph sequence. */
export const swipeDirection = (deltaX, deltaY) => {
	if (Math.abs(deltaX) < 50 || Math.abs(deltaX) <= Math.abs(deltaY)) return null;
	return deltaX < 0 ? 'next' : 'previous';
};

/** Shared keyboard and touch navigation for linked galleries and in-page photo essays. */
export const bindGalleryNavigation = ({ root, previous, next, escape }) => {
	if (!root) return;
	document.addEventListener('keydown', (event) => {
		if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
		if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
		if (document.querySelector('dialog[open], [data-site-menu][data-open]')) return;
		if (event.key === 'ArrowLeft') previous();
		if (event.key === 'ArrowRight') next();
		if (event.key === 'Escape') escape?.();
	});

	const target = root.matches('[data-swipe]') ? root : root.querySelector('[data-swipe]');
	if (!target) return;
	let start;
	target.addEventListener('touchstart', (event) => {
		const touch = event.touches.length === 1 ? event.touches[0] : undefined;
		start = touch ? { x: touch.clientX, y: touch.clientY } : undefined;
	}, { passive: true });
	target.addEventListener('touchend', (event) => {
		const touch = event.changedTouches[0];
		if (!touch || !start) return;
		const direction = swipeDirection(touch.clientX - start.x, touch.clientY - start.y);
		start = undefined;
		if (direction === 'next') next();
		if (direction === 'previous') previous();
	}, { passive: true });
	target.addEventListener('touchcancel', () => { start = undefined; }, { passive: true });
};

/**
 * Keys and swipes for a gallery whose photographs are pages of their own: they follow the links the
 * page already has. `escape` selects the link that Escape follows.
 */
export const bindGalleryLinks = ({ root, escape }) => {
	const follow = (selector) => {
		const link = document.querySelector(selector);
		if (link) window.location.href = link.href;
	};
	bindGalleryNavigation({
		root,
		previous: () => follow('[data-previous]'),
		next: () => follow('[data-next]'),
		escape: escape && (() => follow(escape)),
	});
};
