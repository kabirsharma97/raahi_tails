import "server-only";
import { db } from "@/lib/db";
import { dateOf } from "@/lib/parse";
import { toYMD, addDays } from "@/domain/dates";
import { ZERO, dec, round2, type Dec } from "@/domain/money";
import { CODE } from "@/domain/ledger/chart";
import { daysInWindow, hospitalityMetrics, nightsWithin, profitAndLoss } from "@/domain/reports/metrics";
import { summariseAttendance } from "@/domain/staff/attendance";
import { ensureChartOfAccounts } from "@/modules/ledger/service";
import { trialBalance } from "@/modules/ledger/queries";

/**
 * Operational report for a window. Room revenue is spread over the nights of each (non-cancelled) booking that fall in
 * the window, using the booking's own price before GST. It is "sold" revenue by night; the ledger recognises it at check-out.
 */
export async function operationalReport(propertyId: string, from: string, to: string) {
  const days = daysInWindow(from, to);
  const [units, stays, blocks, cafeLines] = await Promise.all([
    db.unit.findMany({ where: { propertyId, active: true }, select: { id: true, code: true, type: { select: { id: true, name: true } } } }),
    db.stay.findMany({ where: { propertyId, kind: "BOOKING", active: true, startDate: { lte: dateOf(to) }, endDate: { gt: dateOf(from) }, booking: { status: { in: ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] } } }, include: { booking: { select: { source: true, status: true } }, unit: { select: { type: { select: { id: true, name: true } } } } } }),
    db.stay.findMany({ where: { propertyId, kind: "BLOCK", active: true, startDate: { lte: dateOf(to) }, endDate: { gt: dateOf(from) } } }),
    db.cafeSaleLine.findMany({ where: { sale: { propertyId, voidedAt: null, date: { gte: dateOf(from), lte: dateOf(to) } } } }),
  ]);
  const blockedBy = new Map<string, number>(), sold = new Map<string, number>(), revenue = new Map<string, Dec>(), bySource = new Map<string, { nights: number; revenue: Dec }>();
  for (const b of blocks) blockedBy.set(b.unitId, (blockedBy.get(b.unitId) ?? 0) + nightsWithin(toYMD(b.startDate), toYMD(b.endDate), from, to));
  for (const s of stays) {
    const n = nightsWithin(toYMD(s.startDate), toYMD(s.endDate), from, to);
    if (n === 0 || s.nights === 0) continue;
    const rev = round2(dec(s.taxable).dividedBy(s.nights).times(n));
    const t = s.unit.type.id;
    sold.set(t, (sold.get(t) ?? 0) + n); revenue.set(t, (revenue.get(t) ?? ZERO).plus(rev));
    const src = bySource.get(s.booking!.source) ?? { nights: 0, revenue: ZERO };
    bySource.set(s.booking!.source, { nights: src.nights + n, revenue: src.revenue.plus(rev) });
  }
  const types = new Map<string, { name: string; units: number; blocked: number }>();
  for (const u of units) { const t = types.get(u.type.id) ?? { name: u.type.name, units: 0, blocked: 0 }; t.units++; t.blocked += blockedBy.get(u.id) ?? 0; types.set(u.type.id, t); }
  const rows = [...types.entries()].map(([id, t]) => ({ id, name: t.name, units: t.units, ...hospitalityMetrics({ unitCount: t.units, days, blockedNights: t.blocked, soldNights: sold.get(id) ?? 0, revenue: revenue.get(id) ?? ZERO }) }));
  const totalSold = [...sold.values()].reduce((a, b) => a + b, 0), totalRev = [...revenue.values()].reduce((a, b) => a.plus(b), ZERO);
  const overall = hospitalityMetrics({ unitCount: units.length, days, blockedNights: [...blockedBy.values()].reduce((a, b) => a + b, 0), soldNights: totalSold, revenue: totalRev });
  const cafe = { units: cafeLines.reduce((s, l) => s + l.quantity, 0), revenue: cafeLines.reduce((s, l) => s.plus(l.taxable), ZERO), cost: cafeLines.reduce((s, l) => s.plus(l.costOfGoods), ZERO) };
  return { from, to, days, unitCount: units.length, overall, byType: rows, bySource: [...bySource.entries()].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.nights - a.nights), cafe };
}

/** Profit & loss, cash movement and a balance snapshot, all straight from the ledger (so it always agrees with the books). */
export async function financialReport(propertyId: string, from: string, to: string) {
  await ensureChartOfAccounts(propertyId);
  const [accounts, sums, asOf] = await Promise.all([
    db.account.findMany({ where: { propertyId } }),
    db.transactionLine.groupBy({ by: ["accountId"], where: { transaction: { propertyId, date: { gte: dateOf(from), lte: dateOf(to) } } }, _sum: { debit: true, credit: true } }),
    trialBalance(propertyId, to),
  ]);
  const by = new Map(sums.map((s) => [s.accountId, s._sum]));
  const move = (a: { id: string }) => ({ d: dec(by.get(a.id)?.debit ?? 0), c: dec(by.get(a.id)?.credit ?? 0) });
  const pnl = profitAndLoss(accounts.filter((a) => a.type === "INCOME" || a.type === "EXPENSE").map((a) => { const { d, c } = move(a); return { code: a.code, name: a.name, type: a.type as "INCOME" | "EXPENSE", amount: a.type === "INCOME" ? c.minus(d) : d.minus(c) }; }));
  const cash = accounts.filter((a) => a.paymentKind).map((a) => { const { d, c } = move(a); const closing = asOf.rows.find((r) => r.id === a.id)?.balance ?? ZERO; return { code: a.code, name: a.name, moneyIn: d, moneyOut: c, closing }; });
  const bal = (code: string) => asOf.rows.find((r) => r.code === code)?.balance ?? ZERO;
  const gst = bal(CODE.GST_OUTPUT).minus(bal(CODE.GST_INPUT));
  return {
    from, to, pnl, cash, totalCash: cash.reduce((s, r) => s.plus(r.closing), ZERO), balanced: asOf.balanced,
    snapshot: { receivables: bal(CODE.RECEIVABLE), guestAdvances: bal(CODE.GUEST_ADVANCES), inventory: bal(CODE.INVENTORY), loans: bal(CODE.LOANS), gstNet: gst, deposits: bal(CODE.SECURITY_DEPOSIT) },
  };
}

export async function attendanceReport(propertyId: string, from: string, to: string) {
  const [emps, rows] = await Promise.all([
    db.employee.findMany({ where: { propertyId }, orderBy: { name: "asc" } }),
    db.attendance.findMany({ where: { employee: { propertyId }, date: { gte: dateOf(from), lte: dateOf(to) } } }),
  ]);
  return emps.map((e) => ({ id: e.id, name: e.name, ...summariseAttendance(rows.filter((r) => r.employeeId === e.id).map((r) => r.status)) }));
}

/** Everything the owner's front page needs in one place; each block is only computed for people allowed to see it. */
export async function dashboard(propertyId: string, today: string, caps: { money: boolean; gst: boolean; ops: boolean; staff: boolean; maint: boolean }) {
  const monthStart = `${today.slice(0, 8)}01`;
  const [tonight, arrivals, departures, tickets, tasks, lowStock, notMarked] = await Promise.all([
    db.stay.count({ where: { propertyId, kind: "BOOKING", active: true, startDate: { lte: dateOf(today) }, endDate: { gt: dateOf(today) }, booking: { status: "CHECKED_IN" } } }),
    db.booking.findMany({ where: { propertyId, status: "CONFIRMED", startDate: dateOf(today) }, include: { guest: { select: { name: true } } } }),
    db.booking.findMany({ where: { propertyId, status: "CHECKED_IN", endDate: dateOf(today) }, include: { guest: { select: { name: true } } } }),
    caps.maint ? db.maintenanceTicket.count({ where: { propertyId, status: { not: "DONE" } } }) : Promise.resolve(null),
    db.task.count({ where: { propertyId, status: "OPEN", dueDate: { lte: dateOf(today) } } }),
    caps.ops ? db.inventoryItem.findMany({ where: { propertyId, active: true }, select: { onHand: true, reorderLevel: true } }) : Promise.resolve(null),
    caps.staff ? db.employee.count({ where: { propertyId, leftOn: null, joinedOn: { lte: dateOf(today) }, attendance: { none: { date: dateOf(today) } } } }) : Promise.resolve(null),
  ]);
  const unitCount = await db.unit.count({ where: { propertyId, active: true } });
  const ops = caps.ops ? await operationalReport(propertyId, addDays(today, -29), today) : null;
  const fin = caps.money ? await financialReport(propertyId, monthStart, today) : null;
  return {
    unitCount, inHouse: tonight, arrivals: arrivals.map((b) => ({ id: b.id, code: b.code, guest: b.guest.name })), departures: departures.map((b) => ({ id: b.id, code: b.code, guest: b.guest.name })),
    openTickets: tickets, tasksDue: tasks, notMarked, ops, fin,
    lowStock: lowStock ? lowStock.filter((i) => i.onHand.lessThanOrEqualTo(0) || (i.reorderLevel.greaterThan(0) && i.onHand.lessThanOrEqualTo(i.reorderLevel))).length : null,
  };
}
