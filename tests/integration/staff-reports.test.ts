import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addDays } from "@/domain/dates";
import { CODE } from "@/domain/ledger/chart";
import { todayInKolkata } from "@/lib/time/format";
import { ensureChartOfAccounts } from "@/modules/ledger/service";
import { createBlock, createUnit, createUnitType } from "@/modules/accommodation/service";
import { checkIn, checkOut, createBooking, cancelBooking } from "@/modules/bookings/service";
import { recordExpense } from "@/modules/expenses/service";
import { attendanceForDay, attendanceForMonth, createEmployee, createTask, decideLeave, endEmployment, listEmployees, listLeaves, listSalaries, listTasks, markAttendance, paySalary, requestLeave, setTaskDone, voidSalary } from "@/modules/staff/service";
import { createTicket, listTickets, recordIncident, safetyFor, setSafetyItem, updateTicket } from "@/modules/maintenance/service";
import { attendanceReport, dashboard, financialReport, operationalReport } from "@/modules/reports/service";

const run = Date.now().toString(36);
const today = todayInKolkata();
const d = (n: number) => addDays(today, n);
let propertyId: string, businessId: string, ownerId: string, staffId: string, otherId: string, bankId: string, u1: string, u2: string, taxId: string;
const actor = () => ({ id: ownerId });

const booking = (unitId: string, start: string, end: string) => ({
  guestName: "Test Guest", guestPhone: "9800000002", guestEmail: "", nationality: "", source: "DIRECT" as const, sourceNote: "", adults: "2", children: "0", notes: "",
  stays: [{ unitId, startDate: start, endDate: end, ratePerNight: "2000", priceBasis: "EXCLUSIVE" as const, supply: "INTRA_STATE" as const, taxRateId: taxId }],
  advanceAmount: "", advanceAccountId: "", advanceDate: "", advanceReference: "",
});

beforeAll(async () => {
  const b = await db.business.create({ data: { name: `Staff ${run}` } });
  businessId = b.id;
  propertyId = (await db.property.create({ data: { businessId, name: `Staff property ${run}`, stage: "LIVE" } })).id;
  const mk = async (n: string, role: "OWNER" | "STAFF") => (await db.user.create({ data: { businessId, email: `${n}-${run}@example.test`, name: n, role, status: "ACTIVE" } })).id;
  ownerId = await mk("owner", "OWNER"); staffId = await mk("staff", "STAFF"); otherId = await mk("other", "STAFF");
  await ensureChartOfAccounts(propertyId);
  bankId = (await db.account.findFirstOrThrow({ where: { propertyId, code: CODE.BANK } })).id;
  taxId = (await db.taxRate.create({ data: { propertyId, name: "GST 12%", ratePercent: "12", treatment: "TAXABLE" } })).id;
  const t = await createUnitType(actor(), propertyId, { name: "Deluxe", kind: "ROOM", baseRate: "2000", maxOccupancy: "2", taxRateId: taxId, description: "" });
  u1 = (await createUnit(actor(), propertyId, { typeId: t.id, code: "R1", floor: "", notes: "" })).id;
  u2 = (await createUnit(actor(), propertyId, { typeId: t.id, code: "R2", floor: "", notes: "" })).id;
});
afterAll(async () => { await db.$disconnect(); });

describe("employees, attendance, leave and salary", () => {
  let emp: string;
  it("hides salary from anyone without staff.salary, and ignores salary input from them", async () => {
    await createEmployee(actor(), propertyId, { name: "Dev Kumar", phone: "", jobTitle: "Cook", joinedOn: d(-60), monthlySalary: "15000", notes: "" }, true);
    await createEmployee(actor(), propertyId, { name: "Mina Devi", phone: "", jobTitle: "Housekeeper", joinedOn: d(-60), monthlySalary: "99999", notes: "" }, false);
    expect((await listEmployees(propertyId, true)).find((e) => e.name === "Dev Kumar")!.monthlySalary!.toString()).toBe("15000");
    const hidden = await listEmployees(propertyId, false);
    expect(hidden.every((e) => e.monthlySalary === null)).toBe(true);
    expect((await db.employee.findFirstOrThrow({ where: { propertyId, name: "Mina Devi" } })).monthlySalary).toBeNull();
    emp = hidden.find((e) => e.name === "Dev Kumar")!.id;
  });
  it("marks attendance per day, upserts, clears, and rejects future dates", async () => {
    await markAttendance(actor(), propertyId, { date: d(-1), entries: [{ employeeId: emp, status: "PRESENT" }] });
    await markAttendance(actor(), propertyId, { date: d(-1), entries: [{ employeeId: emp, status: "HALF_DAY" }] });
    expect((await attendanceForDay(propertyId, d(-1))).get(emp)).toBe("HALF_DAY");
    await markAttendance(actor(), propertyId, { date: d(-2), entries: [{ employeeId: emp, status: "PRESENT" }] });
    const rep = await attendanceReport(propertyId, d(-5), d(0));
    expect(rep.find((r) => r.id === emp)).toMatchObject({ present: 1, halfDay: 1, daysWorked: 1.5 });
    await markAttendance(actor(), propertyId, { date: d(-2), entries: [{ employeeId: emp, status: "" }] });
    expect((await attendanceForDay(propertyId, d(-2))).has(emp)).toBe(false);
    await expect(markAttendance(actor(), propertyId, { date: d(3), entries: [{ employeeId: emp, status: "PRESENT" }] })).rejects.toThrow(/future/);
    expect((await attendanceForMonth(propertyId, d(-1).slice(0, 7))).length).toBeGreaterThan(0);
  });
  it("leave requests are decided once", async () => {
    await requestLeave(actor(), propertyId, { employeeId: emp, startDate: d(5), endDate: d(7), kind: "Casual", reason: "" });
    const l = (await listLeaves(propertyId))[0];
    await decideLeave(actor(), propertyId, l.id, true);
    await expect(decideLeave(actor(), propertyId, l.id, false)).rejects.toThrow(/already decided/);
    await expect(requestLeave(actor(), propertyId, { employeeId: emp, startDate: d(7), endDate: d(5), kind: "x", reason: "" })).rejects.toThrow();
  });
  it("salary posts as an expense and voiding reverses it", async () => {
    const before = await db.transactionLine.count({ where: { transaction: { propertyId } } });
    const p = await paySalary(actor(), propertyId, { employeeId: emp, month: d(-30).slice(0, 7), amount: "15000", date: today, paymentAccountId: bankId, note: "" });
    const lines = await db.transactionLine.findMany({ where: { transactionId: p.transactionId ?? (await db.salaryPayment.findUniqueOrThrow({ where: { id: p.id } })).transactionId! }, include: { account: true } });
    expect(lines.map((l) => l.account.code).sort()).toEqual([CODE.BANK, CODE.SALARY_EXPENSE].sort());
    await voidSalary(actor(), propertyId, p.id, { reason: "Wrong month" });
    await expect(voidSalary(actor(), propertyId, p.id, { reason: "again" })).rejects.toThrow(/already voided/);
    expect((await listSalaries(propertyId))[0].voidedAt).not.toBeNull();
    expect(await db.transactionLine.count({ where: { transaction: { propertyId } } })).toBe(before + 4);
  });
  it("rejects a bad month at the database too", async () => {
    await expect(db.salaryPayment.create({ data: { employeeId: emp, month: "2026-13", amount: "10", date: new Date(), paymentAccountId: bankId, paymentMethod: "CASH", createdById: ownerId } })).rejects.toThrow();
  });
  it("ending employment keeps history and can't precede the joining date", async () => {
    await expect(endEmployment(actor(), propertyId, emp, d(-100))).rejects.toThrow(/before the joining/);
    await endEmployment(actor(), propertyId, emp, today);
    expect((await listEmployees(propertyId, true)).some((e) => e.id === emp)).toBe(false);
    expect((await listEmployees(propertyId, true, true)).some((e) => e.id === emp)).toBe(true);
  });
});

describe("tasks and maintenance: staff only touch what is theirs", () => {
  it("a staff member can complete only their own tasks", async () => {
    await createTask(actor(), propertyId, { title: "Clean R1", details: "", assigneeId: staffId, dueDate: today });
    const t = (await listTasks(propertyId, staffId))[0];
    expect((await listTasks(propertyId, otherId)).length).toBe(0);
    await expect(setTaskDone({ id: otherId }, propertyId, t.id, true, false)).rejects.toThrow(/not found/i);
    await setTaskDone({ id: staffId }, propertyId, t.id, true, false);
    expect((await db.task.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("DONE");
    await expect(createTask(actor(), propertyId, { title: "x", details: "", assigneeId: "nobody", dueDate: "" })).rejects.toThrow(/Assignee/);
  });
  it("tickets: the assignee updates theirs, others cannot", async () => {
    await createTicket(actor(), propertyId, { title: "Leaking tap", details: "", unitId: u1, priority: "HIGH", assigneeId: staffId }, true);
    await createTicket({ id: otherId }, propertyId, { title: "Bulb out", details: "", unitId: "", priority: "LOW", assigneeId: staffId }, false); // reporter can't assign
    const all = await listTickets(propertyId, null);
    const tap = all.find((x) => x.title === "Leaking tap")!, bulb = all.find((x) => x.title === "Bulb out")!;
    expect(bulb.assigneeId).toBeNull();
    expect(tap.unitCode).toBe("R1");
    await expect(updateTicket({ id: otherId }, propertyId, tap.id, { status: "DONE", resolution: "" }, false)).rejects.toThrow(/not found/i);
    await updateTicket({ id: staffId }, propertyId, tap.id, { status: "DONE", resolution: "Washer replaced" }, false);
    const done = await db.maintenanceTicket.findUniqueOrThrow({ where: { id: tap.id } });
    expect([done.status, done.resolution]).toEqual(["DONE", "Washer replaced"]);
    expect(done.completedAt).not.toBeNull();
    expect((await listTickets(propertyId, staffId)).map((x) => x.title)).toEqual(["Leaking tap"]);
  });
  it("incidents are recorded (not future-dated) and safety items persist per year", async () => {
    await recordIncident(actor(), propertyId, { date: today, kind: "Water / flooding", severity: "MINOR", description: "Roof leak in R2", actionTaken: "" });
    await expect(recordIncident(actor(), propertyId, { date: d(2), kind: "x", severity: "MINOR", description: "x", actionTaken: "" })).rejects.toThrow(/future/);
    await expect(db.incident.create({ data: { propertyId, date: new Date(), kind: "x", severity: "HUGE", description: "x", reportedById: ownerId } })).rejects.toThrow();
    await setSafetyItem(actor(), propertyId, { season: "MONSOON", year: 2026, itemKey: "drainage", done: true, note: "" });
    await setSafetyItem(actor(), propertyId, { season: "MONSOON", year: 2026, itemKey: "drainage", done: false, note: "redo" });
    const rows = await safetyFor(propertyId, 2026);
    expect(rows).toHaveLength(1);
    expect(rows[0].done).toBe(false);
  });
});

describe("reports", () => {
  it("occupancy, ADR and RevPAR from bookings and blocks", async () => {
    const b = await createBooking(actor(), propertyId, booking(u1, d(-3), d(1))); // 4 nights in the window (d-3 … d0); check-out day d1 is not a night
    await checkIn(actor(), propertyId, b.id);
    await createBooking(actor(), propertyId, booking(u2, d(-3), d(-2))); // 1 night
    const cancelled = await createBooking(actor(), propertyId, booking(u2, d(2), d(4)));
    await cancelBooking(actor(), propertyId, cancelled.id, { reason: "x", fee: "" });
    await createBlock(actor(), propertyId, { unitId: u2, startDate: d(-1), endDate: d(1), reason: "Painting" }); // blocks d(-1), d(0)
    const r = await operationalReport(propertyId, d(-3), d(0)); // 4 days × 2 units = 8, minus 2 blocked = 6 available
    expect(r.overall.availableNights).toBe(6);
    expect(r.overall.soldNights).toBe(5); // 4 + 1; the cancelled booking does not count
    expect(r.overall.occupancyPct!.toString()).toBe("83.3");
    expect(r.overall.revenue.toFixed(2)).toBe("10000.00");
    expect(r.overall.adr!.toFixed(2)).toBe("2000.00");
    expect(r.overall.revPar!.toFixed(2)).toBe("1666.67");
    expect(r.byType).toHaveLength(1);
  });
  it("P&L comes from the ledger and the books balance", async () => {
    await recordExpense(actor(), propertyId, { date: today, category: "UTILITIES", description: "Power", vendor: "", reference: "", notes: "", enteredAmount: "1000", priceBasis: "EXCLUSIVE", supply: "INTRA_STATE", taxRateId: "", itcEligible: false, paymentAccountId: bankId });
    const f = await financialReport(propertyId, d(-30), today);
    expect(f.balanced).toBe(true);
    expect(f.pnl.operating.find((l) => l.code === CODE.UTILITIES_EXPENSE)!.amount.toString()).toBe("1000");
    // The salary was voided, so net salary expense is zero and not listed.
    expect(f.pnl.operating.find((l) => l.code === CODE.SALARY_EXPENSE)).toBeUndefined();
    expect(f.pnl.netProfit.toString()).toBe("-1000");
    expect(f.cash.find((c) => c.code === CODE.BANK)!.closing.toString()).toBe("-1000");
  });
  it("revenue is recognised at check-out in the ledger", async () => {
    const b = await db.booking.findFirstOrThrow({ where: { propertyId, status: "CHECKED_IN" } });
    await checkOut(actor(), propertyId, b.id, { date: today });
    const f = await financialReport(propertyId, d(-30), today);
    expect(f.pnl.totalRevenue.toFixed(2)).toBe("6000.00"); // checked out today after 3 nights (re-priced)
    expect(f.snapshot.receivables.toFixed(2)).toBe("6720.00");
  });
  it("the dashboard only computes what the caller may see", async () => {
    const lean = await dashboard(propertyId, today, { money: false, gst: false, ops: false, staff: false, maint: false });
    expect([lean.fin, lean.ops, lean.openTickets, lean.lowStock, lean.notMarked]).toEqual([null, null, null, null, null]);
    const full = await dashboard(propertyId, today, { money: true, gst: true, ops: true, staff: true, maint: true });
    expect(full.fin).not.toBeNull();
    expect(full.unitCount).toBe(2);
    expect(full.openTickets).toBe(1); // the bulb
  });
});
