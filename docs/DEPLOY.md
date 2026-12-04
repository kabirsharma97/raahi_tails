# Deployment guide (single server, Docker)

Suitable for one property. Any Linux VPS with Docker works. Plan about 1 vCPU / 2 GB RAM / 20 GB disk.

## 1. Prepare
```bash
git clone <your repo> raahi && cd raahi
cp .env.example .env.production
```
Edit `.env.production`:
- `POSTGRES_USER`, `POSTGRES_DB`, a **strong** `POSTGRES_PASSWORD` (database port is not published).
- `APP_URL=https://raahi.yourdomain.com` (must be the exact HTTPS address users type).
- `APP_SECRET=$(openssl rand -base64 32)`; `CRON_SECRET=$(openssl rand -hex 24)` (optional, enables reminder refresh).
- `SEED_OWNER_EMAIL`, `SEED_OWNER_NAME`, `SEED_PROPERTY_NAME`.
Do not set `DATABASE_URL` here; the compose file builds it.

## 2. Start
```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d db
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrate      # applies migrations
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build app
```
Create the owner (once). Run the seed from a machine with the repo and `DATABASE_URL` pointing at the server (e.g. through an SSH tunnel to the container network), or exec into a throwaway container built from the `migrate` target with `pnpm exec tsx prisma/seed.ts`. It prints a one-time setup link; open it and choose a password.

## 3. HTTPS
Install Caddy (or nginx) on the host; use `deploy/Caddyfile` as a template. It terminates TLS and **overwrites** `X-Forwarded-For`, which the audit log and the sign-in throttle rely on. Keep the firewall open for 80/443 only.

## 4. Updates
```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production build app migrate
scripts/backup.sh                                   # always back up first
docker compose ... run --rm migrate                 # migrations are forward-only
docker compose ... up -d app
```
Migrations never drop business data. Roll back the app by checking out the previous version; if a migration must be undone, restore the pre-update backup.

## 5. Backups (do this before you enter real data)
```bash
ENV_FILE=.env.production DB_CONTAINER=$(docker compose -f docker-compose.prod.yml ps -q db) RETENTION_DAYS=30 scripts/backup.sh
```
`DB_CONTAINER` accepts the container name or id. Schedule daily with cron (`0 2 * * *`), encrypt with `BACKUP_ENCRYPT_TO=<gpg key>`, and **copy off the server** (another provider or your own machine). Uploaded documents live in the `raahi_files` volume; mount or copy it too (`FILES_DIR`).

**Test a restore** at least once on a scratch database: `scripts/restore.sh backups/<file>.dump`. A backup you have never restored is a guess.

## 6. Monitoring
- Uptime monitor on `https://<domain>/api/health` (200 = app and database reachable).
- Optional daily reminder refresh: `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/reminders`.
- `docker compose logs -f app` for errors; the container reports its own health status.

## 7. Go-live checklist
- [ ] HTTPS works; HTTP redirects; HSTS header present.
- [ ] Owner password set; setup link not shared.
- [ ] Settings → Stage = LIVE; GST rates configured (never assumed).
- [ ] Backup taken **and restored once** on a scratch DB.
- [ ] Uptime monitor and off-server backup copy in place.
- [ ] Only needed users invited, with the lowest role that works.
- [ ] Have your accountant review chart of accounts, GST setup and reports before relying on them for filings.
