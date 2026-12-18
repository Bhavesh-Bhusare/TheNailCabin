# The Nail Cabin: Codebase Overview

> Audit date: 17 Dec 2026. Scope: the whole `TheNailCabin/` folder (Backend, Frontend, Admin).
> This is a read-only review. No code was changed. Every claim cites a file and line so you can check it.
> Environment variable **names** appear below. Their **values** were never printed or copied.

---

## 1. Summary

**The Nail Cabin** is the booking website for a single nail-art studio in Malad West, Mumbai (India, INR, IST). It has three separate apps:

| App | Who uses it | What it does |
|---|---|---|
| **Frontend** (public site) | Customers | One-page marketing site (hero, about, services, gallery, reviews, contact) with a booking form: pick a date, pick a 1-hour slot, enter name and mobile, confirm. |
| **Admin** (back office) | The studio owner/artist | Email/password login, dashboard (revenue stats, earnings chart, today's appointments), appointment list and detail (change status, record a payment), customer list with lifetime bookings and revenue. |
| **Backend** (REST API) | Both apps | Express + MongoDB API. Generates slots per day, creates bookings, records payments, computes stats. Protected by reCAPTCHA v3 (public) and a JWT (admin). |

### Main user journeys

1. **Customer books.** The customer opens the site, scrolls to *Book Your Appointment*, picks a date, sees twelve 1-hour slots (09:00–21:00), picks a free one, types name and Indian mobile number, then submits. A toast says "Booking confirmed!". No confirmation screen, email, SMS or WhatsApp follows.
2. **Customer calls.** The *Call Now* button dials `businessInfo.phone`, which is a placeholder number (`Frontend/mock.ts:207`).
3. **Admin logs in.** NextAuth Credentials calls the backend's `/admin/login`. The backend JWT is stored inside the NextAuth session.
4. **Admin reviews the day.** The dashboard shows totals, today's revenue, month-on-month growth, an earnings line chart and today's bookings.
5. **Admin completes an appointment.** The admin opens the appointment and enters amount + mode (cash/UPI/card). The backend saves a Payment and auto-marks the booking `completed`.
6. **Admin cancels.** The admin sets status to `cancelled`. This is *meant* to free the slot, but it does not (see §8).

There is **no** customer account, self-service cancel or reschedule, service selection, artist selection, deposit or online payment, or notification of any kind.

---

## 2. Tech stack

### Frontend (`Frontend/`)
| Area | Choice (installed version) |
|---|---|
| Framework | Next.js **16.0.10** (App Router, Turbopack), React **19.2.3**, TypeScript 5.9.3 (`strict: true`) |
| Styling/UI | Tailwind CSS 4.1.18, shadcn/ui (Radix primitives), lucide-react, tw-animate-css, sonner (toasts) |
| Data/forms | TanStack Query 5.90.12, axios 1.13.2, react-hook-form 7.68.0, date-fns 4.1.0, react-day-picker 9.12.0 |
| Installed but unused | zod 4.1.13, @hookform/resolvers, next-auth 4.24.13 (only in dead `lib/auth.ts` and `proxy.ts`), next-themes |
| Bot protection | react-google-recaptcha-v3 1.11.0 (Google reCAPTCHA **v3**, score-based) |
| Images | `next/image` with remote Unsplash / Pexels stock photos (`next.config.ts`) |

### Admin (`Admin/`)
| Area | Choice (installed version) |
|---|---|
| Framework | Next.js **16.1.1**, React 19.2.3, TypeScript 5.9.3 |
| Auth | next-auth **4.24.13** (Credentials provider, JWT session). `@auth/core` 0.34 is also installed and unused |
| UI | Same shadcn/Tailwind 4 stack, plus @tanstack/react-table 8.21.3 and recharts 2.15.4 |
| Forms | react-hook-form + zod 4 (login form only) |
| Also loaded for no reason | `GoogleReCaptchaProvider` (`Admin/app/queryProvider.tsx:13`) |

### Backend (`Backend/`)
| Area | Choice (installed version) |
|---|---|
| Runtime | Node.js (ESM, top-level await). Local Node is v22.14.0 |
| Framework | Express **4.22.1**, helmet 7.2, compression, cors, cookie-parser, connect-timeout, morgan |
| Database | **MongoDB** via Mongoose **7.8.8** (likely Atlas: the connection uses `retryWrites` / `w: majority`) |
| Validation | Joi 17.13 (2 schemas only) |
| Auth | jsonwebtoken 9 (HS256, 5 h expiry), bcrypt 5.1 |
| Dates | moment 2.30 (moment-timezone is installed but **never used**) |
| Unused dependencies | atomic-sleep, basic-auth, bcryptjs, express-http-context, express-http-proxy, joi-objectid, joi-oid, joi-password, js-sha512, lodash, md5, moment-timezone, mongodb, nanoid, dotenv-defaults, dotenv-expand |

### Hosting and third parties
| Concern | Status |
|---|---|
| Backend hosting | **Vercel** serverless (`Backend/vercel.json` → `api/index.js`). The production URL appears in `Frontend/.env` |
| Frontend/Admin hosting | No config in the repo. Assumed Vercel (create-next-app defaults) |
| Database | MongoDB (connection string only in `.env`) |
| Bot protection | Google reCAPTCHA v3: the site key is in the browser and the secret is verified server-side (`Backend/services/captcha.service.js`) |
| Payments | **None online.** The admin records cash/UPI/card payments manually |
| Email / SMS / WhatsApp | **None** |
| Image storage | **None.** Gallery images are hard-coded stock URLs |
| Maps | **None** (the address is text; a `plusCode` exists in `mock.ts` but is unused) |
| Analytics | **None** |
| Fonts | Google Fonts load only through reCAPTCHA. The `--font-geist-*` CSS vars point at fonts that are never loaded (`Frontend/app/globals.css:7`) |

### Version control state (important)
- `Backend/` and `Frontend/` are **separate git repos** pushed to GitHub (`the-nail-cabin-be`, `the-nail-cabin`).
- **`Admin/` is not under version control at all.**
- `Backend/` has **uncommitted work** that Admin depends on: `controllers/stats.controller.js` is untracked, and admin routes, today's bookings, update-status and payment changes are modified but not committed. If Vercel deploys from git, production is missing these endpoints.
- The root folder is not a repo, so this `docs/` folder is not tracked anywhere yet.

---

## 3. Running it locally

### Prerequisites
- Node 20+ (tested with 22.14) and npm 10.
- A MongoDB instance you own. **Do not use the production URI.** See the warning below.
- A reCAPTCHA v3 key pair whose allowed domains include `localhost`.

### Steps
```bash
# 1. Backend (port 3500)
cd Backend
npm install
# create .env (see variables below)
npm run dev            # nodemon server.js -> "Express is live on 3500"

# 2. Create the first admin (the register endpoint is open; see §9)
curl -X POST http://localhost:3500/api/v1/admin/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Admin","email":"admin@example.com","password":"change-me"}'

# 3. Public site (port 3000)
cd ../Frontend
npm install
# .env: EXTERNAL_API_URL=http://localhost:3500
npm run dev

# 4. Admin (must use another port, because both Next apps default to 3000)
cd ../Admin
npm install
# .env: NEXTAUTH_URL / NEXT_PUBLIC_API_URL = http://localhost:3001, EXTERNAL_API_URL=http://localhost:3500
npx next dev -p 3001
```

### Environment variables (names only)

| App | Variable | Used by | Notes |
|---|---|---|---|
| Backend | `NODE_ENV`, `PORT` | `app.js`, `server.js` | `PORT` defaults to 3500 |
| Backend | `MONGO_URI`, `MONGO_USER`, `MONGO_PASS` | `config/mongo.js` | |
| Backend | `JWT_SECRET` | `services/jwt.service.js`, `middlewares/adminAuth.middleware.js` | Current value is short (18 chars) |
| Backend | `RECAPTCHA_SECRET_KEY` | `services/captcha.service.js` | |
| Backend | `RECAPTCHA_SITE_KEY`, `COOKIE_SECRET` | nothing | Unused. The cookie secret is hard-coded instead (`app.js:39`) |
| Frontend | `EXTERNAL_API_URL` | `app/api/[...proxy]/route.js` | Server-only |
| Frontend | `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` | `app/queryProvider.tsx` | Public by design |
| Frontend | `RECAPTCHA_SECRET_KEY` | nothing | Unused; should not be in this app |
| Frontend | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | dead `lib/auth.ts` | Not set; file is unused |
| Admin | `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | `lib/auth-options.ts` | |
| Admin | `EXTERNAL_API_URL` | `app/api/[...proxy]/route.ts` | Backend base URL |
| Admin | `NEXT_PUBLIC_API_URL` | every admin page + `authorize()` | Points at **the Admin app itself** so calls go through its proxy |
| Admin | `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`, `RECAPTCHA_SECRET_KEY` | provider only / nothing | Not needed in Admin |

### What is broken or risky in setup today
1. **No `.env.example`** in any app, and no README beyond the create-next-app boilerplate.
2. **`Frontend/.env` points at the production backend.** Running the public site locally makes real calls. `get-available-slots` *writes* a `DailySlot` document to the production database for every new date you click.
3. **The Backend writes logs to the drive root.** `fs.createWriteStream("/logs")` (`Backend/app.js:55`) has already created `D:\logs` on this machine. On Vercel the filesystem is read-only outside `/tmp`, so this stream will error. Check the Vercel logs.
4. **Port clash.** Frontend and Admin both default to `:3000`, and `Admin/.env` assumes `:3000`.
5. **`npm run lint` is broken in both Next apps.** Next 16 removed `next lint`. Running `eslint .` directly reports **14,733 problems** because the flat config (`eslint.config.mjs`) has no `ignores` and lints `.next/`. On source folders only: Frontend 1 error and 1 warning, Admin 4 errors and 7 warnings.
6. **Admin type error.** `tsc --noEmit` fails: the route handler signature `handleRequest(req, res: NextResponse)` (`Admin/app/api/[...proxy]/route.ts:7`) does not match Next 16's `(req, context)` contract. `next build` runs the same type check, so **the Admin production build very likely fails**. I could not verify this without writing a build into the repo. The Frontend type-checks and builds cleanly.
7. **No seed data and no way to create an admin** except the open `/register` endpoint.
8. **Both `server.js` and `app.js` connect to Mongo** at import time. If Mongo is unreachable, the server never starts, and `uncaughtException` is swallowed (`server.js:18`).

---

## 4. Project structure

```
TheNailCabin/
├── Backend/                      Express + Mongoose REST API (git repo: the-nail-cabin-be)
│   ├── api/index.js              Vercel serverless entry (exports app)
│   ├── server.js                 Local entry: connects Mongo, starts HTTP on PORT
│   ├── app.js                    Express app: middleware, routes, error handlers, file logging
│   ├── config/mongo.js           Cached Mongoose connection (serverless-friendly)
│   ├── routes/                   booking.routes.js (/api/v1/bookings), admin.routes.js (/api/v1/admin)
│   ├── controllers/              Request handlers: booking, slot, payment, customer, admin, stats
│   ├── services/                 captcha (reCAPTCHA verify), slot (generate day), customer (find-or-create), jwt, payment (unused)
│   ├── models/                   Mongoose schemas: Admin, Customers, DailySlot, Booking, Payment
│   ├── middlewares/              requireAdmin (JWT), validate (Joi), error handlers, x-proxy-data parser (unused)
│   ├── validators/validation.js  Joi schemas for get-slots and create-booking
│   ├── backend.zip               ⚠ Committed archive of the backend INCLUDING .env
│   └── vercel.json               Route everything to api/index.js
├── Frontend/                     Public marketing + booking site, Next 16 (git repo: the-nail-cabin)
│   ├── app/layout.tsx            Root layout: Navbar, Footer, Toaster, providers, metadata
│   ├── app/page.tsx              Entire one-page site ("use client")
│   ├── app/queryProvider.tsx     React Query + reCAPTCHA v3 provider (wraps every page)
│   ├── app/api/[...proxy]/       Catch-all proxy: /api/* → EXTERNAL_API_URL (no auth)
│   ├── components/custom/        BookingForm, Navbar, Footer
│   ├── components/ui/            shadcn primitives
│   ├── mock.ts                   Hard-coded services, reviews, gallery URLs, business info; dead slot generator
│   ├── lib/auth.ts, proxy.ts     Dead NextAuth code (v5-style API on v4; protects non-existent /dashboard)
│   └── next.config.ts            Remote image hosts (Unsplash, Pexels)
├── Admin/                        Owner back office, Next 16 (⚠ not in git)
│   ├── app/page.tsx              Login form (NextAuth credentials)
│   ├── app/(main)/               Authenticated shell: dashboard/, appointments/, appointments/[id]/, customers/
│   ├── app/api/auth/[...nextauth]/  NextAuth handler
│   ├── app/api/[...proxy]/       Proxy that adds "Authorization: Bearer <backend JWT>" from the session
│   ├── lib/auth-options.ts       NextAuth config (Credentials → backend /admin/login)
│   ├── proxy.ts                  Next 16 middleware: redirect / ↔ /dashboard by session
│   ├── components/custom/        AppHeader, AppSidebar, MobileSidebar, EarningsChart (+ dead copies of BookingForm/Navbar/Footer)
│   ├── mock.ts                   Dead copy of the Frontend mock file
│   └── types/next-auth.d.ts      Session/JWT type augmentation
└── docs/CODEBASE_OVERVIEW.md     This file
```

---

## 5. Architecture

```mermaid
flowchart LR
    subgraph Browser
        C["Customer browser<br/>Frontend (Next 16)"]
        A["Admin browser<br/>Admin (Next 16)"]
    end

    subgraph FrontendServer["Frontend server (Vercel?)"]
        FP["/api/[...proxy]<br/>route handler<br/>(no auth)"]
    end

    subgraph AdminServer["Admin server (Vercel?)"]
        NA["/api/auth/[...nextauth]<br/>Credentials provider"]
        AP["/api/[...proxy]<br/>adds Bearer JWT<br/>from session"]
        MW["proxy.ts middleware<br/>/ and /dashboard only"]
    end

    subgraph Backend["Backend (Vercel serverless)"]
        EX["Express app<br/>helmet · compression · morgan"]
        BR["/api/v1/bookings/*"]
        AR["/api/v1/admin/*"]
        RA["requireAdmin (JWT)"]
    end

    DB[("MongoDB<br/>admins · customers · dailyslots<br/>bookings · payments")]
    RC["Google reCAPTCHA v3<br/>siteverify"]
    IMG["Unsplash / Pexels<br/>image CDNs"]

    C -- "page + images" --> FrontendServer
    C -- "reCAPTCHA token" --> RC
    C -- "/api/v1/bookings/*" --> FP --> EX
    C -. "next/image" .-> IMG

    A --> MW
    A -- "signIn()" --> NA -- "POST /admin/login" --> AP
    A -- "/api/v1/*" --> AP --> EX

    EX --> BR
    EX --> AR
    BR --> RA
    AR --> RA
    BR -- "verifyCaptcha" --> RC
    BR --> DB
    AR --> DB
```

**Key points**
- Both Next apps call the backend through a **catch-all `/api/*` proxy**, so the browser never sees the backend URL and there is no CORS problem.
- The **public proxy forwards any path**, including `/api/v1/admin/register`. Admin security therefore rests entirely on the backend.
- The backend is **stateless JWT**. NextAuth's encrypted session cookie holds the backend JWT.

### Request flow: creating a booking

```mermaid
sequenceDiagram
    autonumber
    actor U as Customer
    participant FE as BookingForm.tsx (browser)
    participant G as Google reCAPTCHA
    participant PX as Frontend /api/[...proxy]
    participant BE as Express /api/v1/bookings
    participant DB as MongoDB

    U->>FE: picks date
    FE->>G: executeRecaptcha("fetch_slots")
    G-->>FE: token
    FE->>PX: POST /get-available-slots {date, captchaToken}
    PX->>BE: forward (Content-Type only)
    BE->>G: siteverify(secret, token) → success && score ≥ 0.5
    BE->>DB: DailySlot.findOne({date})
    alt no document for that date
        BE->>DB: DailySlot.create(12 × 60-min slots, 09:00–21:00)
    end
    BE-->>FE: {_id: dateId, slots[]}
    FE->>FE: setDateId(dateId) (inside queryFn ⚠)

    U->>FE: picks slot, name, mobile, submits
    FE->>G: executeRecaptcha("create_booking")
    FE->>PX: POST /create-booking {name, mobile, date, dateId, slotId, captchaToken}
    PX->>BE: forward
    BE->>BE: Joi validate (mobile ^[6-9]\d{9}$, ids 24-hex)
    BE->>G: siteverify
    BE->>DB: DailySlot.findOne({_id: dateId, date})
    BE->>BE: slot = slots.id(slotId); require isAvailable
    BE->>DB: Customers.findOne({mobile}) or create
    BE->>DB: Booking.create (unique index dateId+slotId)
    BE->>DB: dailySlot.save() with slot.isAvailable=false
    BE-->>FE: 201 {bookingId}
    FE-->>U: toast "Booking confirmed!" and form reset
    Note over FE: Slot list is NOT refetched; booked slot still shows as free
```

There is no transaction. If `Booking.create` succeeds and `dailySlot.save()` fails, the slot still shows as available. The unique index prevents a second booking for it, but that customer gets a raw 500.

---

## 6. Data model

MongoDB collections (Mongoose models in `Backend/models/`). Timestamps are mostly **epoch-millisecond numbers**, except `Admin.createdAt`, which is a `Date`.

```mermaid
erDiagram
    ADMIN {
        ObjectId _id PK
        string name
        string email UK "lowercased"
        string password "bcrypt hash, cost 10"
        boolean isActive "default true, never checked"
        date createdAt
    }
    CUSTOMERS {
        ObjectId _id PK
        string customerName
        string customerMobile UK "unique index, 10-digit Indian"
        string customerEmail "nullable, never validated"
        boolean isDeleted
        number createdTimestamp
        number updatedTimestamp
    }
    DAILYSLOT {
        ObjectId _id PK
        string date "YYYY-MM-DD, indexed, NOT unique"
        boolean isDeleted
        number createdTimestamp
        number updatedTimestamp
        number deleted_timestamp
    }
    SLOT {
        ObjectId _id PK "embedded subdocument"
        string startTime "HH:mm"
        string endTime "HH:mm"
        boolean isAvailable
    }
    BOOKING {
        ObjectId _id PK
        ObjectId dateId FK "→ DailySlot"
        ObjectId slotId "→ embedded Slot, no ref"
        ObjectId customerId FK "→ Customers"
        string bookingDate "YYYY-MM-DD (denormalised)"
        string startTime "HH:mm (denormalised)"
        string endTime "HH:mm (denormalised)"
        string bookingStatus "confirmed | cancelled | completed"
        string notes "never written"
        boolean isDeleted "never written or filtered"
        number createdTimestamp
        number updatedTimestamp
        number cancelledTimestamp
    }
    PAYMENT {
        ObjectId _id PK
        ObjectId bookingId FK "→ Booking"
        number amount "min 0"
        string paymentMode "cash | upi | card (committed code: cash | online)"
        string paymentStatus "pending | completed | failed (always completed)"
        number createdTimestamp
    }

    DAILYSLOT ||--|{ SLOT : "embeds 12"
    DAILYSLOT ||--o{ BOOKING : "dateId"
    SLOT ||--o| BOOKING : "slotId (unique with dateId)"
    CUSTOMERS ||--o{ BOOKING : "customerId"
    BOOKING ||--o{ PAYMENT : "bookingId"
```

**Indexes:** `Booking {dateId:1, slotId:1}` unique; `Booking.dateId`, `customerId`, `bookingDate`, `bookingStatus`; `Customers.customerMobile` unique; `DailySlot.date` (non-unique); `Payment.bookingId`; `Admin.email` unique.

**Modelling gaps:** there is no `Service`, `Artist/Staff`, `WorkingHours`, `Holiday/BlockedTime`, `Notification` or `AuditLog` entity. Prices and services exist only as marketing copy in `Frontend/mock.ts`. A booking does not record what service was booked or for how much, until a payment is added.

---

## 7. API and routes

### Backend REST API (`Backend/routes/`)
Base: `/api/v1`. All bodies are JSON. "Admin" means the `requireAdmin` middleware: `Authorization: Bearer <JWT>`, verified with `JWT_SECRET`.

| Method | Path | Auth | Validation | Purpose |
|---|---|---|---|---|
| POST | `/bookings/get-available-slots` | Public + reCAPTCHA | Joi `date` pattern | Return the day's slot document. **Creates it if missing** (any date, past or future) |
| POST | `/bookings/create-booking` | Public + reCAPTCHA | Joi (name 2–50, mobile `^[6-9]\d{9}$`, 24-hex ids); email unchecked | Find-or-create customer by mobile, create booking, mark slot unavailable |
| GET | `/bookings/getallbookings` | Admin | none | All bookings joined with customer and first payment. **No pagination or filters** |
| GET | `/bookings/getbooking/:bookingId` | Admin | ObjectId check | One booking with customer and payment |
| GET | `/bookings/get-today-booking` | Admin | none | Today's bookings in **server time zone**, cancelled ones included |
| POST | `/bookings/add-payment` | Admin | manual checks | Create a completed payment and auto-complete the booking |
| POST | `/bookings/update-status` | Admin | manual enum check | Set confirmed/cancelled/completed. Cancel is meant to release the slot |
| POST | `/admin/register` | **None** ⚠ | presence only | Create an admin account |
| POST | `/admin/login` | Public | presence only | bcrypt check → JWT (5 h) |
| GET | `/admin/stats/dashboard` | Admin | none | Customer count, total and today's revenue, month-on-month growth (formatted strings) |
| GET | `/admin/stats/earnings?range=7d\|15d\|30d\|month&year=&month=` | Admin | none | Daily earnings series |
| GET | `/admin/customers/get-all-customers` | Admin | none | All customers with total bookings and revenue |

Unmatched routes return 404 with the URL echoed back. Errors are returned as `{ error: { status, message } }`. Success responses are inconsistent: some return `{success, data}`, others `{error:false, data}`.

### Next.js routes

| App | Route | Kind | Auth | Purpose |
|---|---|---|---|---|
| Frontend | `/` | Page (static, client component) | Public | Whole marketing site + booking form |
| Frontend | `/api/*` | Route handler (GET/POST/PUT/DELETE) | None | Blind proxy to `EXTERNAL_API_URL`. No error handling, no allow-list |
| Frontend | middleware `proxy.ts` | Middleware | NextAuth | Matches `/dashboard/*`, which does not exist. Dead |
| Admin | `/` | Page | Public | Login |
| Admin | `/dashboard` | Page | Middleware redirect | Stats, earnings chart, today's bookings |
| Admin | `/appointments` | Page | **Not covered by middleware** | Bookings table (search, sort, paginate on the client) |
| Admin | `/appointments/[id]` | Page | **Not covered** | Status change + add payment |
| Admin | `/customers` | Page | **Not covered** | Customers table |
| Admin | `/api/auth/*` | NextAuth | n/a | Sign-in/out, session |
| Admin | `/api/*` | Route handler | Session token forwarded | Proxy with `Authorization: Bearer` |
| Admin | `/profile`, `/settings`, `/customers/[id]`, `/booking/[id]` | Links only | n/a | **404s.** Linked from the sidebar, the customers table and the dashboard list |

There are no Server Actions.

---

## 8. Booking logic in detail

### Services and durations
- **There are none in the booking flow.** The six services on the site (`Frontend/mock.ts:11`) are display-only. Booking does not ask for a service.
- Every slot is a fixed **60 minutes**, hard-coded in `Backend/services/slot.service.js:11`. The dead `generateTimeSlots()` in `mock.ts:160` uses 90 minutes, a leftover from an earlier design.

### Artist availability
- **Single resource.** There is no artist or chair model. One booking per slot per day, studio-wide.
- **Working hours** are hard-coded as 09:00–21:00, every day (`slot.service.js:7-8`). There are no days off, holidays, breaks or blocked time. The admin cannot change hours or close a day.

### Slot generation
- Slots are generated **lazily**: the first `get-available-slots` call for a date creates a `DailySlot` document with 12 embedded slots (`slot.controller.js:32-39`).
- `DailySlot.date` is **not unique**. Two first-time requests for the same date at the same moment can create **two documents**. Later customers can end up holding different `dateId`s, and the `(dateId, slotId)` unique index does not stop two bookings at 10:00 on the same day. This is a **real double-booking path**.
- Anyone who passes reCAPTCHA can create a document for **any date**, such as `1999-01-01` or `9999-12-31`.

### Time zones
- Slot times are stored as naive `HH:mm` strings and the date as `YYYY-MM-DD`. These are effectively "salon local time", which works as long as everyone agrees on that.
- **"Today" is computed in the server's time zone**, which is UTC on Vercel:
  - `getTodayAppointments` (`booking.controller.js:177`): from 00:00 to 05:30 IST, the dashboard shows *yesterday's* appointments.
  - `getDashboardStats` (`stats.controller.js:9-21`): "today's revenue" and month boundaries are UTC midnight, which is 05:30 IST.
  - `getEarningsTrend` groups with `$dateToString` in UTC and keys with `toISOString()`. Payments made between 00:00 and 05:30 IST are attributed to the previous day.
- **The client uses browser-local time.** A visitor in another time zone gets a shifted "today".
- moment-timezone is installed but not used. Nothing pins the app to `Asia/Kolkata`.

### Validation of what can be booked
- **No server-side date rules.** You can book past dates, earlier hours of today, or dates years ahead. There is no lead time or booking horizon.
- Client: the calendar disables `d < new Date()` (`BookingForm.tsx:218`). That **disables today** in the picker, yet today is the default selection, so today's slots show, *including hours that have already passed*.

### Double-booking prevention
| Mechanism | Effective? |
|---|---|
| `slot.isAvailable` check before create | Partly. Check-then-act, not atomic |
| Unique index `(dateId, slotId)` on bookings | **Yes, for a single DailySlot document.** The concurrent loser gets a raw 500 (E11000), not a friendly 409 |
| Duplicate `DailySlot` docs for one date | **Not prevented** (see above) |
| Transactions | None. The `session` parameters in `customer.service.js` and `payment.service.js` are always `undefined` |

### Cancellation and rescheduling
- **Only the admin can cancel**, via `/update-status`. Customers have no self-service and no booking reference to quote.
- **The slot is never released.** Two separate bugs cause this:
  1. The update sets **`slots.$.is_available`** but the field is `isAvailable` (`booking.controller.js:252`). Mongo writes a new, unused field.
  2. Even with that fixed, the cancelled booking still holds the **unique `(dateId, slotId)` index** (`Bookings.model.js:78`), so re-booking that slot would fail with E11000.
- **Rescheduling does not exist.** The workaround is cancel + new booking, which is broken by the above.
- **Status transitions:** `cancelled` and `completed` are terminal. Choosing *Completed* from the admin dropdown **crashes** with `ReferenceError: PaymentModel is not defined` (`booking.controller.js:232`; only `PaymentsModal` exists). The UI keeps showing the new value because it sets state optimistically and never rolls back.
- `add-payment` **accepts payments on cancelled bookings** and flips them to `completed`. Only the UI hides this.

### Notifications
- **None.** No email, SMS, WhatsApp, calendar invite, reminder or admin alert. The bell icon in the admin header does nothing.
- The customer sees a toast only. On error the toast always says "Failed to create booking", which hides useful backend messages such as "Invalid Indian mobile number" or "Slot unavailable".

### Customer identity
- Customers are matched by **mobile number only**, with no OTP. Anyone can book under anyone's number. A returning customer's name and email are never updated. The email field exists in the model, but the form never asks for it.

---

## 9. Auth and security review

### How admin access works
1. The login form (`Admin/app/page.tsx`) calls `signIn("credentials")`.
2. NextAuth `authorize()` (`Admin/lib/auth-options.ts:14`) POSTs to `${NEXT_PUBLIC_API_URL}/api/v1/admin/login`, which is the Admin's own proxy, and from there the backend.
3. The backend checks bcrypt and returns a **5-hour HS256 JWT** `{adminId, email}`.
4. NextAuth stores that token inside its own encrypted JWT cookie (default **30-day** session).
5. Each admin API call goes through `Admin/app/api/[...proxy]`, which reads the session server-side and adds `Authorization: Bearer <token>`.
6. Backend `requireAdmin` verifies the JWT. It does **not** check that the admin still exists or is `isActive`.

### Findings

| # | Severity | Issue | Where |
|---|---|---|---|
| S1 | **Critical** | **Anyone can create an admin account.** `POST /api/v1/admin/register` has no auth ("run once manually"). It is reachable on the backend directly and through the **public site's proxy**. A new admin can read every customer's name, mobile and email, change bookings and add payments. | `Backend/routes/admin.routes.js:12`, `controllers/admin.controller.js:8`, `Frontend/app/api/[...proxy]/route.js` |
| S2 | **Critical** | **Secrets committed to git.** `Backend/backend.zip` contains a full `.env` (`MONGO_URI`, `MONGO_USER`, `MONGO_PASS`, `JWT_SECRET`, `RECAPTCHA_SECRET_KEY`, `COOKIE_SECRET`). It is tracked and committed in `701c0e6` and `1e26f97`, and the repo is pushed to GitHub. Treat every one of these as compromised. With the JWT secret, anyone can forge admin tokens. | `Backend/backend.zip` |
| S3 | High | **No rate limiting anywhere.** Login brute force is limited only by bcrypt cost. Slot creation and booking rely on reCAPTCHA alone. | `Backend/app.js` |
| S4 | High | **Request body limit is 512 MB** (`express.json` and `urlencoded`). This is a trivial memory-exhaustion DoS. | `Backend/app.js:37-38` |
| S5 | Medium | **NoSQL operator injection.** `login` and `register` pass `req.body.email` straight into `findOne({ email })`. `{"email":{"$ne":null}}` selects the first admin. bcrypt still blocks login, but this is the classic pattern. `findById(bookingId)` from the body is cast, so it is safer. No `sanitizeFilter` and no Joi on admin routes. | `controllers/admin.controller.js:15,42` |
| S6 | Medium | **Error details leak to clients.** 500s return the raw `err.message` (Mongo E11000 messages with index names, `ReferenceError` text). The 404 handler echoes the URL. The Admin proxy returns `details: error.message`. | `middlewares/error.middlerware.js`, `Admin/app/api/[...proxy]/route.ts:68` |
| S7 | Medium | **Session/token mismatch.** The NextAuth session lasts 30 days and the backend JWT 5 hours. After 5 hours the UI looks logged in but every call returns 401 ("Failed to load…"), with no auto sign-out. There is no refresh or revocation, and no logout on the backend. | `Admin/lib/auth-options.ts`, `Backend/services/jwt.service.js` |
| S8 | Medium | **Admin middleware covers only `/` and `/dashboard`.** `/appointments` and `/customers` render their shell to anonymous users. Data still needs the token, so this is defence in depth only. | `Admin/proxy.ts:26` |
| S9 | Medium | **`trust proxy: true` plus a parsed `x-proxy-data` header.** Clients can spoof `X-Forwarded-For` (this matters once you add rate limiting). `JSON.parse` of an attacker-controlled header turns malformed input into a 500. `req.payload` is never used. | `Backend/app.js:42`, `middlewares/jwt.middlerware.js` |
| S10 | Medium | **Vulnerable dependencies** (`npm audit --omit=dev`): Backend 26 (4 critical: mongoose, mongodb, proxy-addr, tar), Frontend 13 (2 critical: next, next-auth), Admin 17 (3 critical: next, next-auth, @auth/core). Most fix with minor bumps. | `package-lock.json` ×3 |
| S11 | Low | **reCAPTCHA verification is loose.** It does not check `action` or `hostname`, so a `fetch_slots` token works for `create_booking`. The fixed 0.5 threshold is fine. | `services/captcha.service.js:31` |
| S12 | Low | **Weak secret hygiene.** `JWT_SECRET` and `NEXTAUTH_SECRET` are 18 characters. The cookie secret is hard-coded as `"the-nail-cabin"`. Admin `isActive` is ignored. There is no password policy. | `app.js:39` |
| S13 | Low | **CORS config is meaningless.** `origin: ["*"]` with credentials matches the literal string `"*"` only. That is harmless because traffic is proxied, but it is misleading. | `app.js:41` |
| S14 | Low | **Unauthenticated identity.** Anyone can book under any mobile number (no OTP), which allows harassment or spam of real numbers. | `services/customer.service.js` |
| S15 | Info | **Personal data.** Customer PII is only returned on admin routes, which is good, but S1 makes it effectively public. Request logs with IPs are written to disk (`/logs`). There is no privacy policy or consent text on the booking form. | |
| n/a | n/a | **File uploads:** none exist, so there is no upload risk today. | |
| n/a | n/a | **Secrets in client bundles:** none found. Only the reCAPTCHA *site* key is public, which is by design. | |

---

## 10. Code quality review

### Bugs (beyond those in §8 and §9)
| Bug | Where |
|---|---|
| **Stale `dateId`.** It is set *inside* `queryFn`. Switch date A → B → A within 5 minutes and React Query serves A from cache without running `queryFn`, so `dateId` stays as B's. Submitting then fails with "Date not found". | `Frontend/components/custom/BookingForm.tsx:85-109` |
| Slots are not invalidated after a successful booking, so the just-booked slot still looks free. | `BookingForm.tsx:140` |
| React Query's default **3 retries** on slot-fetch errors each fire a new reCAPTCHA execution and a backend call. | `BookingForm.tsx:85` |
| No client-side mobile validation, although zod and resolvers are installed. | `BookingForm.tsx:182` |
| The Frontend proxy has no `try/catch`, so a backend outage becomes an unhandled 500. Request headers other than Content-Type are dropped. | `Frontend/app/api/[...proxy]/route.js` |
| Admin login calls `redirect()` from `next/navigation` inside an async event handler. Next documents it for render/server use only; use `router.push`. | `Admin/app/page.tsx:47` |
| `authorize()` reads `payload.admin._id` but the backend returns `admin.id`, so `session.user.id` is always `undefined`. | `Admin/lib/auth-options.ts:38` vs `admin.controller.js:59` |
| The dashboard's "Upcoming Appointments" links to `/booking/:id`, which does not exist (should be `/appointments/:id`). The Customers "View" goes to `/customers/:id` (404). The sidebar *Profile* and *Settings* also 404. | `UpcomingAppoinments.tsx:77`, `customers/page.tsx:104`, `lib/sidebar-nav.ts` |
| "Today's appointments" includes cancelled bookings, and the card title says "Upcoming" while it shows today, including past slots. | `booking.controller.js:181` |
| `new Date("YYYY-MM-DD")` parses as UTC midnight, so dates can show a day early for users west of UTC. | Admin tables (`format(new Date(row.bookingDate))`) |
| Validation failures inside controllers throw plain `Error`, giving a 500 instead of 400/404 ("Invalid date format", "Invalid booking id", "Booking not found"). | `booking.controller.js:34,131,167` |
| The `isJoi` status override runs after the status is computed, so it has no effect. | `error.middlerware.js:13` |
| `connect-timeout` is used without `haltOnTimedout`, so handlers keep running after the 503 is sent. | `app.js:60-61` |
| Payment amount: `!amount` rejects 0, and there is no numeric or positive check beyond Mongoose `min: 0`. The UI uses a free-text `Input`. | `payment.controller.js:10`, `appointments/[id]/page.tsx:232` |
| The Admin's "Total Revenue" on Appointments sums only the *first* payment per booking. | `appointments/page.tsx:65` |
| Footer quick links are all `href="#"`. Copyright is hard-coded "2024". | `Frontend/components/custom/Footer.tsx` |

### Dead code and duplication
- **Backend:** `services/payment.service.js`, `createOrGetCustomer`, `verifyToken`, `JWTMiddleware` payload parsing, `backend.zip`, 16 unused npm packages (§2), and two bcrypt libraries.
- **Frontend:** `lib/auth.ts` (NextAuth v5 API on v4), `proxy.ts` (guards a non-existent route), `mock.ts` `features` and `generateTimeSlots`, and a commented-out `showBookingForm` block.
- **Admin:** full copies of `BookingForm.tsx`, `Navbar.tsx`, `Footer.tsx`, `mock.ts`; `lib/auth.ts`; unused imports (`Badge`, `Separator`, `Credentials`, `NextAuthOptions`); the reCAPTCHA provider.
- **Duplicated logic:** the bookings + customer + payment `$lookup` pipeline is copy-pasted three times (`booking.controller.js`). Allowed statuses and payment modes are repeated as string literals in model, controller and UI. The proxy route is implemented twice (Frontend JS with fetch, Admin TS with axios). `StatCard` is defined twice, and `toAmPm` duplicates date-fns.
- `Booking.notes` and `isDeleted` and the `DailySlot` delete fields are never written.

### Types
- The backend is plain JavaScript, with no JSDoc and no shared types with the frontends.
- The frontends declare response types by hand, and they drift from the backend (`{error:false,data}` vs `{success,data}`).
- `any` appears in 4 places in Admin (`proxy.ts:7`, `Earnings.charts.tsx:189`, two `StatCard` and `Info` props).

### Error, loading and empty states
| Screen | Loading | Error | Empty |
|---|---|---|---|
| Public slot grid | plain text "Loading slots..." | **none.** Fails silently and shows an empty grid | **none** (no "no slots" message) |
| Booking submit | spinner ✓ | generic toast | n/a |
| Admin dashboard stats, chart, today | skeletons ✓ | messages ✓ | today ✓, chart ✗ |
| Admin appointments, customers tables | "Loading..." row | **none** | **none** (empty table body) |
| Appointment detail | skeleton ✓ | **infinite skeleton** on 404 or error (`isLoading \|\| !booking`) | n/a |
| Admin status/payment mutations | "Saving…" ✓ | generic toast; payment error says "Failed to update status" | n/a |

### Accessibility
- Lighthouse a11y score **93** (public site). Failures: **color contrast** on the primary "Confirm Booking" button (white on pink `--primary`), and **social links with no accessible name** (icon-only Instagram/Facebook anchors).
- Time-slot buttons don't expose selection (`aria-pressed`). Unavailable slots are just `disabled`, with no text such as "booked".
- The slot loading and result area has no `aria-live`. Toasts are the only feedback.
- Admin: icon-only buttons (menu, bell, avatar trigger, password eye toggle) have no `aria-label`.
- Heading structure: `<h1>` is the business name in the navbar on every page; the hero is an `<h2>`.
- Hindi name text is not marked `lang="hi"`.

### Performance
- **reCAPTCHA v3 loads on every page at startup**, from a provider in the root layout. Lighthouse attributes about **3.4 s of main-thread time and 1.6 s of blocking time** to it on mobile, plus 117 KB of unused JS and a third-party cookie. Load it only when the booking section comes into view, or when the user starts the form.
- **The whole home page is `"use client"`** (`app/page.tsx:1`). Static marketing content is shipped as JS and hydrated; about 200 KB of unused JS is reported.
- Gallery: 15 remote images (one is duplicated: `pexels-photo-704815` appears twice), optimised through `next/image`. That is fine, but the source URLs request `q=85` full-size JPEGs and there are no blur placeholders. No local, owned images.
- No fonts are loaded (the CSS references Geist variables that are never defined), so the page falls back to the system font.
- React Query options are reasonable. There are no notable unnecessary re-renders in such a small tree, except that `form.watch("date")` re-renders the whole form on each change (negligible).
- Backend: unbounded `getallbookings` and `get-all-customers` aggregations (no pagination or projection); the customers aggregation does an `$in` lookup over all payments for each customer, which is O(n·m) as data grows.

### SEO
- Lighthouse SEO is **100**, but those are only basic checks. Missing pieces:
  - Open Graph and Twitter cards
  - canonical URL, `metadataBase`
  - `robots.txt` and `sitemap.xml`
  - **LocalBusiness/NailSalon JSON-LD** (address, hours, geo, rating), which is the biggest win for a local business
  - a custom favicon (still the Next default)
  - real image alt text (all are "Nail art design N")
  - sections are not linkable (`id`s only on `#booking-section`)
- The Admin `<title>` and description are copied from the public site. Admin should be `noindex`.
- **Content honesty for a portfolio:** the reviews, phone number, email and social URLs in `mock.ts` look like placeholders or invented content. The gallery uses stock photos, not the studio's work.

---

## 11. Tests and CI

| Item | Status |
|---|---|
| Unit tests | **None.** Backend `npm test` is the npm placeholder that exits 1 |
| Integration/API tests | None |
| E2E tests | None |
| CI (GitHub Actions or other) | None (no `.github/`) |
| Lint | Broken script (`next lint` removed in Next 16). ESLint config doesn't ignore `.next/` |
| Type check | Frontend passes. **Admin fails** (§3.6) |
| Formatting | No Prettier config. Mixed semicolon style |
| Dependency hygiene | No Dependabot or Renovate; 56 known vulnerabilities across the three lockfiles |
| Pre-commit hooks | None |

**What's missing for a showcase:**
- Backend tests (Vitest/Jest + supertest + mongodb-memory-server) for slot generation, booking conflicts (concurrent requests), cancellation release, status transitions and time-zone boundaries.
- Component tests for BookingForm.
- A Playwright happy path (book → admin sees it → add payment).
- A CI workflow running lint, typecheck, tests and build for all three apps.
- Lighthouse CI budgets.

---

## 12. Gap analysis against a professional salon booking product

| Capability | Current | Gap |
|---|---|---|
| Service catalogue (name, duration, price, category, images) | Marketing text only | **Missing.** Bookings don't record a service, and duration is fixed at 60 min |
| Multi-service and add-ons in one visit | No | Missing |
| Staff/artist profiles and per-artist calendars | No | **Missing.** Single resource |
| Configurable working hours, breaks, holidays, blocked time | Hard-coded 9–9 daily | **Missing** |
| Buffer/cleanup time, lead time, booking horizon | No | Missing |
| Concurrency-safe availability (no double booking) | Partial | Race on day creation; no transactions |
| Customer confirmation page and booking reference | Toast only | Missing |
| Notifications: confirmation, reminder 24 h/2 h, cancellation, admin alert (WhatsApp is key in India, plus SMS and email) | None | **Missing** |
| Customer self-service: view, cancel, reschedule via magic link or OTP | None | **Missing** |
| Cancellation policy, no-show tracking | None | Missing |
| Deposits / online payment (Razorpay/UPI), refunds | Manual cash/UPI/card entry after the visit | Missing |
| Invoices / receipts | None | Missing |
| Admin calendar view (day/week), drag-to-reschedule | Tables only | **Missing** |
| Admin creates or edits bookings (walk-ins, phone bookings) | No | Missing |
| Customer CRM: profile, history, notes, preferences, allergies | List only (profile link 404s) | Weak |
| Reviews linked to real visits (or Google reviews embed) | Hard-coded | Missing |
| Gallery managed by the admin (uploads to cloud storage) | Hard-coded stock URLs | Missing |
| Promotions, gift cards, packages, loyalty | None | Missing |
| Reporting: revenue by service/artist, utilisation, repeat rate | Revenue totals only | Weak |
| Multiple admin users and roles; audit log | Open registration; no roles | Weak/insecure |
| Time-zone correctness (`Asia/Kolkata`) | Server-local | Weak |
| Accessibility (WCAG 2.2 AA) | ~93 Lighthouse | Minor gaps |
| SEO for local business (JSON-LD, GBP link, map embed) | Basic | Weak |
| Analytics and conversion tracking | None | Missing |
| Privacy policy, consent, data deletion | None | Missing |
| Observability (structured logs, error tracking, uptime) | morgan to a file | Weak |
| Tests, CI, preview deployments, IaC | None | Missing |
| Docs, `.env.example`, seed data, demo mode | None | Missing (key for a portfolio piece) |

---

## 13. "Before" baseline: Lighthouse

**Public site home page (`/`)**, measured locally on a **production build** (`next build && next start`, Next 16.0.10, Turbopack), Lighthouse **12.8.2**, headless Chrome, default throttling. The build was made from a scratch copy so the repo's `.next/` stayed untouched. `EXTERNAL_API_URL` pointed at an unreachable address so nothing was written to the production database. As a result, the slot request returned 500, which contributes to the Best-Practices "errors in console" failure.

| Category | Mobile | Desktop |
|---|---|---|
| Performance | **52** | **65** |
| Accessibility | **93** | **93** |
| Best Practices | **75** | **74** |
| SEO | **100** | **100** |

| Metric (mobile) | Value | Metric (desktop) | Value |
|---|---|---|---|
| First Contentful Paint | 0.8 s | FCP | 0.4 s |
| Largest Contentful Paint | 3.9 s (hero `<h2>`) | LCP | 1.0 s |
| Total Blocking Time | **10,210 ms** | TBT | 1,500 ms |
| Cumulative Layout Shift | 0 | CLS | 0 |
| Speed Index | 6.2 s | Speed Index | 2.0 s |
| Time to Interactive | 16.4 s | TTI | 3.7 s |
| Total page weight | 820 KiB | | 879 KiB |

**Main audit failures:**
- total-blocking-time and mainthread-work-breakdown: reCAPTCHA script about 3.4 s, app chunks about 1.8 s
- unused-javascript: about 204 KiB, half of it reCAPTCHA
- third-party-cookies: `_GRECAPTCHA`
- errors-in-console: slot API 500 because the backend was deliberately offline
- color-contrast: submit button
- link-name: social icons
- legacy-javascript: 13 KiB
- uses-rel-preconnect: gstatic, about 320 ms

**Admin app: not measured.** Its only public page is the login screen, and a meaningful run needs the backend plus a logged-in session against a local database. The Admin production build is also expected to fail type-checking (§3.6). Re-run once that is fixed.

Re-run the same baseline with `npx lighthouse@12 http://localhost:3000/ --preset=desktop` (and without `--preset` for mobile) against `next start`.

---

## 14. Top 10 issues (ranked)

| # | Severity | Issue | Files |
|---|---|---|---|
| 1 | **Critical** | **Open admin registration.** Anyone can create an admin and read or modify all customer PII, bookings and payments. It is reachable through the public site's proxy too. | `Backend/routes/admin.routes.js:12`, `Backend/controllers/admin.controller.js:8-33`, `Frontend/app/api/[...proxy]/route.js` |
| 2 | **Critical** | **Production secrets committed to GitHub** inside `backend.zip` (Mongo credentials, JWT secret, reCAPTCHA secret). Rotate all, purge from history, and stop tracking archives. | `Backend/backend.zip` (commits `701c0e6`, `1e26f97`) |
| 3 | **High** | **Cancelling never frees the slot.** The wrong field name (`is_available`) and the unique `(dateId, slotId)` index both block re-booking. There is no reschedule. | `Backend/controllers/booking.controller.js:246-253`, `Backend/models/Bookings.model.js:78` |
| 4 | **High** | **Booking integrity.** A race creates duplicate `DailySlot` docs, which allows double booking. Past, same-day-elapsed and far-future dates are accepted. Anyone can create day documents for arbitrary dates. There are no transactions. | `Backend/models/Slots.model.js:6-10`, `Backend/controllers/slot.controller.js:32-39`, `Backend/controllers/booking.controller.js:11-81`, `Backend/validators/validation.js` |
| 5 | **High** | **Setting status to "Completed" crashes** (`PaymentModel` not imported, so ReferenceError and a 500). The UI shows the new status anyway. Payments are accepted on cancelled bookings. | `Backend/controllers/booking.controller.js:232`, `Backend/controllers/payment.controller.js:16-33`, `Admin/app/(main)/appointments/[id]/page.tsx:184-189` |
| 6 | **High** | **Admin app is unshippable as-is.** Not in git. tsc error in the proxy route signature (build likely fails). The 30-day session outlives the 5-hour backend token. Middleware leaves `/appointments` and `/customers` unguarded. Four nav links 404. | `Admin/` (no `.git`), `Admin/app/api/[...proxy]/route.ts:7`, `Admin/lib/auth-options.ts`, `Admin/proxy.ts:26`, `Admin/lib/sidebar-nav.ts`, `Admin/app/(main)/dashboard/components/UpcomingAppoinments.tsx:77` |
| 7 | **Medium** | **Time zones.** "Today", daily revenue, month boundaries and chart buckets use server time (UTC on Vercel) instead of IST. The client uses browser-local time. The calendar disables today while defaulting to it. | `Backend/controllers/booking.controller.js:177`, `Backend/controllers/stats.controller.js:7-24,107-169`, `Frontend/components/custom/BookingForm.tsx:68,218` |
| 8 | **Medium** | **API hardening.** No rate limiting, 512 MB body limit, `trust proxy: true`, raw error messages leaked, NoSQL operator injection pattern on login and register, loose reCAPTCHA checks. 56 known vulnerable dependencies (9 critical). | `Backend/app.js:37-42`, `Backend/middlewares/error.middlerware.js`, `Backend/controllers/admin.controller.js:15,42`, `Backend/services/captcha.service.js`, all `package.json` |
| 9 | **Medium** | **Public booking-form defects.** Stale `dateId` causes "Date not found". Slots are not refreshed after booking. The error toast hides the reason. No client validation. No empty or error state for slots. No confirmation or reference. | `Frontend/components/custom/BookingForm.tsx:85-154,233-251` |
| 10 | **Medium** | **Performance, accessibility and SEO baseline.** Mobile Performance is 52 (TBT 10 s), driven by reCAPTCHA loading globally and the page being fully client-rendered. Contrast and link-name a11y failures. No JSON-LD, OG or sitemap. Placeholder phone and reviews. | `Frontend/app/queryProvider.tsx`, `Frontend/app/page.tsx:1`, `Frontend/components/custom/Footer.tsx:43-58`, `Frontend/app/layout.tsx:7-10`, `Frontend/mock.ts` |

**Honourable mentions (Low):**
- Backend logging writes to an absolute `/logs` path (`Backend/app.js:55`).
- Broken `lint` scripts and no ESLint ignores.
- 16 unused backend dependencies.
- Dead and duplicated code across apps (§10).
- No `.env.example` or README.
- `Frontend/.env` points at the production API.

---

## 15. Open questions for you (business rules and project context)

**Schedule and capacity**
1. What are the real **working days and hours**? Any weekly day off, lunch break, or different weekend hours?
2. How many **artists or chairs** can work in parallel? Should customers choose an artist, or should the system auto-assign one?
3. How should **holidays and leave** be handled? Should the owner block dates and time ranges from the admin?
4. Should there be a **buffer** between appointments (cleanup), and how long?
5. What are the **minimum lead time** (for example, no bookings within 2 hours) and the **booking horizon** (for example, up to 60 days ahead)?

**Services and pricing**
6. What is the **real service list** with **duration** and **price** (or price range) for each? Can a customer book several services in one visit? Are there add-ons such as removal or art per nail?
7. Should prices be shown publicly, and should the booking record the expected amount?

**Payments and policy**
8. **Deposit policy:** none, fixed amount, or percentage? Through which gateway (Razorpay, UPI intent, Stripe)? Should it be refundable?
9. **Cancellation and rescheduling policy:** until when can a customer self-cancel or reschedule? What happens to a deposit on late cancellation or no-show?
10. Can one booking have **multiple or partial payments**, discounts, tips or refunds? Is "completed" always the same as "paid in full"?

**Customers and notifications**
11. Which **notification channels** do you want: WhatsApp (Business API via Twilio, Gupshup or Interakt), SMS or email? Which messages (confirmation, reminder at X hours, cancellation, admin new-booking alert)?
12. Should customers **verify their mobile with an OTP** before booking? Should email be required?
13. Is the business **India-only**, so we can pin everything to `Asia/Kolkata` and reject non-Indian numbers?

**Project and portfolio context**
14. Is the `the-nail-cabin-be` GitHub repo **public**? That decides how urgent rotating the leaked secrets is, though they should be rotated either way. Is the client's production system **still live** on these credentials and this database?
15. For the **portfolio version**, may we use the client's **real name, address and branding**, or should it be anonymised or fictionalised? Are the reviews, phone number and social links real or placeholders? Do you have the studio's **own photos**?
16. Should the portfolio version stay **three separate apps**, or may I consolidate into a **monorepo** (for example, one Next.js app with public and admin areas plus API routes)? Any constraints on keeping MongoDB, Vercel or Express?
17. Should the portfolio include a **demo mode** (seeded fake data, a public read-only admin login) for recruiters?
18. Which **backend version is deployed**: the committed HEAD, which lacks the stats, customers and update-status routes, or the uncommitted working tree? Where is the Admin app deployed, if anywhere?
