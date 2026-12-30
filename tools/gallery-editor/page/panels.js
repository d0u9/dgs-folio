import { text } from './server.js';

// Every bordered side column folds to a rail, so a narrow window can give its width to the text
// when the list, the form, or the photo panel is not the thing being worked on. Folded, the rail
// keeps the column's name, so what is put away still says what it is. Which columns are folded is
// a view preference and is remembered per column.
const setPanelCollapsed = (panel, collapsed) => {
	panel.classList.toggle('is-collapsed', collapsed);
	panel.parentElement.classList.toggle(`collapsed-${panel.dataset.panel}`, collapsed);
	const toggle = panel.querySelector('[data-panel-toggle]');
	// The chevron points the way the column is about to move, which reverses once it has moved.
	toggle.querySelector('.panel-chevron').textContent = (panel.dataset.panelEdge === 'right') !== collapsed ? '\u2039' : '\u203a';
	// Folded, the rail names what is inside it; unfolded, that name is already on screen and the
	// handle only has to say what clicking it does.
	toggle.title = text(collapsed ? 'panel.expand' : 'panel.fold', { name: toggle.querySelector('.panel-label').textContent });
	toggle.setAttribute('aria-expanded', String(!collapsed));
	panel.dispatchEvent(new CustomEvent('fold', { detail: { collapsed } }));
	localStorage.setItem(`editor-panel-${panel.dataset.panel}`, collapsed ? 'collapsed' : 'open');
};
export const togglePanel = (panel) => setPanelCollapsed(panel, !panel.classList.contains('is-collapsed'));
// gallery.jsonc starts folded: it is for a quick check against the file rather than for work.
// Every other column starts open.
const collapsedByDefault = new Set(['gallery-source']);

/** Folds the columns the way they were left. A column says `fold` whenever it changes, the first time included. */
export const bindPanels = () => {
	for (const toggle of document.querySelectorAll('[data-panel-toggle]')) {
		const panel = toggle.closest('[data-panel]');
		toggle.addEventListener('click', () => togglePanel(panel));
		const stored = localStorage.getItem(`editor-panel-${panel.dataset.panel}`);
		setPanelCollapsed(panel, stored ? stored === 'collapsed' : collapsedByDefault.has(panel.dataset.panel));
	}
};
