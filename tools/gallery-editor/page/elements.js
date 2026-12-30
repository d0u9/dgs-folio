/** An element with its properties and children. A child that is missing is left out. */
export const el = (tag, props = {}, ...children) => {
	const node = Object.assign(document.createElement(tag), props);
	node.append(...children.flat().filter(Boolean));
	return node;
};

/** The options of a select, from things with an `id` and a `label`. */
export const optionsOf = (entries) => entries.map(({ id, label }) => el('option', { value: id, textContent: label }));

/** The line a list shows when there is nothing in it. */
export const emptyRow = (message) => el('p', { className: 'source-empty', textContent: message });

/** Says in the bar of a workspace what just happened, or what went wrong. */
export const showMessage = (element, message, isError = false) => {
	element.textContent = message;
	element.style.color = isError ? 'var(--danger)' : '';
};
