# Security model

Plain description of what protects the data, what is tested, and what is **not** covered. This is a technical
review of the application, not a certification or legal advice.

## Authentication
- Passwords: argon2id hashes only; minimum 12 characters with a letter and a number. No password is stored in `.env` or logs.
- First owner is seeded from `SEED_OWNER_EMAIL`; the seed prints a single-use setup link (72 h). Invites and resets use the same mechanism. Tokens are random, stored only as HMAC hashes (`APP_SECRET`).
- Sessions: random token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` + `__Host-` prefix in production); only a hash is stored server-side; 30-day expiry; disabled users lose access immediately.
- Brute force: per-account lock (5 failures → 15 min, works across instances) plus an in-memory per-IP and per-account throttle on sign-in and password setup (`RATE_LIMIT_AUTH_PER_10MIN`, default 30). Error messages are identical for unknown account, wrong password and locked account; unknown-account attempts do equal hashing work.
- `proxy.ts` only redirects visitors without a cookie. **It is not the security boundary**: every page, server action and route handler re-checks the session and permission.

## Authorisation (RBAC)
- Single source of truth: `src/lib/rbac/permissions.ts` (OWNER / PARTNER / MANAGER / STAFF + per-user extra grants).
- Restricted data (guest ID numbers, audit trail, salaries, profit/cash, owner-personal) is never bulk-granted; guest IDs are encrypted at rest and each reveal is audited.
- `tests/unit/security-coverage.test.ts` reads the source and **fails the build** if any server action, page or API route is added without a permission check.

## Data integrity
- Ledger and stock movements are append-only (database triggers); journals must balance (deferred constraint); corrections are reversals.
- Overlapping bookings are impossible at database level (exclusion constraint), proven under concurrency in integration tests.
- Money is `Decimal` end-to-end; no floating point.

## Web hardening
- Headers on every response: Content-Security-Policy (self-only; `'unsafe-inline'` scripts remain because Next.js injects inline hydration scripts), HSTS (production), `X-Frame-Options: DENY`, `nosniff`, strict referrer policy, restrictive Permissions-Policy, COOP.
- Server actions are same-origin protected by Next.js; CSV exports neutralise spreadsheet formulas.
- Uploads: 10 MB cap, type checked, stored outside the web root and served only through an authenticated route.
- `/api/health` returns only up/down. `/api/cron/*` is disabled unless `CRON_SECRET` is set and uses constant-time comparison.

## Dependencies
`pnpm audit --prod` is part of CI (fails on critical). A pnpm override pins `effect` to a patched version. One advisory remains in `deepmerge-ts`, reachable only through the Prisma **CLI** (build/migration time), not request handling; it clears when Prisma is upgraded (Prisma is pinned to 6.19.3 by design).

## Known limits (be honest with yourself about these)
- Rate limiting is per app instance (memory). Behind several instances or a hostile network, add limits at the reverse proxy / WAF.
- No two-factor authentication yet. Use long unique passwords; recommended next step if more people get Owner/Partner roles.
- No automatic malware scanning of uploads.
- Backups are only as safe as where you copy them. Encrypt before moving off the machine (`BACKUP_ENCRYPT_TO`).
- Application-level encryption covers guest ID numbers only; other fields rely on disk/database encryption at your host.
- Compliance (GST filing, police/C-form guest reporting, data-protection law) remains your responsibility; the app records and reports but does not certify.

## Incident checklist
1. Rotate `APP_SECRET` (invalidates outstanding invite/reset links) and `CRON_SECRET`.
2. Disable affected users in Settings → Users (sessions die immediately); review the audit log.
3. Restore from backup if data was altered (`scripts/restore.sh`), after taking a fresh dump of the current state for evidence.
