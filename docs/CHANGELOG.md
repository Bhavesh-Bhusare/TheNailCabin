# Changelog

All notable changes to The Nail Cabin, by upgrade phase. See `docs/UPGRADE_PLAN.md`.

## Phase 1: Repo, tooling and local setup (18 Dec 2026)

Branch: `upgrade/phase-1-tooling` in the new monorepo `Bhavesh-Bhusare/TheNailCabin`.

### Repository
- **Monorepo:** `apps/backend`, `apps/web`, `apps/admin`, `packages/shared` with npm workspaces and one lockfile. All three histories kept; `backend.zip` stripped from history (`docs/MONOREPO_MIGRATION.md`).
- **Local setup:** `docker compose up -d` (MongoDB replica set + Mailpit), documented `.env.example` per app, `npm run seed` (local databases only).
- **Tooling:** ESLint flat configs everywhere, Prettier (one formatting commit, hidden from blame), Husky + lint-staged pre-commit, LF line endings.
- **CI:** GitHub Actions runs format, lint, type-check, tests and builds on every pull request.
- **Docs:** root `README.md`, `docs/DEPLOYMENT.md` (switching the Vercel projects to the monorepo).

### Backend
- **API:** one response shape, `{ success: true, data }` / `{ success: false, error: { code, message, status } }`, from `packages/shared`. Backward-compatible with the deployed sites.
- **Fix:** marking a booking "completed" crashed with a 500 (`PaymentModel` was never imported).
- **Fix:** invalid booking id, booking not found and invalid date returned 500; now 400 / 404.
- Bot-check failures are `403 CAPTCHA_FAILED` on both public endpoints (create-booking returned 400).
- Logging with pino to stdout (no more file at the drive root); reCAPTCHA failures log Google's reason, never the secret.
- One MongoDB connection, retried after a failure; crashes exit instead of being swallowed; graceful shutdown.
- Removed `connect-timeout`, `nodemon` (now `node --watch`) and 16 unused packages. Known vulnerabilities in the whole repo, dev tools included: 2 (mongoose 7 → 9 in Phase 2).
- TypeScript tooling (`tsx`, strict `tsconfig`); `create-admin` and `seed` are TypeScript.
- Tests: Vitest + supertest + in-memory MongoDB replica set: 18 tests (Phase 0 security checks + booking flow).

### Public site
- Shared types for slots; name and mobile rules in the form; error toasts show the API's message (e.g. "Slot unavailable").
- Removed dead NextAuth/Google code and the `next-auth` dependency.

### Admin
- Fix: the session's admin id was empty (read `_id`, the API sends `id`).
- Removed reCAPTCHA (unused) and copies of public-site components; lint errors fixed (`any`, effects that copy state).

### Environment variables
- Removed: `COOKIE_SECRET`, `RECAPTCHA_SITE_KEY` (Backend); `RECAPTCHA_SECRET_KEY` (web); reCAPTCHA keys (Admin).
- New, optional: `LOG_LEVEL` (Backend).

## Phase 0: Emergency security (18 Dec 2026)

Branches: `upgrade/phase-0-security` in Backend, Frontend and Admin. Merged and deployed 18 Dec 2026.

### Backend
- **Security:** Removed public `POST /api/v1/admin/register`. Admins are created with `npm run create-admin` (12+ char password, shows the target DB host, asks for confirmation).
- **Security:** Removed `backend.zip` (it contained `.env`). `.gitignore` now covers `*.zip`, `.env*` and `logs/`. History purge steps are in `docs/SECURITY_HISTORY_CLEANUP.md`.
- **Security:** Rate limits are stored in MongoDB and shared across serverless instances:
  - login: 5 failed attempts per 15 min per email + IP
  - booking create: 10 per hour per IP
  - availability: 60 per minute per IP
- **Security:** The real visitor IP is accepted from the Frontend proxy only with `PROXY_SHARED_SECRET`. `trust proxy` changed from `true` to `1`.
- **Security:** Request body limit lowered from 512 MB to 100 KB.
- **Security:** Login input must be strings (Joi). Mongoose `sanitizeFilter` enabled.
- **Security:** `requireAdmin` rejects tokens of deleted or inactive admins.
- **Security:** 5xx responses return a generic message (details stay in server logs). 404s no longer echo the URL.
- **Removed:** the unused `x-proxy-data` header parser and `cookie-parser` (which had a hard-coded secret).
- **Dependencies:**
  - `npm audit fix`: 26 → 4 known vulnerabilities.
  - `bcrypt` replaced with `bcryptjs`; existing hashes verified.
  - Unused `mongodb` package removed.
  - Remaining: mongoose 7 → 9 (Phase 2) and unused `joi-password` (Phase 1).

### Frontend
- **Security:** The API proxy is now an allow-list. Only `get-available-slots` and `create-booking` are forwarded; everything else returns 404.
- The proxy forwards the visitor IP with the shared secret, caps bodies at 100 KB (JSON only) and returns a clean 502 when the backend is down.
- **Dependencies:** `npm audit fix`: 13 → 0 vulnerabilities (Next 16.0.10 → 16.5.3).

### Admin
- Now under git (baseline commit `7ea7aa9`).
- **Security:** The proxy no longer returns `details: error.message` to the browser.
- **Fix:** The route handler signature now matches Next 16, so `next build` passes (it failed before).
- **Dependencies:** `npm audit fix` and removal of unused `@auth/core`: 17 → 0 vulnerabilities.

### New environment variable
- `PROXY_SHARED_SECRET`: same value in Backend **and** Frontend.
