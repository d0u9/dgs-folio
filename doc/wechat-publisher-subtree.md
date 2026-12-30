# Pushing wechat-publisher to its own repository (git subtree)

`packages/wechat-publisher/` is a library kept independent on purpose. It imports nothing from
`src/`, the website still builds with it deleted, and its own tests must pass after an `npm install`
in an empty directory. It has its own package name, `dgs-wechat-publisher`, and its own README and
LICENSE. It is already a separate thing that happens to live in this repository for now.

Standalone repository: `git@github.com:OWNER/dgs-wechat-publisher.git`
(browse it at https://github.com/OWNER/dgs-wechat-publisher, branch `main`)

The repository exists and has been pushed to once. **Its history no longer lines up with the current
split of the main repository**: after that first push, those commits were rebased in the main
repository, so the content matches but every hash changed. The next push therefore has to overwrite
by force; see "Common problems" at the end.

**The sync is one-way.** The main repository is the only place of development, and the standalone
repository is only a mirror published to the outside. Do not commit in the standalone repository, and
do not `git subtree pull`. Once both sides have commits, the subtree merge tangles the main
repository's history, and every premise of this document stops holding. When an outside pull request
arrives, redo the change in the main repository and push it out again.

## Why subtree and not submodule

A submodule would make the main repository depend on an outside one: an extra step to clone, an extra
step in CI, while `scripts/wechat-draft.mjs` and the `#wechat-publisher/*` import in
`package.json` need this directory **to be there already**. A subtree keeps the package's real files
in the main repository and is invisible in daily work. It appears only when you publish outwards.

The price is that a subtree's history is **derived**: every `git subtree split` recomputes, from the
main repository's history, a sequence of commits holding only that directory. The commit hashes in
the standalone repository are therefore not those of the main repository, and that is normal.

## Setting up the remote

`git subtree` ships with the Xcode command line tools and needs no separate installation. Note that
`git subtree --help` fails because it cannot find a man page. That **does not** mean the command is
unavailable; use `git subtree -h` for usage.

```sh
# 1. Add a remote, named wechat to keep it apart from origin (once only)
git remote add wechat git@github.com:OWNER/dgs-wechat-publisher.git

# 2. Make sure the branch to push is current
git checkout master

# 3. Push. The first time walks the whole history, so being slow is normal
git subtree push --prefix=packages/wechat-publisher wechat main
```

Do **not** end the `--prefix` value with a slash, and do not write it as an absolute path.

## Routine pushes

After new commits to the package, repeat step 3 above:

```sh
git subtree push --prefix=packages/wechat-publisher wechat main
```

`subtree push` splits first and then pushes. To look at the split without pushing:

```sh
git subtree split --prefix=packages/wechat-publisher
```

It prints a commit hash, which `git log <hash>` and `git ls-tree --name-only <hash>` can inspect. The
history should contain only commits that touched this directory, and the root listed by `ls-tree`
should be `package.json`, `src/` and `test/` directly, **without the `packages/` prefix**.

## Three checks before pushing

These three guarantee the package's independence, and they are also constraints written in `AGENTS.md`.
Run them before pushing, or what goes out is a package nobody else can install:

```sh
# 1. The package's own tests pass
cd packages/wechat-publisher && npm test

# 2. It does not depend back on the website's code (should print nothing)
grep -rn "from '\.\./\.\./\.\./src\|from '@/" packages/wechat-publisher/src

# 3. With it deleted, the website still builds and the Editor still starts
#    (verify in a temporary clone; do not really delete it in the working tree)
```

The third is not needed every time, but it must be done once after changing the boundary between the
package and the website.

## Common problems

**`Working tree has modifications` -- the push is refused.** subtree requires a clean working tree.
Commit or stash first.

**The push is rejected as non-fast-forward.** There are two causes. They are handled the same way,
but work out first which one it is.

*The main repository's history was rewritten.* This is the more common one, and nobody has to have
done anything wrong: once those commits have been rebased or amended their hashes change, the split
derived from them changes too, and the two histories no longer share an ancestor. To tell, compare the
metadata of the earliest commit on each side:

```sh
git log -1 --format='%H %ai %ci %T %s' $(git rev-list --max-parents=0 <split-hash>)
git log -1 --format='%H %ai %ci %T %s' $(git rev-list --max-parents=0 refs/remotes/wechat/main)
```

If the author date and tree are the same and only the committer date differs, it is the same commit
rewritten. The content has not diverged; only the histories do not line up.

*Someone committed directly in the standalone repository.* That breaks the one-way agreement. Do not
use `git subtree pull` to reconcile it. Confirm what changed there, then redo it in the main
repository.

Both cases are settled by a force push. The standalone repository is a mirror, and its history can
always be recomputed:

```sh
git push wechat $(git subtree split --prefix=packages/wechat-publisher):main --force
```

Before forcing, confirm that the content really matches, or someone else's change is overwritten with
it:

```sh
git fetch https://github.com/OWNER/dgs-wechat-publisher.git main:refs/remotes/wechat/main
git diff --stat refs/remotes/wechat/main master:packages/wechat-publisher   # should print nothing
```

**The split is slow.** It walks the history every time. `--rejoin` helps, but it leaves merge commits
in the main repository and dirties its mainline history. This package has few commits, and a little
slowness is a better bargain than a dirty history.

## Relation to publishing on npm

Pushing to the standalone repository and publishing to npm are two different things. The `version` in
`package.json` belongs to the package. Changing it is an ordinary commit in the main repository, and
the tag is made in the standalone repository after the push. This document does not cover
`npm publish`.
