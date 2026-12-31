// Shows what is wrong with a configuration beside the setting it is about. The server finds the problems.
import { el } from './elements.js';
import { text } from './server.js';

/** Whether something is wrong at `path` or below it. */
export const hasProblem = (problems, path) => problems.some(({ values }) => `${values.path}.`.startsWith(`${path.join('.')}.`));

/** Marks each setting in `container` that has a problem, or the nearest group when the setting is not there. */
export const showProblems = (container, problems) => {
	container.querySelectorAll('.config-problem').forEach((node) => node.remove());
	const places = new Map([...container.querySelectorAll('[data-path]')].map((node) => [node.dataset.path, node]));
	for (const { code, values } of problems) {
		const parts = values.path.split('.');
		while (parts.length && !places.has(parts.join('.'))) parts.pop();
		const place = places.get(parts.join('.')) ?? container.querySelector('.config-root');
		const problem = el('p', { className: 'config-problem', role: 'alert', textContent: text(code, values) });
		if (place?.matches('details')) place.querySelector(':scope > summary').after(problem);
		else if (place?.matches('.config-field')) place.append(problem);
		else place?.prepend(problem);
		for (let group = problem.closest('details'); group; group = group.parentElement.closest('details')) group.open = true;
	}
};
