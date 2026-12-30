/**
 * Follows a handle while it is dragged. `start(event)` runs when it is taken, `move(event)` while it
 * moves, and `end()` when it is let go.
 */
export const bindDrag = (handle, { start = () => {}, move, end }) => {
	handle.addEventListener('pointerdown', (event) => {
		event.preventDefault();
		start(event);
		handle.setPointerCapture(event.pointerId);
		handle.classList.add('is-dragging');
	});
	handle.addEventListener('pointermove', (event) => { if (handle.hasPointerCapture(event.pointerId)) move(event); });
	const letGo = (event) => {
		if (!handle.hasPointerCapture(event.pointerId)) return;
		handle.releasePointerCapture(event.pointerId);
		handle.classList.remove('is-dragging');
		end();
	};
	handle.addEventListener('pointerup', letGo);
	handle.addEventListener('pointercancel', letGo);
};

/**
 * Lets a column be dragged to a width that is remembered, and gives it the one it was left with. The
 * width goes into `property` of `layout`, between `min` and `max(room)`, where `room` is the width of
 * the layout. `side` is the edge of the layout the column stands at, and `column` the column itself.
 * A double click goes back to the default, which is remembered too unless `forgetsDefault`.
 * Returns the function that sets the remembered width again.
 */
export const bindResizer = (handle, { storageKey, defaultWidth, layout, property, column, side, min, max, forgetsDefault = false }) => {
	const apply = (width) => {
		// Before the layout has been measured its room is 0, which must not clamp the remembered width.
		const room = layout.getBoundingClientRect().width;
		const next = Math.round(Math.min(Math.max(width, min), max(room)));
		layout.style.setProperty(property, `${next}px`);
		return next;
	};
	const keep = (width) => localStorage.setItem(storageKey, String(apply(width)));
	const widthAt = (clientX) => {
		const { left, right } = layout.getBoundingClientRect();
		return side === 'left' ? clientX - left : right - clientX;
	};
	bindDrag(handle, {
		move: (event) => apply(widthAt(event.clientX)),
		end: () => keep(column.getBoundingClientRect().width),
	});
	handle.addEventListener('dblclick', () => {
		if (!forgetsDefault) { keep(defaultWidth); return; }
		localStorage.removeItem(storageKey);
		apply(defaultWidth);
	});
	const restore = () => apply(Number(localStorage.getItem(storageKey)) || defaultWidth);
	restore();
	return restore;
};
