# Database notes

- PostgreSQL 16. Prisma 6 manages tables; **hand-written SQL** is kept in migrations where Prisma can't express it.
- `0001_init` enables `btree_gist` (needed in Milestone 4 for the no-overlap exclusion constraint on bookings) and creates the Milestone 1 tables.
- `0002_audit_immutability` installs triggers that reject UPDATE/DELETE on `AuditLog` and `DomainEvent`.
- Apply with `pnpm db:migrate` (`prisma migrate deploy`). Create new ones with `pnpm db:migrate:dev --name ...`; when editing generated SQL, keep hand-written statements in their own clearly-named migration.

## Conventions
Money `Decimal(14,2)`; rates `Decimal(9,4)`+; calendar days `@db.Date`; instants UTC. Users' emails are stored lower-cased. Nothing financial is hard-deleted; corrections are reversal records (ledger arrives in Milestone 2/5).

## Milestone 1 tables
`Business`, `Property` (stage, minCashReserve), `User`, `UserToken`, `Session`, `UserPermissionGrant`, `AuditLog`, `DomainEvent`.

## Milestone 2 migrations

- `0003_m2_core`: scouting, funding, setup, lease, compliance, ledger, tax-rate, reminder and attachment tables.
- `0004_ledger_integrity`: append-only triggers on `Transaction`/`TransactionLine`; a CHECK that each line is purely debit or credit with a positive amount; a deferred constraint trigger that rejects any transaction whose debits ≠ credits at COMMIT; range CHECKs (score 0–10, due day 1–31, lease dates, positive amounts).

Integration tests (`pnpm test:integration`) run against a separate `<db>_test` database and never touch dev data.

## Milestone 3 migration

- `0005_m3_scenarios`: `Scenario` (full assumptions JSON per saved scenario, soft-archived) and the `ScenarioKind` enum.

## Milestone 4 migration

- `0006_m4_bookings`: `UnitType`, `Unit`, `Guest`, `Booking`, `Stay`, `GuestPayment` and `Property.bookingSeq`. Database-enforced rules: `Stay_no_overlap` (EXCLUDE USING gist on unit + `daterange(start, end, '[)')` where active), stay/booking date validity, booking-or-block consistency, positive payment amounts, and "finalised bookings carry consistent amounts".
- `Stay` doubles as the maintenance-block table (`kind = BLOCK`) so one constraint protects both.
- New default ledger accounts: 1100 Guest receivables, 2200 Guest advances, 4900 Other income (created idempotently for existing properties on first use).

## Milestone 5 migration

- `0007_m5_cafe_inventory`: `OperatingExpense`, `InventoryItem`, `StockMovement`, `Purchase`/`PurchaseLine`, `MenuItem`/`RecipeLine`, `CafeSale`/`CafeSaleLine`, `Property.cafeSeq`.
- Database rules: positive quantities and prices, `gross = taxable + tax` on every money row, and a trigger that makes `StockMovement` **append-only** (no UPDATE or DELETE).
- New default ledger accounts: 5400 Utilities, 5410 Repairs, 5420 Supplies, 5430 Marketing, 5500 Cost of food & beverage sold, 5510 Stock wastage, 5520 Stock count variance (created on first use for existing properties).
- Concurrency: stock items are row-locked in id order during any stock change, so simultaneous sales can't lose an update or deadlock (tested with 20 parallel sales).

## Milestone 6 migration

- `0008_m6_staff_maintenance`: `Employee`, `Attendance` (unique per employee/day), `LeaveRequest`, `SalaryPayment`, `Task`, `MaintenanceTicket`, `Incident`, `SafetyCheck` (unique per property/season/year/item).
- Database rules: end-of-leave ≥ start, last day ≥ joining day, salary amount > 0 and month format `YYYY-MM`, incident severity limited to MINOR/MODERATE/SERIOUS.
- New default ledger account 5600 Staff salaries & wages (created on first use).
