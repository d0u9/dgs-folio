// The publishing workspace: what changed, committing it, and keeping the branch in step with its remote.
import { directoryName, renderChanges, rootDirectory } from './change-list.js';
import { DiffView } from './diff-view.js';
import { el, showMessage } from './elements.js';
import { bindResizer } from './resizer.js';
import { post, request, text } from './server.js';

const find = (id) => document.querySelector(`#${id}`);
const postGit = (action, payload) => post(`/api/git/${action}`, payload);
// Both stage buttons do the opposite of the list they sit in.
const oppositeOf = (area) => (area === 'staged' ? { action: 'unstage', area: 'changes' } : { action: 'stage', area: 'staged' });

export class PublishWorkspace {
	#workspace = find('publish-workspace');
	#commitButton = find('create-commit');
	#pushButton = find('push-release');
	#updateButton = find('update-branch');
	#lists = { changes: find('change-list'), staged: find('staged-list') };
	#diff = new DiffView();
	#hasUnsaved;
	#status;

	/** `hasUnsaved` asks every workspace. */
	constructor({ hasUnsaved }) {
		this.#hasUnsaved = hasUnsaved;
		find('refresh-git').addEventListener('click', () => this.#refresh());
		this.#commitButton.addEventListener('click', () => this.#commit());
		this.#updateButton.addEventListener('click', () => this.#update());
		this.#pushButton.addEventListener('click', () => this.#push());
		this.#bindLayout();
	}

	setVisible(visible) { this.#workspace.hidden = !visible; }

	load() { return this.#read(); }

	/** Reads the repository again. `keepMessage` leaves the bar to whoever asked. */
	async #read({ keepMessage = false } = {}) {
		if (!keepMessage) this.#say(text('git.reading'));
		try {
			const status = await request('/api/git/status');
			this.#render(status);
			if (!keepMessage) this.#say(status.files.length ? text('git.waiting', { count: status.files.length }) : text('git.clean'));
			if (this.#diff.file && !status[this.#diff.area].some(({ path }) => path === this.#diff.file)) this.#diff.close();
			return status;
		} catch (error) { this.#say(error.message, true); }
	}

	#say(message, isError) { showMessage(find('publish-message'), message, isError); }

	#bindLayout() {
		const compose = document.querySelector('.publish-compose');
		compose.open = localStorage.getItem('publish-compose-open') === 'true';
		compose.addEventListener('toggle', () => localStorage.setItem('publish-compose-open', String(compose.open)));
		bindResizer(find('publish-resizer'), {
			storageKey: 'publish-sidebar-width',
			defaultWidth: 384,
			layout: this.#workspace,
			property: '--publish-sidebar-width',
			column: this.#workspace.querySelector('.publish-sidebar'),
			side: 'left',
			min: 260,
			max: (room) => (room > 0 ? room * .65 : 620),
			forgetsDefault: true,
		});
	}

	// ---- What is shown ----

	#render(status) {
		this.#status = status;
		this.#renderSummary(status);
		this.#renderPush();
		this.#commitButton.disabled = status.staged.length === 0;
		for (const [area, list] of Object.entries(this.#lists)) renderChanges(list, status[area], area, this.#actions);
		this.#markOpenFile();
		find('commit-list').replaceChildren(...status.recent.map((commit) => el('div', { className: 'commit-row' }, el('strong', { textContent: `${commit.hash} · ${commit.subject}` }), el('span', { textContent: commit.age }))));
	}

	#markOpenFile() {
		for (const list of Object.values(this.#lists)) {
			list.querySelectorAll('.source-file').forEach((row) => row.classList.toggle('is-active', this.#diff.isShowing(row.dataset.file, row.dataset.area)));
		}
	}

	#renderSummary(status) {
		find('change-count').textContent = status.changes.length;
		find('staged-count').textContent = status.staged.length;
		find('current-git-branch').textContent = status.branch;
		const { upstream = '', ahead = 0, behind = 0 } = status.current ?? {};
		find('git-branch').textContent = `⑂ ${status.branch}${upstream ? ` → ${upstream}` : ` · ${text('git.noUpstream')}`}`;
		find('git-sync').textContent = `↓ ${behind}  ↑ ${ahead}`;
		find('commit-sync').textContent = upstream ? text(behind ? 'git.aheadBehind' : 'git.ahead', { upstream, count: ahead, behind }) : text('git.noUpstream');
	}

	#renderPush() {
		const branch = this.#status?.current;
		const show = ({ summary, disabled, title }) => {
			find('publish-branch-summary').textContent = summary;
			Object.assign(this.#pushButton, { disabled, title });
			this.#updateButton.disabled = !branch;
		};
		if (!branch) return show({ summary: text('no-branch'), disabled: true, title: text('no-branch') });
		const { name, destination, ahead, behind } = branch;
		if (branch.unpublished) return show({ summary: text('push.willCreate', { destination }), disabled: false, title: text('push.createTitle', { destination }) });
		if (!ahead) return show({ summary: text(behind ? 'push.behind' : 'push.inSync', { destination, behind }), disabled: true, title: text('nothing-to-push', { branch: name }) });
		return show({ summary: text(behind ? 'push.aheadBehind' : 'push.ahead', { count: ahead, destination, behind }), disabled: false, title: text('push.aheadTitle', { count: ahead, destination }) });
	}

	// ---- What the lists do ----

	#actions = {
		open: (file, area) => this.#open(file, area),
		moveFile: (file, area) => this.#act(async () => {
			const opposite = oppositeOf(area);
			const status = await postGit(opposite.action, { file: file.path });
			this.#render(status);
			if (this.#diff.isShowing(file.path, area) && status[opposite.area].some(({ path }) => path === file.path)) await this.#open(file.path, opposite.area);
			return area === 'staged' ? text('git.unstaged', { path: file.path }) : text('git.staged', { path: file.path });
		}),
		discardFile: (file) => this.#act(async () => {
			this.#render((await postGit('discard', { file: file.path })).status);
			if (this.#diff.isShowing(file.path, 'changes')) await this.#read({ keepMessage: true });
			return text('git.discarded', { path: file.path });
		}),
		moveDirectory: (directory, entries, area) => this.#act(async () => {
			const payload = directory === rootDirectory ? { files: entries.map(({ path }) => path) } : { directory };
			this.#render(await postGit(oppositeOf(area).action, payload));
			return text(area === 'staged' ? 'git.directoryUnstaged' : 'git.directoryStaged', { directory: directoryName(directory) });
		}),
		discardDirectory: (directory) => this.#act(async () => {
			this.#render((await postGit('discard', { directory })).status);
			await this.#read({ keepMessage: true });
			return text('git.directoryDiscarded', { directory });
		}),
	};

	/** Says what `action` returns, or why it failed. Whether it worked is the answer. */
	async #act(action) {
		try {
			this.#say(await action());
			return true;
		} catch (error) {
			this.#say(error.message, true);
			return false;
		}
	}

	async #open(file, area) {
		const shown = this.#diff.show(file, area);
		this.#markOpenFile();
		await shown;
	}

	async #refresh() {
		const button = find('refresh-git');
		const { file, area } = this.#diff;
		button.disabled = true;
		this.#say(text('git.refreshing'));
		try {
			const status = await this.#read({ keepMessage: true });
			if (file && status?.[area].some(({ path }) => path === file)) await this.#open(file, area);
			if (status) this.#say(text('git.refreshed', { count: status.files.length }));
		} finally { button.disabled = false; }
	}

	// ---- Committing, updating and pushing ----

	/** The same, for what changes the repository: when it fails, what is there now is read again. */
	async #change(action) {
		if (!await this.#act(action)) await this.#read({ keepMessage: true });
	}

	async #commit() {
		const box = find('commit-message');
		const message = box.value.trim();
		if (!message) { this.#say(text('commit.messageNeeded'), true); box.focus(); return; }
		if (!confirm(text('commit.confirm', { message, count: this.#status.staged.length }))) return;
		this.#commitButton.disabled = true;
		this.#say(text('commit.creating'));
		await this.#change(async () => {
			const result = await postGit('commit', { message });
			box.value = '';
			this.#render(result.status);
			return text('commit.created', { commit: result.message });
		});
	}

	/** The same, for what talks to the remote. Neither button works until it is over. */
	async #exchange(action) {
		this.#updateButton.disabled = true;
		this.#pushButton.disabled = true;
		await this.#change(action);
		this.#renderPush();
	}

	async #update() {
		// An update replaces files under the workspaces. The server refuses changes that were not
		// committed; this covers the edits that have not reached a file yet.
		if (this.#hasUnsaved()) { this.#say(text('update.unsaved'), true); return; }
		this.#say(text('update.running'));
		await this.#exchange(async () => {
			const { status, destination, count, dependencies } = await postGit('update', {});
			this.#render(status);
			const done = count ? text('update.done', { destination, count }) : text('update.current', { destination });
			return dependencies ? `${done} ${text('update.dependencies')}` : done;
		});
	}

	#pushQuestion({ name, destination, ahead, unpublished }) {
		const pending = this.#status.files.length;
		const action = unpublished ? text('push.createAction', { destination, branch: name }) : text('push.pushAction', { branch: name, destination });
		const commits = unpublished ? text('push.newBranch') : text('push.commits', { count: ahead });
		const left = pending ? text('push.pending', { branch: name, count: pending }) : '';
		return text('push.confirm', { action, commits, left });
	}

	async #push() {
		if (!confirm(this.#pushQuestion(this.#status.current))) return;
		this.#say(text('push.running'));
		await this.#exchange(async () => {
			const result = await postGit('push', {});
			this.#render(result.status);
			return result.output || text('push.done', { branch: result.branch, destination: result.destination });
		});
	}
}
