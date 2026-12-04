import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addDays } from "@/domain/dates";
import { ensureChartOfAccounts } from "@/modules/ledger/service";
import { listTransactions, trialBalance } from "@/modules/ledger/queries";
import { gstReport } from "@/modules/gst/service";
import { financialReport, operationalReport, dashboard } from "@/modules/reports/service";
import { listBookings } from "@/modules/bookings/service";
import { menuPerformance } from "@/modules/cafe/service";

/**
 * Volume sanity check (run with `pnpm test:perf`, against the test database): about three years of a busy property.
 * It guards against accidental full-table scans or per-row queries creeping into the report pages.
 */
const N_TX = 60_000, N_BOOKINGS = 8_000, N_SALES = 20_000, UNITS = 12;
const today = new Date().toISOString().slice(0, 10);
const from = addDays(today, -1095);
let propertyId = "";
const R = Date.now().toString(36);
const timings: Record<string, number> = {};
async function time<T>(name: string, fn: () => Promise<T>, budgetMs: number): Promise<T> {
  const t = performance.now(); const r = await fn(); const ms = Math.round(performance.now() - t);
  timings[name] = ms; expect(ms, `${name} took ${ms} ms`).toBeLessThan(budgetMs); return r;
}

beforeAll(async () => {
  const b = await db.business.create({ data: { name: `Perf ${Date.now()}` } });
  propertyId = (await db.property.create({ data: { businessId: b.id, name: "Perf", stage: "LIVE" } })).id;
  const u = await db.user.create({ data: { businessId: b.id, email: `perf-${Date.now()}@example.test`, name: "P", role: "OWNER", status: "ACTIVE" } });
  await ensureChartOfAccounts(propertyId);
  const acct = async (code: string) => (await db.account.findFirstOrThrow({ where: { propertyId, code } })).id;
  const [cash, income] = [await acct("1000"), await acct("4100")];
  // Ledger: balanced two-line entries, written in one statement per table.
  // The database checks balance at commit, so the entry and both of its lines go in one transaction.
  await db.$transaction([
    db.$executeRawUnsafe(`INSERT INTO "Transaction" (id,"propertyId",date,description,source,"sourceId","createdById","createdAt") SELECT 'pt${R}'||g, $1, (current_date - (g % 1095))::date, 'Perf sale '||g, 'CAFE_SALE', 'x'||g, $2, now() FROM generate_series(1,${N_TX}) g`, propertyId, u.id),
    db.$executeRawUnsafe(`INSERT INTO "TransactionLine" (id,"transactionId","accountId",debit,credit) SELECT 'pd${R}'||g,'pt${R}'||g,$1,100.00,0 FROM generate_series(1,${N_TX}) g`, cash),
    db.$executeRawUnsafe(`INSERT INTO "TransactionLine" (id,"transactionId","accountId",debit,credit) SELECT 'pc${R}'||g,'pt${R}'||g,$1,0,100.00 FROM generate_series(1,${N_TX}) g`, income),
  ]);
  // Bookings and one-night stays spread over units and days (no overlaps).
  const type = await db.unitType.create({ data: { propertyId, name: "T", kind: "ROOM", baseRate: "1000", maxOccupancy: 2 } });
  const units = await Promise.all(Array.from({ length: UNITS }, (_, i) => db.unit.create({ data: { propertyId, typeId: type.id, code: `P${i}` } })));
  const guest = await db.guest.create({ data: { propertyId, name: "Perf Guest" } });
  const bookings = [], stays = [];
  for (let i = 0; i < N_BOOKINGS; i++) {
    const day = Math.floor(i / UNITS), unit = units[i % UNITS], start = addDays(from, day % 1090), id = randomUUID();
    bookings.push({ id, propertyId, code: `PB-${i}`, guestId: guest.id, status: "CHECKED_OUT" as const, startDate: new Date(`${start}T00:00:00Z`), endDate: new Date(`${addDays(start, 1)}T00:00:00Z`), finalAmount: "1120", advanceApplied: "0", finalisedAt: new Date(), createdById: u.id });
    stays.push({ propertyId, kind: "BOOKING" as const, bookingId: id, unitId: unit.id, startDate: new Date(`${start}T00:00:00Z`), endDate: new Date(`${addDays(start, 1)}T00:00:00Z`), ratePerNight: "1000", nights: 1, taxable: "1000", totalTax: "120", gross: "1120", createdById: u.id });
  }
  await db.booking.createMany({ data: bookings });
  await db.stay.createMany({ data: stays });
  const menu = await db.menuItem.create({ data: { propertyId, name: "Perf tea", price: "40" } });
  const sale = (i: number) => ({ id: `ps${R}${i}`, propertyId, code: `CS-P${i}`, date: new Date(`${addDays(from, i % 1090)}T00:00:00Z`), paymentAccountId: cash, paymentMethod: "CASH" as const, taxable: "40", totalTax: "0", gross: "40", createdById: u.id });
  for (let o = 0; o < N_SALES; o += 5000) await db.cafeSale.createMany({ data: Array.from({ length: Math.min(5000, N_SALES - o) }, (_, k) => sale(o + k)) });
  for (let o = 0; o < N_SALES; o += 5000) await db.cafeSaleLine.createMany({ data: Array.from({ length: Math.min(5000, N_SALES - o) }, (_, k) => ({ saleId: `ps${R}${o + k}`, menuItemId: menu.id, name: "Perf tea", quantity: 1, unitPrice: "40", priceBasis: "EXCLUSIVE" as const, taxable: "40", gross: "40", costOfGoods: "5" })) });
});
afterAll(async () => { console.table(timings); await db.$disconnect(); });

describe(`with ${N_TX} ledger entries, ${N_BOOKINGS} bookings and ${N_SALES} café sales`, () => {
  it("trial balance", async () => { const tb = await time("trial balance", () => trialBalance(propertyId, today), 1500); expect(tb.balanced).toBe(true); });
  it("transaction list (300 rows, filtered)", () => time("ledger list", () => listTransactions(propertyId, { from: addDays(today, -90), to: today }), 1500));
  it("profit & loss, one year", () => time("P&L 1y", () => financialReport(propertyId, addDays(today, -365), today), 2000));
  it("GST report, one quarter", async () => { const r = await time("GST 90d", () => gstReport(propertyId, addDays(today, -90), today), 2500); expect(r.ledger.outputMatches && r.ledger.inputMatches).toBe(true); });
  it("operations report, one year", () => time("operations 1y", () => operationalReport(propertyId, addDays(today, -365), today), 2500));
  it("menu performance, one year", () => time("menu 1y", () => menuPerformance(propertyId, addDays(today, -365), today), 2000));
  it("booking list", () => time("bookings list", () => listBookings(propertyId, {}), 2000));
  it("dashboard", () => time("dashboard", () => dashboard(propertyId, today, { money: true, gst: true, ops: true, staff: true, maint: true }), 3500));
});
