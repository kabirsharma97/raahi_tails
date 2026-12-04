# RAAHI TAILS

Hospitality management for a leased mountain guesthouse, hostel and café (Himachal Pradesh, India).
Phase 1 covers pre-opening setup; Phase 2 covers live operations. INR, Asia/Kolkata.

**Stack:** Next.js 16 · TypeScript · Tailwind 4 · shadcn/ui · Prisma 6 · PostgreSQL 16 · Vitest · Playwright.
**Status:** All 7 milestones complete. See `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/DEPLOY.md`.

## Prerequisites
- Node **22 LTS** (`.nvmrc`). On macOS: `brew install node@22`, and make sure it is first on your `PATH` (`node -v` must print v22.x).
- pnpm 9+ (`npm i -g pnpm@9`)
- Docker Desktop (`brew install --cask docker-desktop`, then launch it once and accept the licence)

## First-time setup
```bash
pnpm install
cp .env.example .env          # then edit .env — see "Secrets" below
pnpm db:up                    # starts PostgreSQL in Docker and waits until healthy
pnpm db:migrate               # applies prisma/migrations
pnpm db:seed                  # creates the property + ONE owner and prints a one-time setup link
pnpm dev                      # http://localhost:3000
```
Open the link printed by `db:seed`, choose your password (≥12 characters, a letter and a number), then sign in.
The link is single-use and expires in 72 hours; run `pnpm db:seed` again to issue a new one.
No password is ever stored in `.env` or printed; only an argon2id hash is kept in the database.

### Secrets
Edit `.env` (it is git-ignored; only `.env.example` is tracked):
- `POSTGRES_PASSWORD` and the password inside `DATABASE_URL` must match.
- `APP_SECRET`: `openssl rand -base64 32`. Used to HMAC one-time tokens. Changing it invalidates outstanding invite links.
- `SEED_OWNER_EMAIL` / `SEED_OWNER_NAME`: your owner account.

## Daily commands
| Task | Command |
|---|---|
| Start database | `pnpm db:up` |
| Start app | `pnpm dev` |
| Stop database (keeps data) | `pnpm db:down` |
| Stop app | `Ctrl-C` |
| **Reset database (DELETES ALL LOCAL DATA)** | `pnpm db:reset` — drops the volume, recreates, migrates, seeds |
| Inspect data | `pnpm db:studio` |
| New migration after editing `schema.prisma` | `pnpm db:migrate:dev --name <what_changed>` |
| Type check / lint | `pnpm typecheck` / `pnpm lint` |
| Unit tests | `pnpm test` |
| Integration / browser flows / volume check | `pnpm test:integration` / `pnpm test:flows` / `pnpm test:perf` |
| End-to-end tests (needs DB + seed) | `pnpm test:e2e` (first time: `pnpm exec playwright install`) |

`pnpm db:reset` is for development only. Never run it against production data.

## Backup and restore (local)
```bash
# backup
docker exec raahi-tails-db pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" > backups/raahi-$(date +%F).dump
# restore into an empty database
docker exec -i raahi-tails-db pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists < backups/raahi-YYYY-MM-DD.dump
```
`backups/` and `storage/` (uploaded documents) are git-ignored. Use `scripts/backup.sh` and `scripts/restore.sh` (retention, optional gpg encryption, integrity check); production policy is in `docs/DEPLOY.md`.

## Project layout
See `docs/ARCHITECTURE.md`. Short version: `src/domain` (pure business math) → `src/modules/<name>` (schema · service · actions) → `src/app` (routes), with permissions centralised in `src/lib/rbac`.

## Troubleshooting
- `node -v` shows v20: another Node comes first on `PATH`. Put `/opt/homebrew/opt/node@22/bin` before it in `~/.zshrc`.
- `docker: command not found` / "Cannot connect to the Docker daemon": launch Docker Desktop.
- Port 5432 busy: set `POSTGRES_PORT` in `.env` and update `DATABASE_URL` accordingly.
