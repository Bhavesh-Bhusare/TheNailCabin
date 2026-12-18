# Security follow-up: secret rotation and git history cleanup

> Phase 0 removed the leak from the current code. These steps are for **you** to run; Claude Code does not run them (they need your accounts, and the history rewrite needs a force-push).
>
> Background: `Backend/backend.zip` was committed in `701c0e6` and `1e26f97` of `the-nail-cabin-be`. It contained the backend `.env`: `MONGO_URI`, `MONGO_USER`, `MONGO_PASS`, `JWT_SECRET`, `RECAPTCHA_SITE_KEY`, `RECAPTCHA_SECRET_KEY`, `COOKIE_SECRET`. The repo is now private (done 18 Dec 2026).

**Rotation (part B) is what actually fixes the leak.** Rewriting history (part C) only stops further copies and is required before the repo is ever made public (Phase 8).

---

## A. Deploy Phase 0 first

1. Generate a value for the new variable `PROXY_SHARED_SECRET`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
   That prints 64 characters. Use the same command for every secret below.
2. Add `PROXY_SHARED_SECRET` with the **same value** to **both** the Backend and Frontend Vercel projects.
   > ⚠ **Important:** if the Frontend deploys without it, the backend sees every customer as the Frontend server's single IP. They then share one quota of 10 bookings per hour.
3. Merge and deploy `upgrade/phase-0-security`: Backend first, then Frontend, then Admin.
4. Smoke test on production:
   - `POST <backend>/api/v1/admin/register` returns **404**.
   - Admin login still works.
   - Making a booking on the public site still works.

## B. Rotate secrets (in this order)

| # | Secret | Where | How |
|---|---|---|---|
| 1 | Unknown admins | Atlas → `admins` collection | Delete any account you did not create. Review Atlas **Project → Activity Feed / Access History** for unfamiliar IPs. |
| 2 | Mongo user | Atlas → Database Access | Create a **new** database user with a 64-char password. Update `MONGO_USER`, `MONGO_PASS` (and `MONGO_URI` if it embeds credentials) in Vercel → Backend. Redeploy and confirm the site works. **Then delete the old user.** |
| 3 | `JWT_SECRET` | Vercel → Backend | New 64-char value. Every admin is logged out once (expected). |
| 4 | `RECAPTCHA_SECRET_KEY` | Google reCAPTCHA admin console | Create a new v3 key pair for your domains. Set the secret in Vercel → Backend and the site key as `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` in Vercel → Frontend. The site key is baked in at build time, so redeploy the Frontend. Delete the old key pair. |
| 5 | `COOKIE_SECRET`, `RECAPTCHA_SITE_KEY` | Vercel → Backend | **Delete** both; the backend no longer uses them. |
| 6 | `NEXTAUTH_SECRET` | Vercel → Admin | Optional hardening: it was **not** leaked, but the current value is only 18 characters. New 64-char value logs admins out once. |
| 7 | Redeploy | Vercel | Redeploy any project whose variables changed. Vercel only applies changes on a new deployment. |

To create an admin later, run `npm run create-admin` locally with the production `MONGO_URI`, `MONGO_USER` and `MONGO_PASS` in your shell. The script shows the target host and asks you to type `yes` before writing.

## C. Purge `backend.zip` from git history

Do this **after** Phase 0 has been merged and pushed, and after part B.

### Option 1: git filter-repo (recommended; needs Python 3)
```bash
# 0. Install once (Python is not currently installed on this machine)
pip install git-filter-repo

# 1. Work on a fresh mirror clone, never on your working folder
git clone --mirror git@github.com-Bhavesh-Bhusare:Bhavesh-Bhusare/the-nail-cabin-be.git the-nail-cabin-be.git
cd the-nail-cabin-be.git

# 2. Remove the file from every commit on every branch and tag
git filter-repo --invert-paths --path backend.zip

# 3. Verify: both commands must print nothing
git log --all --oneline -- backend.zip
git rev-list --all --objects | grep -i "backend.zip"

# 4. filter-repo removes the remote on purpose; add it back and force-push
git remote add origin git@github.com-Bhavesh-Bhusare:Bhavesh-Bhusare/the-nail-cabin-be.git
git push --force --mirror origin
```

### Option 2: BFG Repo-Cleaner (needs Java, which is installed)
```bash
git clone --mirror git@github.com-Bhavesh-Bhusare:Bhavesh-Bhusare/the-nail-cabin-be.git the-nail-cabin-be.git
java -jar bfg.jar --delete-files backend.zip the-nail-cabin-be.git
cd the-nail-cabin-be.git
git reflog expire --expire=now --all && git gc --prune=now --aggressive
git push --force
```
BFG leaves the latest commit untouched by default. That's fine here, because `backend.zip` is already deleted in the current commits.

### After the force-push
1. **Re-clone** your working folder (`TheNailCabin/Backend`); old clones still contain the zip. Copy `.env` across by hand. Delete the old folder only after checking the new one runs.
2. Commit hashes change, so any open PRs or branches based on old commits must be recreated. In Phase 1 the monorepo import will use the rewritten history.
3. GitHub may still serve the old commits through cached views or PR refs. Ask **GitHub Support** to "remove cached views and run garbage collection" for the repository.
4. Anyone who cloned or forked the repo before the purge still has the zip. That is why part B matters more than part C.

## D. Checklist
- [x] Repo made private
- [ ] `PROXY_SHARED_SECRET` set in Backend **and** Frontend (Vercel)
- [ ] Phase 0 deployed and smoke-tested
- [ ] Unknown admins checked / removed; Atlas access reviewed
- [ ] New Mongo user; old user deleted
- [ ] `JWT_SECRET` rotated
- [ ] reCAPTCHA key pair replaced
- [ ] `COOKIE_SECRET` and `RECAPTCHA_SITE_KEY` removed from Backend env
- [ ] (optional) `NEXTAUTH_SECRET` rotated
- [ ] History purged, force-pushed, working folder re-cloned
- [ ] GitHub Support asked to clear cached views
