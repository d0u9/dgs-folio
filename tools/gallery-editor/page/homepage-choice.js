// The choice between the home pages a site can have. A home page that lists a section which is not published
// cannot be chosen alone: its button publishes the section with it, and says so.
import { homeLayoutNames, homeLayouts } from '../lib/homepage.mjs';
import { el } from './elements.js';
import { text } from './server.js';

export const homeTitle = (layout) => text(`home.${layout}`);
const sectionTitle = (section) => text(`setting.publish.${section}`);

/** `choose(layout, section)` is called with the section to publish first, when there is one. */
export const homepageChoice = (menu, choose) => el('div', { className: 'config-home-choices', role: 'radiogroup', ariaLabel: text('setting.homepage.layout') },
	homeLayoutNames.map((layout) => {
		const { index } = homeLayouts[layout];
		const lacking = index && !menu.publishes(index) ? index : undefined;
		const chosen = menu.layout === layout;
		const input = el('input', { type: 'radio', name: 'homepage-layout', value: layout, checked: chosen, defaultChecked: chosen, disabled: Boolean(lacking) && !chosen });
		input.addEventListener('change', () => choose(layout));
		const card = el('label', { className: 'config-home-choice' }, input,
			el('span', {}, el('strong', { textContent: homeTitle(layout) }), el('small', { textContent: text(`home.${layout}.help`) })));
		if (!lacking) return card;
		const publish = el('button', { type: 'button', textContent: text(chosen ? 'home.publish' : 'home.publishAndChoose', { section: sectionTitle(lacking) }) });
		publish.addEventListener('click', () => choose(layout, lacking));
		return el('div', { className: 'config-home-lacking' }, card, publish);
	}));
