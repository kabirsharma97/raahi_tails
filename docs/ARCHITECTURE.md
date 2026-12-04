# Architecture

Modular monolith: one Next.js app, strict internal layering, no microservices.

```
src/
  app/            routes only (thin). (auth) = public; (app) = authenticated shell
  modules/<m>/    schema.ts (zod, client-safe) · service.ts (rules + transactions) · actions.ts ("use server")
  domain/         PURE TypeScript: money, GST, (later) finance, bookings, metrics. No DB/React imports.
  lib/            auth, rbac, audit, storage, time, env, db
  config/nav.ts   navigation + phase gating
prisma/           schema, migrations (incl. hand-written SQL), seed
tests/            unit (Vitest) · e2e (Playwright)
```

## Request path and security
1. `proxy.ts`: optimistic redirect when no session cookie. **Not** a security boundary.
2. Page/action calls the DAL (`lib/auth/dal.ts`): `requirePermission()` for pages, `authorize()` for actions.
3. Action validates input with Zod, then calls a service. Services own transactions and write audit rows in the same transaction.
4. `run()` maps validation/permission/known errors to safe messages; unexpected errors are logged and masked.

- **Sessions:** random 256-bit token in an httpOnly, SameSite=Lax cookie (`__Host-` prefix + Secure in production); only an HMAC of the token is stored. 7-day expiry. Role changes, disabling and password resets revoke sessions.
- **Passwords:** argon2id. 5 failed attempts → 15-minute lock. Login errors are generic; unknown emails take comparable time.
- **Invites/resets:** one-time tokens (HMAC-stored, 72 h, atomic single-use claim). There is no email provider yet, so the owner copies the link from Settings.
- **RBAC:** `lib/rbac/permissions.ts` is the single source. Effective permissions = role defaults + explicit per-user grants (grants only add). Tested invariants: managers/staff never get investment, personal-owner, salary or cash/profit access; partners never get owner-personal data, salaries, audit or user admin by default.
- **Audit:** `AuditLog` and `DomainEvent` are append-only, enforced by DB triggers (migration 0002), not just convention.

## Money and time
Postgres `NUMERIC(14,2)`; `decimal.js` in code (never JS floats); ROUND_HALF_UP to paise. Instants stored UTC; calendar days as `DATE`; displayed in Asia/Kolkata with Indian digit grouping.

## Phase gating (`config/nav.ts`)
| Stage | Visible |
|---|---|
| SETUP | Overview, Scouting, Investment, Lease, Planning, Compliance, Ledger, Reports, Settings |
| LIVE | Overview, Investment, Lease, Planning, Compliance, Accommodation, Bookings, Café, Inventory, Ledger, Staff, Maintenance, Reports, Settings |

Switching is owner-only, confirmed, audited, and never copies or deletes data, so Phase 2 reuses all Phase 1 records.
Each item is additionally filtered by the user's permissions.

## Milestones
1. ✅ Foundation: auth, roles, layout, DB, audit, storage abstraction, money + GST domain
2. Scouting · Investment · Lease · Compliance (+ ledger data model, tax-rate config)
3. Simulator · scenarios · 36-month forecast
4. Units · bookings · payments · front desk
5. Café · menu/recipes · inventory · ledger UI · GST reports
6. Staff · maintenance · dashboard · reports/exports
7. Security review · performance · deployment docs (Dockerfile, backups)

## Deliberate deviations from the original brief
- **Auth.js not used.** Custom DB-backed sessions (small, fully tested, no beta dependency on Next 16).
- **Prisma 6.19** pinned (stable) rather than 7/8-rc.


## Milestones 2-4: module map

| Area | Domain (pure, tested) | Module (services/actions) |
|---|---|---|
| Scouting | `domain/scouting` | `modules/scouting` |
| Investment | `domain/investment`, `domain/finance` | `modules/investment`, `modules/taxrates` |
| Lease / compliance / reminders | `domain/lease`, `domain/compliance`, `domain/reminders` | `modules/lease`, `modules/compliance`, `modules/reminders` |
| Planning | `domain/forecast` (also runs in the browser for live results) | `modules/planning` |
| Accommodation & bookings | `domain/booking` | `modules/accommodation`, `modules/bookings` |
| Ledger | `domain/ledger` (chart, posting rules) | `modules/ledger` (the only writer of transactions) |

Conventions that bit us and are now enforced by tests: server pages never pass functions to client components (client wrappers bind actions); pages export nothing but the page; every ledger write happens inside one DB transaction with the business row it belongs to; concurrent changes to one booking are serialised with a row lock.

Test layers: `pnpm test` (unit), `pnpm test:integration` (real Postgres `_test` database), `pnpm test:e2e` (smoke against dev server), `pnpm test:flows` (full user journeys against the production build).
