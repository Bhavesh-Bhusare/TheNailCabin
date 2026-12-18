# Changelog

All notable changes to The Nail Cabin, by upgrade phase. See `docs/UPGRADE_PLAN.md`.

## Phase 2: Slot booking engine (18 Dec 2026)

Double booking is now impossible, cancelling frees the slot, and "today" is IST everywhere.

### Booking engine (backend)
- Slots are **computed** from schedule settings on each request (`GET /api/v1/availability?date=`): 09:00–21:00 every day, 60 min, 2 h minimum notice, up to 60 days ahead. Viewing slots writes nothing.
- One **partial unique index** (`bookingDate + startTime + seat`, only for bookings that hold their slot) makes double booking impossible, even for simultaneous requests: the loser gets `409 SLOT_TAKEN` "Sorry, this slot was just booked. Please pick another."
- `POST /api/v1/bookings`: validated (Zod), reCAPTCHA checked for action `create_booking` and our hostname, customer + booking written in one transaction, max 2 upcoming bookings per mobile. Returns a reference (`NC-7K3P9Q`) and a private manage link.
- Cancel (`holdsSlot: false`, slot free immediately) and reschedule (same booking and reference) for admins and, through the manage link, for customers until 4 h before. The customer page for this arrives in Phase 3.
- Status rules: `confirmed → completed | cancelled | no_show`; completing needs a payment; no-show only after the start, undoable within 24 h. Several payments per booking; none on cancelled bookings; amounts are whole rupees above 0.
- Blocked days and time ranges; services list (`GET /api/v1/services`).
- Today's appointments, dashboard and earnings use IST day and month boundaries; cancelled bookings are no longer in today's list.
- Old endpoints (`get-available-slots`, `create-booking`) still work on top of the new engine, for open pages during the deploy. Removed in Phase 3.

### Code
- Backend rewritten in **TypeScript** (`apps/backend/src`), Joi → Zod, mongoose 7 → 9, moment / axios / http-errors / joi removed. `npm audit`: 0 vulnerabilities.
- `packages/shared` is TypeScript: schemas, IST time helpers, API types shared by all apps.
- Deploys as zero-config Express on Vercel (`vercel.json` removed).
- 87 automated tests (51 backend incl. the 10-parallel-bookings race and the migration, 36 shared).

### Data migration
- `npm run migrate:slots` (`--dry-run`, asks for "yes"): adds the new fields to existing bookings without changing existing ones, stops and lists any old double bookings, swaps the old index for the new ones, creates the schedule settings. `--finalize` keeps `dailyslots` as `dailyslots_legacy`. Rollback note in `docs/DEPLOYMENT.md`.
- `npm run seed` now creates schedule settings, 6 services, 30 customers, ~120 bookings, payments and a blocked day.

### Public site
- The booking form uses the new endpoints: booked / unavailable times are shown as such, closed days say why, an error shows a "Try again" button instead of loading forever, today can be booked, and the success screen shows the booking reference. Optional email field.
- The proxy allow-list has the new public endpoints (availability, services, bookings, manage link).

### Environment variables
- Backend: `PUBLIC_SITE_URL` (new), `RECAPTCHA_ALLOWED_HOSTNAMES` (optional).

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
