// Taking what the remote holds, sending what is committed here, and refusing what must not run.
import { EditorError } from './errors.mjs';

// A site takes the framework and its other packages from these two.
const dependencyFiles = ['package.json', 'pnpm-lock.yaml'];

/** Keeps the branch that is checked out in step with its remote. `repository` reads the same directory as `git`. */
export class Remote {
	#git;
	#repository;

	constructor({ git }, repository) {
		this.#git = git;
		this.#repository = repository;
	}

	async #readBranch() {
		const { current } = await this.#repository.readGitStatus();
		if (!current) throw new EditorError(409, 'no-branch', 'No branch with a commit is checked out');
		return current;
	}

	// What git knows of a remote is as old as the last fetch. The changes of another computer, and the
	// commits a workflow makes on the remote, are only seen after one.
	async #fetchBranch() {
		const { remote } = await this.#readBranch();
		await this.#git('fetch', remote);
		return this.#readBranch();
	}

	// During a rebase no branch is checked out, so having one says that it never started.
	async #undoRebase(branch, failure) {
		if (await this.#git('branch', '--show-current')) throw failure;
		const conflicts = await this.#git('diff', '--name-only', '--diff-filter=U');
		try {
			await this.#git('rebase', '--abort');
		} catch (error) {
			throw new EditorError(500, 'update-not-undone', `${failure.message}\n${error.message}`);
		}
		if (!conflicts) throw failure;
		throw new EditorError(409, 'update-conflict', `${branch.name} conflicts with ${branch.destination}`, { branch: branch.name, destination: branch.destination });
	}

	/**
	 * Puts the commits that were not pushed after those of the remote. A failure leaves the branch as it was.
	 * Gives the number of commits taken, and whether they change the packages to install.
	 */
	async update() {
		if ((await this.#repository.readGitStatus()).files.length) throw new EditorError(409, 'dirty-worktree', 'The working tree has uncommitted changes');
		const branch = await this.#fetchBranch();
		const { destination, behind } = branch;
		if (branch.unpublished) throw new EditorError(409, 'nothing-published', `${destination} does not exist`, { destination });
		if (!behind) return { destination, count: 0, dependencies: false };
		const changed = await this.#git('diff', '--name-only', `HEAD...${destination}`, '--', ...dependencyFiles);
		try {
			await this.#git('rebase', '--rebase-merges', destination);
		} catch (error) {
			await this.#undoRebase(branch, error);
		}
		return { destination, count: behind, dependencies: Boolean(changed) };
	}

	/** Pushes the commits of the branch. The first push creates it on the remote and tracks it. */
	async push() {
		const branch = await this.#fetchBranch();
		const { name, destination, ahead, behind } = branch;
		if (!branch.unpublished && !ahead) throw new EditorError(409, 'nothing-to-push', `${name} has nothing to push`, { branch: name });
		// The remote would reject it as a non-fast-forward. Saying which side has what, and what to do,
		// is more use than passing git's wording through.
		if (behind) throw new EditorError(409, 'diverged', `${name} and ${destination} have diverged`, { branch: name, destination, ahead, behind });
		const output = branch.upstream
			? await this.#git('push', branch.remote, `${name}:${branch.remoteBranch}`)
			: await this.#git('push', '--set-upstream', branch.remote, name);
		return { output, branch: name, destination };
	}
}
