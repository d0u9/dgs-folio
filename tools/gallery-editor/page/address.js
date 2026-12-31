// The address bar carries the whole editing position, so a refresh stays where it was:
// `<base><workspace>/<entry id>/<view>`. The id keeps its own directories, as a Journal id does
// (`journal/2026/260822-0131`), so the view is read off the end.
import { base } from './server.js';

// A project workspace edits one project, while the navigation switch owns the whole group.
export const sectionOf = (workspace) => workspace === 'project' ? 'projects' : workspace;

const viewSegments = { zh: 'zh', en: 'en', journal: 'both', index: 'settings' };
const viewOf = Object.fromEntries(Object.entries(viewSegments).map(([view, segment]) => [segment, view]));

/** The workspace, the entry and the view the address names, as far as it does. `workspaces` are those there are. */
export const readAddress = (workspaces) => {
	const rest = decodeURIComponent(location.pathname.slice(base.length)).replace(/\/$/, '');
	const [workspace, ...idParts] = rest.split('/');
	if (!workspaces.includes(workspace)) return {};
	const view = viewOf[idParts.at(-1)];
	if (view) idParts.pop();
	return { workspace, entryId: idParts.join('/') || undefined, view };
};

/** Entry and view addresses are bookmarkable, so every change of either writes one. `replace` leaves no step back. */
export const writeAddress = ({ workspace, id, view }, { replace }) => {
	const segments = [workspace, ...(id ? id.split('/') : []), ...(id && view ? [viewSegments[view]] : [])];
	const target = `${base}${segments.map(encodeURIComponent).join('/')}`;
	if (location.pathname !== target) history[replace ? 'replaceState' : 'pushState'](null, '', target);
};
