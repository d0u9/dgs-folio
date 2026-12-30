// Text-like inputs are replacement-oriented in this editor: entering a populated field starts
// with a clean slate. Merely visiting a field must not change it, so restore the saved display
// value on focusout unless the user actually produced an input event. Capture phase lets this
// restoration happen before field-specific focusout handlers validate the value.
export const bindReplaceOnFocus = () => {
	const replaceOnFocus = new WeakMap();
	const isTextInput = (target) => target instanceof HTMLInputElement
		&& (!target.type || ['text', 'url', 'email', 'search', 'tel'].includes(target.type));
	document.addEventListener('focusin', (event) => {
		if (!isTextInput(event.target) || event.target.disabled || event.target.readOnly || event.target.dataset.preserveOnFocus === 'true') return;
		replaceOnFocus.set(event.target, { value: event.target.value, edited: false });
		event.target.value = '';
	}, true);
	document.addEventListener('input', (event) => {
		const state = replaceOnFocus.get(event.target);
		if (state) state.edited = true;
	}, true);
	document.addEventListener('focusout', (event) => {
		const state = replaceOnFocus.get(event.target);
		if (!state) return;
		if (!state.edited) event.target.value = state.value;
		replaceOnFocus.delete(event.target);
	}, true);
};
