# The Nail Cabin

Online slot booking for a nail-art studio: a public booking site, an admin panel for the owner, and the API behind both.

> Skeleton README. The full write-up (screenshots, architecture, decisions) comes in Phase 8 of [`docs/UPGRADE_PLAN.md`](docs/UPGRADE_PLAN.md).

## Repository layout

| Path              | What                                                              | Stack                                    |
| ----------------- | ----------------------------------------------------------------- | ---------------------------------------- |
| `apps/web`        | Public site: services, gallery, booking form                      | Next.js 16, React 19, TanStack Query     |
| `apps/admin`      | Owner's panel: appointments, customers, payments, stats           | Next.js 16, NextAuth (credentials)       |
| `apps/backend`    | Booking API                                                       | Express 4, MongoDB (Mongoose), Joi, pino |
| `packages/shared` | Constants, validation rules, API response types used by all three | Plain ESM + types                        |
| `docs/`           | Audit, upgrade plan, changelog, deployment guide                  |                                          |

npm workspaces, one `package-lock.json` at the root.

## Run it locally

Requires Node 22 (`.nvmrc`) and Docker.

```bash
npm install                      # all workspaces
docker compose up -d             # MongoDB (replica set) on 27017, Mailpit on 8025

cp apps/backend/.env.example apps/backend/.env
cp apps/web/.env.example     apps/web/.env.local
cp apps/admin/.env.example   apps/admin/.env.local
# fill in the reCAPTCHA keys (the key's domain list must include localhost)

npm run seed                     # demo customers, bookings and payments
npm run create-admin             # your admin login

npm run dev:backend              # http://localhost:3500
npm run dev:web                  # http://localhost:3000
npm run dev:admin                # http://localhost:3001
```

`npm run seed` and the apps only ever talk to the local database by default; the seed refuses any non-local `MONGO_URI`.

## Checks

```bash
npm run lint         # ESLint in every workspace
npm run typecheck    # TypeScript
npm test             # Vitest (backend uses an in-memory MongoDB)
npm run build        # production builds
npm run format       # Prettier
```

CI runs all of these on every pull request (`.github/workflows/ci.yml`). A pre-commit hook (Husky + lint-staged) lints and formats staged files.

## API responses

Every endpoint answers `{ success: true, data }` or `{ success: false, error: { code, message, status } }`. Codes and types live in `packages/shared`.

## Deployment

Three Vercel projects, one per app, all connected to this repository. See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).
