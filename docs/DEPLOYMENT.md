# Deployment (Vercel)

Three Vercel projects deploy from this one repository. Each project builds only its own folder.

| Vercel project | Root Directory | Framework preset | Production URL |
| --- | --- | --- | --- |
| Backend (`the-nail-cabin-be`) | `apps/backend` | **Express** (from Phase 2; was Other) | https://the-nail-cabin-be.vercel.app |
| Public site (`the-nail-cabin`) | `apps/web` | Next.js | https://the-nail-cabin.vercel.app |
| Admin | `apps/admin` | Next.js | (admin URL) |

- **Production branch:** `main`. Every other branch and pull request gets a **preview** deployment.
- **Only changed apps deploy.** With "Skip deployment" on, a push that only touches `apps/admin` deploys only Admin. A change in `packages/shared` deploys all apps that depend on it.
- **Deploys are not atomic across apps.** API changes must stay backward-compatible for one release (the response-shape change in Phase 1 is: clients read both shapes).

## One-time switch from the old repositories

Do this for each of the three projects. Start with **Admin** (least critical), then Backend, then the public site. Production keeps serving the current deployment until a new one succeeds.

1. **Settings → Git → Connected Git Repository → Disconnect.**
2. On the same page, **Connect Git Repository** → GitHub → `Bhavesh-Bhusare/TheNailCabin`.
3. **Settings → Build and Deployment → Root Directory:** `apps/admin` (or `apps/backend`, `apps/web`).
   - Leave **"Include files outside the root directory in the Build Step"** on (the default). The apps import `packages/shared`.
   - Turn on **"Skip deployment"** (skip when nothing in this app or its dependencies changed).
4. **Settings → Build and Deployment:** leave Install / Build commands on their defaults. Node.js version: **22.x**.
5. **Settings → Environments → Production → Branch Tracking:** `main`.
6. **Environment variables** belong to the project, not to the repository, so they stay. Check the list against the app's `.env.example`:
   - Backend: `MONGO_URI`, `MONGO_USER`, `MONGO_PASS`, `JWT_SECRET`, `RECAPTCHA_SECRET_KEY`, `PROXY_SHARED_SECRET`, `PUBLIC_SITE_URL` (Phase 2), optional `RECAPTCHA_ALLOWED_HOSTNAMES`
   - Public site: `EXTERNAL_API_URL`, `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`, `PROXY_SHARED_SECRET`
   - Admin: `EXTERNAL_API_URL`, `NEXT_PUBLIC_API_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`
   - Do **not** set `NODE_ENV` in any project: Vercel sets it, and `NODE_ENV=production` at install time skips devDependencies, which the Next.js builds need.
   - Can be deleted: `NODE_ENV`, `COOKIE_SECRET`, `RECAPTCHA_SITE_KEY` (Backend); `RECAPTCHA_SECRET_KEY` (public site); `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`, `RECAPTCHA_SECRET_KEY` (Admin).

## First deploy: preview, then production

1. Push a branch (e.g. `upgrade/phase-1-tooling`). Each connected project builds a **preview**.
2. Check each preview:
   - Backend: `POST <preview>/api/v1/bookings/get-available-slots` with `{}` answers `422` in the new shape `{"success":false,"error":{"code":"VALIDATION_ERROR",...}}`.
   - Public site: the home page loads; picking a date shows slots (needs the preview URL in the reCAPTCHA key's domain list, or test on production after merge).
   - Admin: log in, open Appointments.
   - Function logs show JSON lines from pino (no file-system errors).
3. Merge the pull request into `main` → production deploys.

## Phase 2 go-live (booking engine)

The backend is now TypeScript and deploys with Vercel's **zero-config Express** support: Vercel finds `apps/backend/src/app.ts` (it imports `express` and `export default`s the app). `vercel.json` and `api/` are gone.

Order matters: the old backend can't create bookings once the old index is dropped, and the new backend can't create bookings while it still exists. Do steps 3–5 close together, at a quiet time.

1. **Backend project → Settings → Build and Deployment → Framework Preset: Express.** Leave Build/Output/Install commands on their defaults.
2. **Backend env var:** add `PUBLIC_SITE_URL` = `https://the-nail-cabin.vercel.app` (Production and Preview). Optional: `RECAPTCHA_ALLOWED_HOSTNAMES` (default `the-nail-cabin.vercel.app,localhost,127.0.0.1`).
3. **Preview check:** push `development`; open the backend preview `<preview>/api/v1/availability?date=<a date this week>`. Expect `{"success":true,"data":{"date":...,"slots":[...]}}` (the preview uses the database configured for Preview, so make sure that is not production if you don't want test bookings there).
4. **Migrate production data** (you run this, from your machine, with the production `MONGO_URI` in your shell only, never in a file):
   ```powershell
   $env:MONGO_URI = "<production uri>"   # plus MONGO_USER / MONGO_PASS if you use them
   npm run migrate:slots -w @nail-cabin/backend -- --dry-run
   ```
   Read the report. If it lists double bookings, cancel one of each pair in Admin and run the dry run again. Then run it without `--dry-run` and type `yes`.
5. **Merge `development` → `main`** right after step 4. All three apps deploy.
6. **Check production:** book a slot on the site (you get an `NC-XXXXXX` reference), see it in Admin, record a payment, mark it completed.
7. **A few days later**, when everything is fine: `npm run migrate:slots -w @nail-cabin/backend -- --finalize` renames `dailyslots` to `dailyslots_legacy` (kept; nothing is deleted).

**Rollback for Phase 2:** Instant Rollback the backend and public site (below), then put the old index back, in Atlas → Collections → bookings → Indexes, or mongosh: `db.bookings.createIndex({ dateId: 1, slotId: 1 }, { unique: true })`. The migration only *added* fields, so the old code reads the data unchanged. Bookings created by the new backend have no `dateId`/`slotId`: cancel or re-enter those before recreating the index (the index build fails on them otherwise).

## Rollback

- **Instant Rollback:** project → Deployments → pick the last good production deployment → **Instant Rollback** (or "Promote to Production").
- Old repositories stay available (archive them on GitHub after the switch; don't delete them yet).

## Notes

- Since Phase 2 the backend has no `vercel.json`: zero-config Express, entry `src/app.ts`. Locally it runs with `tsx` (`src/server.ts`).
- Secrets never go in the repository. Each app's `.env.example` documents every variable.
