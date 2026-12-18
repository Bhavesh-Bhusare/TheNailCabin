# How the monorepo was created

On 18 Dec 2026 the three repositories were merged into `Bhavesh-Bhusare/TheNailCabin`, keeping their full history.

| Old repository (branch) | New folder | Commits kept |
| --- | --- | --- |
| `the-nail-cabin-be` (`development`) | `apps/backend` | 13 |
| `the-nail-cabin` (`development`) | `apps/web` | 14 |
| `The-Nail-Cabin-Admin` (`main`) | `apps/admin` | 4 |

## Steps

For each repository, in a fresh clone (never the working copies):

```bash
git clone --single-branch --branch <branch> --no-tags <old-repo-url> <name>
cd <name> && git remote remove origin

# Move every commit into apps/<name>/ and drop sensitive files from all history
git filter-branch -f --prune-empty --index-filter '
  git rm -q --cached --ignore-unmatch -r -- "*.zip" ".env" ".env.*" "env.txt"
  git ls-files -s | sed "s#\t\"*#&apps/<name>/#" |
    GIT_INDEX_FILE=$GIT_INDEX_FILE.new git update-index --index-info
  mv "$GIT_INDEX_FILE.new" "$GIT_INDEX_FILE"
' HEAD
rm -rf .git/refs/original && git reflog expire --expire=now --all && git gc --prune=now
```

Then in the new repository:

```bash
git init -b main && git commit (docs + .gitignore)
git fetch ../<name> HEAD:refs/import/<name>
git merge --allow-unrelated-histories refs/import/<name>
```

## What was removed from history

- `backend.zip` (contained a `.env` with secrets) from the backend history. No `.env` files were found in any history.

The old repositories still contain `backend.zip` in their history. See `docs/SECURITY_HISTORY_CLEANUP.md`: rotate the secrets, then archive (or delete) the old repositories.

## Verification

For each app, the tree of `apps/<name>` at the import commit is byte-identical to the old repository's branch tip (`git rev-parse HEAD:apps/<name>` = `git rev-parse <branch>^{tree}`), and `git rev-list --all --objects` in the new repository contains no `.zip` file.
