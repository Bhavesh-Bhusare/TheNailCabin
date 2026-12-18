# The Nail Cabin: Upgrade Plan

> Companion to `docs/CODEBASE_OVERVIEW.md` (audit of 17 Dec 2026). Every item below traces back to a finding in that audit (§ numbers refer to it).
> Goal: fix what is broken and insecure, keep the **slot-based booking open every day**, and turn the project into a portfolio piece with measurable before/after results.

---

## 0. Instructions for Claude Code

Read this file and `docs/CODEBASE_OVERVIEW.md` in full before doing anything.

1. Work **one phase at a time**, in order. Phase 0 is urgent and comes first.
2. At the start of each phase, reply with a short plan: files to change, migrations, risks. **Wait for my approval** before writing code.
3. Work on a branch per phase (`upgrade/phase-0-security`, `upgrade/phase-1-tooling`, …). Small commits with conventional commit messages.
4. **Never connect to the production database.** Use local MongoDB (Docker) and seeded data only. Never print or commit secret values.
5. Never delete or rewrite existing booking, customer or payment records. Every schema change ships with a migration script that has a `--dry-run` mode and a rollback note.
6. At the end of each phase: run lint, type-check, tests and build for every app you touched, list exactly what I should test manually, then **stop and wait**.
7. Tick the checkboxes in this file as items are completed, and add a line to `docs/CHANGELOG.md`.
8. If anything here conflicts with the code or seems wrong, ask before deviating.

---

## 1. Decisions (answers to the audit's open questions)

These are working defaults. Edit any line before starting; Claude Code must follow what is written here.

| # | Topic | Decision |
|---|---|---|
| 1 | Booking model | **Keep slot-based booking, open every day.** Fixed-length slots generated per day; no service-duration scheduling. |
| 2 | Hours | Default 09:00–21:00 every day, **configurable per weekday from Admin** (open/closed flag + open and close time). |
| 3 | Slot length | 60 minutes default, configurable in Admin settings (applies to future dates only). |
| 4 | Capacity | 1 booking per slot (single chair). Model stores `capacity` so it can be raised later. |
| 5 | Holidays / leave | Admin can block a whole date or a time range on a date. Blocked slots never show. |
| 6 | Buffer between slots | 0 min default, configurable. |
| 7 | Lead time / horizon | Minimum 2 hours before slot start; bookable up to 60 days ahead. Both configurable. |
| 8 | Time zone | **Everything pinned to `Asia/Kolkata`**, on server and client. India-only mobile numbers. |
| 9 | Services | Customer may optionally pick the service they want (from an Admin-managed list) so the artist can prepare. It does **not** change slot length. |
| 10 | Payments | No online deposit in this upgrade. Admin keeps recording cash/UPI/card. Razorpay deposit is a stretch item (Phase 8). |
| 11 | Cancellation / reschedule | Customer can cancel or reschedule via a secure link up to **4 hours** before the slot. After that, only Admin can. |
| 12 | Payments vs status | A booking can have multiple payments. "Completed" is set explicitly by Admin; recording a payment no longer auto-completes. Payments are rejected on cancelled bookings. |
| 13 | Notifications | Email first (Resend): confirmation, cancellation, reschedule, 24 h reminder, admin new-booking alert. Email is optional for customers. WhatsApp behind the same interface, stretch item. |
| 14 | OTP | No OTP for now. Protection = reCAPTCHA v3 (strict) + rate limiting + max 2 active future bookings per mobile number. |
| 15 | Repo layout | Keep the three apps (Backend, Frontend, Admin) but put them in **one git monorepo** with npm/pnpm workspaces and a shared `packages/shared` (types, Zod schemas, constants). |
| 16 | Stack | Keep Express, MongoDB/Mongoose, Next.js 16 and Vercel. Migrate the Backend to **TypeScript** incrementally. Replace `moment` with `date-fns` + `date-fns-tz`. |
| 17 | Portfolio version | A demo deployment with seeded fake data and a read-only admin demo login. Real customer data never leaves the production DB. Business name/branding used only if the owner agrees; otherwise anonymise as "Studio Nails (demo)". |
| 18 | Admin creation | Removed from the API. Created only by a CLI script (`npm run create-admin`). |

---

## 2. Phase 0: Emergency security (do this first, also on the live site)

Fixes Top-10 #1, #2 and part of #8.

**Things only I (the owner/developer) can do. Claude Code should remind me, not attempt them:**
- [ ] Rotate **every** secret that was in `backend.zip`: MongoDB user password (create a new DB user, delete the old one), `JWT_SECRET`, `RECAPTCHA_SECRET_KEY`, `COOKIE_SECRET`. Use 64-character random values.
- [ ] Rotate `NEXTAUTH_SECRET` in Admin.
- [ ] Update the new values in Vercel environment settings and redeploy.
- [ ] Check MongoDB Atlas access logs and the `admins` collection for unknown admin accounts; delete any you did not create.
- [x] Make the `the-nail-cabin-be` GitHub repo private until history is cleaned. _(done 18 Dec 2026)_

**Code changes (Claude Code):**
- [x] Delete `POST /api/v1/admin/register` route and controller. Add `scripts/create-admin.ts` (prompts for name, email, password; enforces 12+ chars). _(written as `scripts/create-admin.js`; converted with the TS migration)_
- [x] Remove `Backend/backend.zip`; add `*.zip`, `.env*` (except `.env.example`) and `logs/` to `.gitignore`.
- [x] Write the exact `git filter-repo` commands to purge `backend.zip` from history in a doc for me to run (do not force-push yourself). _(see `docs/SECURITY_HISTORY_CLEANUP.md`)_
- [x] Frontend proxy: replace the catch-all with an **allow-list** of public endpoints only (availability, create booking, manage booking). Everything else returns 404. _(manage-booking endpoints are added to the list in Phase 2, when they exist)_
- [x] `express.json` / `urlencoded` limit → `100kb`.
- [x] Add `express-rate-limit`: login 5/15 min per IP+email; booking create 10/hour per IP; availability 60/min per IP. Set `trust proxy` to `1` (Vercel) instead of `true`. _(MongoDB-backed store; visitor IP via the Frontend proxy + `PROXY_SHARED_SECRET`; login counts failed attempts only)_
- [x] `mongoose.set("sanitizeFilter", true)` + Joi/Zod validation on login (email must be a string).
- [x] `requireAdmin`: also load the admin and reject if missing or `isActive === false`.
- [x] Error middleware: return generic messages for 500s (log details server-side only); stop echoing URLs in 404s. Remove `details: error.message` from the Admin proxy.
- [x] Remove the `x-proxy-data` JSON header parser.
- [x] Remove the hard-coded cookie secret; read from env (or remove cookie-parser if unused). _(cookie-parser removed: unused)_
- [x] `npm audit fix` in all three apps (minor bumps only; list anything that needs a major bump for my approval). _(Backend 26→4, Frontend 13→0, Admin 17→0; mongoose 7→9 deferred to Phase 2 as approved)_

---

## 3. Phase 1: Repo, tooling and local setup

Fixes Top-10 #6 (partly) and audit §3, §11.

- [x] Create a monorepo at the root: `apps/backend`, `apps/web` (Frontend), `apps/admin`, `packages/shared`. Preserve Backend and Frontend git history if possible (`git subtree` or `git filter-repo --to-subdirectory-filter`); document the steps. Add Admin as new history. _(`Bhavesh-Bhusare/TheNailCabin`; all three histories kept, Admin too; `backend.zip` stripped; steps in `docs/MONOREPO_MIGRATION.md`)_
- [x] Commit the currently uncommitted Backend work (stats controller etc.) as its own first commit. _(done in Phase 0: `ecfc90a`, pushed to `development`)_
- [x] `docker-compose.yml` with local MongoDB as a **replica set** (needed for transactions) + Mailpit for emails.
- [x] `.env.example` for every app, each variable documented. Frontend must default to the local backend, never production. _(both proxies fall back to `http://localhost:3500`)_
- [x] Remove unused env vars from apps that don't need them (reCAPTCHA in Admin, Google OAuth in Frontend).
- [x] Fix ESLint: flat config with `ignores` for `.next/`, `node_modules/`, `dist/`; `lint` script = `eslint .`. Add Prettier + Husky + lint-staged. _(eslint-config-next 16; backend and shared got configs too)_
- [x] Fix the Admin type error in `app/api/[...proxy]/route.ts` (Next 16 handler signature); make `next build` pass in both Next apps. _(done in Phase 0; both builds pass)_
- [x] Backend logging: replace file logging with `pino` to stdout (works on Vercel). Remove `/logs` stream. _(also logs why reCAPTCHA failed)_
- [x] Remove dead code and unused dependencies listed in audit §2 and §10 (dead `lib/auth.ts`, `proxy.ts` in Frontend, Admin copies of BookingForm/Navbar/Footer/mock.ts, 16 unused backend packages, second bcrypt lib). _(16 backend packages incl. `joi-password`, `next-auth` in web, reCAPTCHA in Admin)_
- [x] Single connection point to Mongo (remove the duplicate connect in `server.js`/`app.js`); stop swallowing `uncaughtException`.
- [x] Remove `connect-timeout` (Vercel enforces its own limits) or use it with `haltOnTimedout`. _(removed)_
- [x] Consistent API response shape: `{ success: true, data }` / `{ success: false, error: { code, message } }`. Shared types in `packages/shared`. _(error also carries `status`; backward-compatible)_
- [x] `npm run seed`: schedule settings, 6 services, 30 customers, ~120 bookings across past 30 and next 14 days, payments for completed ones. _(today's data model only: schedule settings and services arrive in Phase 2; ~115 bookings)_
- [x] GitHub Actions CI: install, lint, type-check, test, build for all apps on every PR. _(plus format check; backend tests started early (Phase 7 item))_
- [x] Root `README.md` skeleton (filled in Phase 8).

---

## 4. Phase 2: Slot booking engine (core redesign)

Fixes Top-10 #3, #4, #5, #7. Keeps slot-based booking for all days.

> **Status: done (18 Dec 2026), on `development`.** All of 4.2–4.8 implemented and tested. Deviations, for compatibility with existing records and the Admin app: the booking keeps its field names `bookingStatus`, `createdTimestamp`, `updatedTimestamp`, `cancelledTimestamp` (instead of `status`, `createdAt`, `updatedAt`, `cancelledAt`); time helpers are `todayIST`, `zonedDateTime`, `dayRange` in `packages/shared/src/time.ts`. Old endpoints remain as adapters until Phase 3. The migration must be run on production by the owner (see `docs/DEPLOYMENT.md` → Phase 2 go-live).

### 4.1 Why the current design breaks
- `DailySlot` documents are created lazily and `date` is not unique → duplicate day docs → double booking (§8).
- Cancelling never frees the slot (wrong field name + unique index still held) (§8).
- No transactions; "today" is UTC; any date can be booked (§8).

### 4.2 New design: computed slots + one unique index
Slots are **computed** from settings on each request. Nothing is written when a customer views a date. A booking holds a slot through a **partial unique index**, so cancelling releases it automatically.

**New/changed models**

```ts
// ScheduleSettings (single document)
{
  timezone: "Asia/Kolkata",
  slotMinutes: 60,
  bufferMinutes: 0,
  capacityPerSlot: 1,
  leadTimeMinutes: 120,
  horizonDays: 60,
  cancelCutoffMinutes: 240,
  weeklyHours: [ // index 0 = Sunday
    { day: 0, isOpen: true, open: "09:00", close: "21:00" }, ... ],
  updatedAt, updatedBy
}

// BlockedTime
{ date: "YYYY-MM-DD", start?: "HH:mm", end?: "HH:mm", reason?: string, createdBy }
// no start/end = whole day blocked

// Service (admin-managed, display + optional selection)
{ name, description, priceFrom, priceTo?, imageUrl?, isActive, sortOrder }

// Booking (changed)
{
  reference: "NC-7K3P9Q",        // unique, human-friendly
  bookingDate: "YYYY-MM-DD",     // IST calendar date
  startTime: "HH:mm", endTime: "HH:mm",
  startsAt: Date,                // UTC instant, for sorting/reminders
  seat: 1,                       // for capacity > 1 later
  customerId, serviceId?,
  status: "confirmed" | "completed" | "cancelled" | "no_show",
  holdsSlot: boolean,            // true unless cancelled
  manageTokenHash: string,       // sha256 of the token in the customer link
  source: "online" | "admin",
  notes?, cancelledAt?, cancelledBy?: "customer" | "admin",
  rescheduledFrom?: { bookingDate, startTime },
  reminderSentAt?, createdAt, updatedAt
}
// Unique partial index — the double-booking guarantee:
// { bookingDate: 1, startTime: 1, seat: 1 }, unique, partialFilterExpression: { holdsSlot: true }

// Payment (changed): multiple per booking; paymentMode: cash | upi | card; amount > 0 (integer rupees);
// paymentStatus stays for future online payments.
```

### 4.3 Availability rules (server-side, in `Asia/Kolkata`)
`GET /api/v1/availability?date=YYYY-MM-DD` returns slots with `status: "available" | "booked" | "past" | "blocked"`.
- Reject dates before today (IST) or beyond `horizonDays`.
- Closed weekday → empty list with `closed: true`.
- Generate slots from `open` to `close` stepping by `slotMinutes + bufferMinutes`; last slot must end by `close`.
- Mark slots starting before `now + leadTimeMinutes` as `past`.
- Remove/mark slots overlapping `BlockedTime`.
- Mark slots with `capacityPerSlot` active bookings as `booked`.
- **No database writes.**

### 4.4 Create booking
`POST /api/v1/bookings` with `{ date, startTime, name, mobile, email?, serviceId?, captchaToken }`.
1. Validate with the shared Zod schema (mobile `^[6-9]\d{9}$`, name 2–50, email optional but valid).
2. Verify reCAPTCHA: `success`, score ≥ 0.5, **`action === "create_booking"`, `hostname` in allow-list**.
3. Recompute availability for that date; reject if the slot isn't `available` (400 with a clear reason).
4. Enforce max 2 active future bookings per mobile.
5. In a **transaction**: upsert customer by mobile (update name/email if changed), insert booking with `holdsSlot: true`, generate `reference` and manage token.
6. Duplicate-key error on the partial index → **409 `SLOT_TAKEN`** "Sorry, this slot was just booked. Please pick another."
7. Respond `201 { reference, manageUrl, date, startTime }`. Queue the confirmation email (Phase 5).

### 4.5 Status changes, cancel, reschedule
- Status machine: `confirmed → completed | cancelled | no_show`. `completed`, `cancelled`, `no_show` are terminal (Admin can undo `no_show` → `confirmed` within 24 h).
- Cancel (admin, or customer before cutoff): set `status: cancelled`, `holdsSlot: false`, `cancelledAt/By` — slot is free immediately.
- Reschedule: in one transaction, check the new slot, update date/time on the same booking (keeps reference), store `rescheduledFrom`. Duplicate-key → 409.
- Fix the `PaymentModel` ReferenceError (§8); completing no longer crashes.
- `add-payment`: reject on cancelled bookings; validate amount is a positive number.

### 4.6 Migration of existing data
`scripts/migrate-to-computed-slots.ts` with `--dry-run`:
- For each booking: copy `bookingDate/startTime/endTime` (already denormalised), compute `startsAt`, set `holdsSlot = status !== "cancelled"`, generate `reference`, set `seat: 1`, `source: "online"`.
- Report any conflicts (two non-cancelled bookings on the same date+time from the duplicate-DailySlot bug) **before** creating the unique index; list them for me to resolve manually.
- Create `ScheduleSettings` with current hours (09:00–21:00, 60 min, every day open).
- Leave `dailyslots` collection untouched (renamed to `dailyslots_legacy`); drop only after I confirm.

### 4.7 Time zone everywhere
- Shared helpers in `packages/shared/time.ts` (`nowIST()`, `todayIST()`, `toIST()`, `istDayRange(date)`), built on `date-fns-tz`.
- Fix `get-today-booking`, dashboard stats, month boundaries and earnings buckets to use IST (§8, Top-10 #7). Exclude cancelled from "today's appointments".
- Never use `new Date("YYYY-MM-DD")` for display; format date strings directly.

### 4.8 Tests for this phase (required)
- Slot generation: open/closed weekdays, buffer, last-slot cutoff, lead time, horizon, blocked whole day and range.
- IST boundaries: requests at 23:59 and 00:01 IST, and at 05:00 IST (UTC previous day).
- **Concurrency:** 10 parallel create requests for one slot → exactly 1 succeeds, 9 get 409.
- Cancel frees the slot; rebooking the same slot succeeds.
- Reschedule conflict returns 409; success keeps the reference.
- Status machine and payment rules.
- Migration script on a fixture DB including a duplicate-DailySlot conflict.

---

## 5. Phase 3: Public site and booking flow

Fixes Top-10 #9 and part of #10.

- [ ] Rewrite `BookingForm` against the new API: no `dateId`; React Query key = `["availability", date]`; invalidate after booking and on 409.
- [ ] Shared Zod schema + `react-hook-form` resolver: inline errors for name, mobile, email.
- [ ] Calendar: today (IST) selectable; dates beyond horizon and closed weekdays disabled; default to the first date with free slots.
- [ ] Slot grid: show `booked`/`past`/`blocked` with text, not only `disabled`; `aria-pressed` on the selected slot; `aria-live` region for loading/results.
- [ ] Loading skeleton, error state with retry, empty state ("No slots left on this day — try {next open date}").
- [ ] Optional service dropdown (from `GET /api/v1/services`).
- [ ] Show the backend's error message in toasts (`SLOT_TAKEN`, invalid mobile, etc.).
- [ ] React Query: `retry: 1` for availability; no retry for mutations.
- [ ] **Confirmation page** `/booking/[reference]` (via manage token): date, time, service, address with map link, add-to-calendar (.ics), manage link.
- [ ] **Manage booking page** `/manage?token=…`: view, cancel, reschedule (before cutoff), with clear policy text.
- [ ] Consent line under the form ("We use your number only to manage this booking") + link to a `/privacy` page.
- [ ] Load reCAPTCHA **only on the booking section** (when it enters the viewport or the user focuses the form), not in the root layout.

---

## 6. Phase 4: Admin app

Fixes Top-10 #6 and §9 S7–S8.

**Auth and stability**
- [ ] NextAuth session `maxAge` equal to backend token lifetime (8 h); on any 401 from the proxy, sign out and redirect to login with a message.
- [ ] Fix `authorize()` to read the correct admin id field.
- [ ] Middleware protects **all** routes except `/` and `/api/auth/*`.
- [ ] Replace `redirect()` in the login handler with `router.push`.
- [ ] Remove the reCAPTCHA provider; `noindex` metadata; own title/description.

**Fix broken links and screens**
- [ ] `/booking/:id` links → `/appointments/:id`.
- [ ] Build `/customers/[id]`: profile, bookings history, total spent, notes.
- [ ] Build `/settings` (see below) and `/profile` (change password), or remove the links.
- [ ] Appointment detail: proper 404/error state instead of infinite skeleton; roll back optimistic status on failure.
- [ ] Server-side pagination, search and filters for appointments and customers (backend endpoints get `page`, `limit`, `q`, `status`, `from`, `to`).
- [ ] Fix "Total Revenue" to sum all payments.

**New features**
- [ ] **Calendar view** (day and week) of bookings, colour-coded by status; click to open.
- [ ] **Create booking from Admin** (walk-ins / phone bookings), using the same availability rules; `source: "admin"`.
- [ ] Reschedule and cancel from the appointment page.
- [ ] **Settings page:** weekly hours per weekday, slot length, buffer, lead time, horizon, cancel cutoff; blocked dates/ranges list with add/remove.
- [ ] **Services page:** CRUD + sort order + active toggle.
- [ ] Stats in IST; add no-show rate, bookings this week, busiest slots heatmap (day × hour).
- [ ] Notification bell: new online bookings since last visit.

---

## 7. Phase 5: Notifications

Fills the biggest product gap (§12).

- [ ] `NotificationService` interface with `EmailProvider` (Resend in prod, Mailpit locally) and a stub `WhatsAppProvider` (Interakt/Gupshup) for later.
- [ ] Customer emails (only if email given): confirmation with .ics, reschedule, cancellation, 24 h reminder.
- [ ] Admin email on every new online booking and customer cancellation.
- [ ] Reminder job: Vercel Cron hitting a protected `POST /api/v1/jobs/send-reminders` every 30 min (secret header); idempotent via `reminderSentAt`.
- [ ] Notification log collection for debugging (no message bodies with PII beyond what's needed).
- [ ] Email templates with the studio branding; plain-text fallback.

---

## 8. Phase 6: Performance, accessibility, SEO

Fixes Top-10 #10. Targets: **Lighthouse ≥ 90 in all four categories on mobile**.

**Performance**
- [ ] Make `app/page.tsx` a Server Component; only the booking form, navbar menu and gallery lightbox are client components.
- [ ] Lazy-load reCAPTCHA (Phase 3) — the main cause of 10 s TBT.
- [ ] Load fonts with `next/font` (fix the undefined Geist variables).
- [ ] Gallery: local/owned images (or Cloudinary) with `placeholder="blur"`, correct `sizes`; remove the duplicate image.
- [ ] Preconnect only where still needed.

**Accessibility**
- [ ] Fix primary button contrast (WCAG AA); accessible names on social icons and Admin icon buttons.
- [ ] One `<h1>` per page (hero), navbar brand not a heading; `lang="hi"` on Hindi text.
- [ ] Keyboard pass on the whole booking flow.

**SEO / local business**
- [ ] `metadataBase`, canonical, Open Graph + Twitter images.
- [ ] `NailSalon` JSON-LD: name, address, geo, opening hours (generated from `ScheduleSettings`), phone, price range.
- [ ] `robots.txt`, `sitemap.xml`, custom favicon, descriptive alt text, section ids for in-page links.
- [ ] Replace placeholder phone, reviews and social links with real ones (from me) or clearly mark the demo as demo.
- [ ] Footer links working; copyright year dynamic.

---

## 9. Phase 7: Tests, CI and observability

- [ ] Backend: Vitest + supertest + `mongodb-memory-server` (replica set mode) — all Phase 2 tests plus auth, rate limits, admin endpoints.
- [ ] Frontend/Admin: React Testing Library for BookingForm, slot grid, manage page, settings form.
- [ ] Playwright e2e: (1) customer books → confirmation page; (2) admin sees it on calendar → records payment → completes; (3) customer cancels via link → slot free again; (4) two browsers race for one slot → one gets the friendly 409.
- [ ] Lighthouse CI in GitHub Actions with budgets (perf ≥ 90 mobile).
- [ ] Dependabot for all workspaces.
- [ ] Sentry (free tier) for Backend and both Next apps; `/health` endpoint; uptime check.

---

## 10. Phase 8: Portfolio packaging

- [ ] **Demo deployment** separate from production: own Vercel projects and MongoDB database, seeded data, nightly reset job.
- [ ] "Try admin demo" login on the demo login page with a read-only `demo` role (backend rejects writes for it, except on demo data reset).
- [ ] Anonymise per Decision 17 if the owner doesn't approve public branding.
- [ ] Root `README.md`: the client story (problem → what I built → results), live demo + demo logins, GIF of booking and the admin calendar, architecture diagram (Mermaid), data model diagram, **how double booking is prevented** (partial unique index + transaction + concurrency test), IST handling, security fixes summary, before/after table, local setup (`docker compose up`, `npm run seed`), tests.
- [ ] `docs/CHANGELOG.md` complete.
- [ ] Stretch: Razorpay deposit (test mode) with webhook-confirmed bookings; WhatsApp reminders; Google reviews embed.

---

## 11. Before / after scorecard

Fill the "After" column at the end of Phase 8 using the same method as audit §13 (production build, Lighthouse 12, default throttling).

| Metric | Before (17 Dec 2026) | After |
|---|---|---|
| Lighthouse Performance (mobile / desktop) | 52 / 65 | |
| Lighthouse Accessibility | 93 / 93 | |
| Lighthouse Best Practices | 75 / 74 | |
| Lighthouse SEO | 100 / 100 | |
| Total Blocking Time (mobile) | 10,210 ms | |
| Time to Interactive (mobile) | 16.4 s | |
| LCP (mobile) | 3.9 s | |
| Known vulnerable dependencies | 56 (9 critical) | |
| Automated tests | 0 | |
| Critical security issues | 2 | |
| Double-booking paths | 2 (duplicate day docs, non-atomic check) | |
| Admin production build | Fails type-check | |

---

## 12. Traceability: audit Top 10 → phase

| Audit # | Issue | Fixed in |
|---|---|---|
| 1 | Open admin registration | Phase 0 |
| 2 | Secrets committed to GitHub | Phase 0 (+ my manual rotation) |
| 3 | Cancel never frees the slot; no reschedule | Phase 2 (4.5) |
| 4 | Booking integrity / duplicate day docs / any date bookable | Phase 2 (4.2–4.4) |
| 5 | "Completed" crash; payments on cancelled bookings | Phase 2 (4.5) |
| 6 | Admin app unshippable | Phase 1 + Phase 4 |
| 7 | Time zones | Phase 2 (4.7) |
| 8 | API hardening and vulnerable deps | Phase 0 + Phase 1 |
| 9 | Public booking-form defects | Phase 3 |
| 10 | Performance, a11y, SEO baseline | Phase 3 + Phase 6 |
