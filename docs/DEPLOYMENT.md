# Deployment (Vercel)

Three Vercel projects deploy from this one repository. Each project builds only its own folder.

| Vercel project | Root Directory | Framework preset | Production URL |
| --- | --- | --- | --- |
| Backend (`the-nail-cabin-be`) | `apps/backend` | Other (uses `apps/backend/vercel.json`) | https://the-nail-cabin-be.vercel.app |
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
   - Backend: `MONGO_URI`, `MONGO_USER`, `MONGO_PASS`, `JWT_SECRET`, `RECAPTCHA_SECRET_KEY`, `PROXY_SHARED_SECRET`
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

## Rollback

- **Instant Rollback:** project → Deployments → pick the last good production deployment → **Instant Rollback** (or "Promote to Production").
- Old repositories stay available (archive them on GitHub after the switch; don't delete them yet).

## Notes

- `apps/backend/vercel.json` uses the legacy `builds` key. Vercel still supports it but marks it deprecated; Vercel ignores dashboard build settings while it is present. Moving to zero-config Express is planned with the TypeScript backend (Phase 2).
- Secrets never go in the repository. Each app's `.env.example` documents every variable.
