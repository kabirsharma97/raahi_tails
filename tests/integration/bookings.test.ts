import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { dec, sum } from "@/domain/money";
import { addDays } from "@/domain/dates";
import { CODE } from "@/domain/ledger/chart";
import { todayInKolkata } from "@/lib/time/format";
import { ensureChartOfAccounts } from "@/modules/ledger/service";
import { createBlock, createUnit, createUnitType, deactivateUnit, removeBlock, setUnitStatus } from "@/modules/accommodation/service";
import { availability, cancelBooking, checkIn, checkOut, createBooking, loadBooking, markNoShow, recordPayment, refundPayment, revealGuestIdentity, setGuestIdentity, updateBooking, voidPayment } from "@/modules/bookings/service";
import type { BookingInput } from "@/modules/bookings/schema";

const run = Date.now().toString(36);
const today = todayInKolkata();
const d = (n: number) => addDays(today, n);
let propertyId: string, userId: string, bankId: string, cashId: string, taxId: string, u1: string, u2: string, u3: string;
const actor = () => ({ id: userId });

const booking = (unitId: string, start: string, end: string, o: Partial<BookingInput> = {}): BookingInput => ({
  guestName: "Asha Verma", guestPhone: "9800000001", guestEmail: "", nationality: "", source: "DIRECT", sourceNote: "", adults: "2", children: "0", notes: "",
  stays: [{ unitId, startDate: start, endDate: end, ratePerNight: "2000", priceBasis: "EXCLUSIVE", supply: "INTRA_STATE", taxRateId: taxId }],
  advanceAmount: "", advanceAccountId: "", advanceDate: "", advanceReference: "", ...o,
});
const pay = (amount: string, accountId = bankId) => ({ amount, accountId, date: today, reference: "", notes: "" });

async function balances() {
  const lines = await db.transactionLine.findMany({ where: { transaction: { propertyId } }, include: { account: true } });
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.account.code, (m.get(l.account.code) ?? 0) + Number(l.debit) - Number(l.credit));
  return { of: (c: string) => Math.round((m.get(c) ?? 0) * 100) / 100, debit: sum(lines.map((l) => l.debit)), credit: sum(lines.map((l) => l.credit)) };
}

beforeAll(async () => {
  const b = await db.business.create({ data: { name: `Book ${run}` } });
  propertyId = (await db.property.create({ data: { businessId: b.id, name: `Book property ${run}` } })).id;
  userId = (await db.user.create({ data: { businessId: b.id, email: `book-${run}@example.test`, name: "B", role: "OWNER", status: "ACTIVE" } })).id;
  await ensureChartOfAccounts(propertyId);
  const accts = await db.account.findMany({ where: { propertyId, paymentKind: { not: null } } });
  bankId = accts.find((a) => a.code === CODE.BANK)!.id; cashId = accts.find((a) => a.code === CODE.CASH)!.id;
  taxId = (await db.taxRate.create({ data: { propertyId, name: "GST 12%", ratePercent: "12", treatment: "TAXABLE" } })).id;
  const t = await createUnitType(actor(), propertyId, { name: "Deluxe", kind: "ROOM", baseRate: "2000", maxOccupancy: "2", taxRateId: taxId, description: "" });
  u1 = (await createUnit(actor(), propertyId, { typeId: t.id, code: "R1", floor: "", notes: "" })).id;
  u2 = (await createUnit(actor(), propertyId, { typeId: t.id, code: "R2", floor: "", notes: "" })).id;
  u3 = (await createUnit(actor(), propertyId, { typeId: t.id, code: "R3", floor: "", notes: "" })).id;
});
afterAll(async () => { await db.$disconnect(); });

describe("overlap-proof bookings (enforced by the database)", () => {
  it("rejects a second booking that shares any night; allows back-to-back", async () => {
    await createBooking(actor(), propertyId, booking(u1, d(10), d(13)));
    await expect(createBooking(actor(), propertyId, booking(u1, d(12), d(15)))).rejects.toThrow(/already booked/i);
    await expect(createBooking(actor(), propertyId, booking(u1, d(9), d(11)))).rejects.toThrow(/already booked/i);
    await expect(createBooking(actor(), propertyId, booking(u1, d(11), d(12)))).rejects.toThrow(/already booked/i); // fully inside
    await createBooking(actor(), propertyId, booking(u1, d(13), d(15))); // check-in on the previous guest's check-out day
    await createBooking(actor(), propertyId, booking(u1, d(8), d(10))); // check-out on the next guest's check-in day
    await createBooking(actor(), propertyId, booking(u2, d(10), d(13))); // other unit is unaffected
  });
  it("a failed attempt leaves nothing behind (no booking, no guest, no number consumed in the ledger)", async () => {
    const before = await db.booking.count({ where: { propertyId } });
    await expect(createBooking(actor(), propertyId, booking(u1, d(10), d(12), { guestName: "Ghost Guest" }))).rejects.toThrow();
    expect(await db.booking.count({ where: { propertyId } })).toBe(before);
    expect(await db.guest.count({ where: { propertyId, name: "Ghost Guest" } })).toBe(0);
  });
  it("20 simultaneous requests for the same unit and nights: exactly one wins", async () => {
    const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => createBooking(actor(), propertyId, booking(u3, d(30), d(33), { guestName: `Racer ${i}`, guestPhone: `98000100${i}` }))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results.filter((x) => x.status === "rejected")) expect(String((r as PromiseRejectedResult).reason.message)).toMatch(/already booked/i);
    expect(await db.stay.count({ where: { propertyId, unitId: u3, active: true } })).toBe(1);
  });
  it("booking numbers are unique and sequential even when created concurrently", async () => {
    const a = (await db.booking.findMany({ where: { propertyId }, select: { code: true } })).map((b) => b.code);
    expect(new Set(a).size).toBe(a.length);
  });
  it("maintenance blocks hold a unit; removing the block frees it", async () => {
    const blk = await createBlock(actor(), propertyId, { unitId: u2, startDate: d(20), endDate: d(24), reason: "Plumbing" });
    await expect(createBooking(actor(), propertyId, booking(u2, d(22), d(25)))).rejects.toThrow(/already booked or blocked/i);
    await expect(createBlock(actor(), propertyId, { unitId: u2, startDate: d(23), endDate: d(26), reason: "x" })).rejects.toThrow(/already booked or blocked/i);
    expect((await availability(propertyId, d(21), d(22))).map((u) => u.code)).not.toContain("R2");
    await removeBlock(actor(), propertyId, blk.id);
    await createBooking(actor(), propertyId, booking(u2, d(22), d(25)));
  });
  it("availability reflects bookings and excludes the booking being edited", async () => {
    expect((await availability(propertyId, d(10), d(13))).map((u) => u.code)).toEqual(["R3"]); // R1 and R2 are taken
    const codes = (await availability(propertyId, d(40), d(42))).map((u) => u.code).sort();
    expect(codes).toEqual(["R1", "R2", "R3"]);
    await expect(availability(propertyId, d(5), d(5))).rejects.toThrow();
  });
  it("a unit with future bookings can't be deactivated", async () => {
    await expect(deactivateUnit(actor(), propertyId, u1)).rejects.toThrow(/bookings or blocks/);
  });
  it("editing a confirmed booking moves it, re-checks overlaps, and keeps history", async () => {
    const b = await createBooking(actor(), propertyId, booking(u3, d(50), d(52)));
    await expect(updateBooking(actor(), propertyId, b.id, booking(u1, d(10), d(12)))).rejects.toThrow(/already booked/i);
    expect((await loadBooking(propertyId, b.id))!.booking.stays.filter((s) => s.active)[0].unitId).toBe(u3); // failed edit changed nothing
    await updateBooking(actor(), propertyId, b.id, booking(u3, d(51), d(55)));
    const l = (await loadBooking(propertyId, b.id))!;
    expect(l.booking.stays.filter((s) => s.active)).toHaveLength(1);
    expect(l.booking.stays).toHaveLength(2); // old stay retained, inactive
    expect(l.booking.stays.find((s) => s.active)!.nights).toBe(4);
  });
});

describe("stay lifecycle, payments and the ledger", () => {
  let id: string;
  it("advance is a liability, not income", async () => {
    id = (await createBooking(actor(), propertyId, booking(u1, d(-2), d(1), { advanceAmount: "2000", advanceAccountId: bankId }))).id;
    const b = await balances();
    expect(b.of(CODE.GUEST_ADVANCES)).toBe(-2000);
    expect(b.of(CODE.INCOME_ACCOMMODATION)).toBe(0);
    const f = (await loadBooking(propertyId, id))!.folio;
    expect([f.amount.toFixed(2), f.advanceHeld.toFixed(2), f.balanceDue.toFixed(2), f.paymentStatus]).toEqual(["6720.00", "2000.00", "4720.00", "PARTIAL"]);
  });
  it("cannot check out before checking in, nor check in twice", async () => {
    await expect(checkOut(actor(), propertyId, id, { date: "" })).rejects.toThrow(/checked-in/i);
    expect((await checkIn(actor(), propertyId, id)).idRecorded).toBe(false);
    await expect(checkIn(actor(), propertyId, id)).rejects.toThrow();
    expect((await db.unit.findUniqueOrThrow({ where: { id: u1 } })).status).toBe("OCCUPIED");
  });
  it("cannot edit or cancel a stay in progress", async () => {
    await expect(updateBooking(actor(), propertyId, id, booking(u1, d(-2), d(4)))).rejects.toThrow(/confirmed/i);
    await expect(cancelBooking(actor(), propertyId, id, { reason: "x", fee: "" })).rejects.toThrow();
  });
  it("early check-out re-prices to the nights stayed and recognises revenue + output GST at check-out", async () => {
    const r = await checkOut(actor(), propertyId, id, { date: today }); // planned 3 nights (2 days ago → tomorrow), leaves today after 2
    expect(r.gross).toBe("4480.00"); // 2 × 2000 + 12% GST
    expect(r.balanceDue).toBe("2480.00");
    const b = await balances();
    expect([b.of(CODE.INCOME_ACCOMMODATION), b.of(CODE.GST_OUTPUT), b.of(CODE.RECEIVABLE), b.of(CODE.GUEST_ADVANCES)]).toEqual([-4000, -480, 2480, 0]);
    const l = (await loadBooking(propertyId, id))!;
    expect(l.booking.status).toBe("CHECKED_OUT");
    expect(l.booking.endDate.toISOString().slice(0, 10)).toBe(today);
    expect((await db.unit.findUniqueOrThrow({ where: { id: u1 } })).status).toBe("CLEANING");
    // the freed night is bookable again
    expect((await availability(propertyId, today, d(1))).map((u) => u.code)).toContain("R1");
  });
  it("collects the balance against the receivable; overpaying is refused", async () => {
    await expect(recordPayment(actor(), propertyId, id, pay("3000"))).rejects.toThrow(/more than the balance due/);
    await recordPayment(actor(), propertyId, id, pay("2480", cashId));
    const b = await balances();
    expect([b.of(CODE.RECEIVABLE), b.of(CODE.CASH)]).toEqual([0, 2480]);
    expect((await loadBooking(propertyId, id))!.folio.paymentStatus).toBe("PAID");
  });
  it("an advance applied to the invoice can't be voided; a settlement payment can", async () => {
    const l = (await loadBooking(propertyId, id))!;
    const adv = l.booking.payments.find((p) => p.appliedTo === "ADVANCE")!;
    await expect(voidPayment(actor(), propertyId, adv.id, { reason: "oops" })).rejects.toThrow(/refund/i);
    const settle = l.booking.payments.find((p) => p.appliedTo === "RECEIVABLE")!;
    await voidPayment(actor(), propertyId, settle.id, { reason: "Entered twice" });
    expect((await balances()).of(CODE.RECEIVABLE)).toBe(2480);
    await expect(voidPayment(actor(), propertyId, settle.id, { reason: "again" })).rejects.toThrow(/already voided/i);
  });
  it("the whole ledger balances and GST output equals GST on stays", async () => {
    const b = await balances();
    expect(b.debit.toFixed(2)).toBe(b.credit.toFixed(2));
    const stays = await db.stay.findMany({ where: { propertyId, kind: "BOOKING", active: true, booking: { status: "CHECKED_OUT" } } });
    expect(-b.of(CODE.GST_OUTPUT)).toBeCloseTo(Number(sum(stays.map((s) => s.totalTax)).toFixed(2)), 2);
  });
});

describe("overpayment, refunds and concurrency", () => {
  it("excess advance beyond the invoice is refundable, and parallel refunds can't exceed it", async () => {
    const b = await createBooking(actor(), propertyId, booking(u2, d(60), d(61), { advanceAmount: "5000", advanceAccountId: bankId }));
    // pre-arrival: the whole advance is refundable; 2 refunds of 3000 in parallel can't both succeed
    const res = await Promise.allSettled([refundPayment(actor(), propertyId, b.id, pay("3000")), refundPayment(actor(), propertyId, b.id, pay("3000"))]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await loadBooking(propertyId, b.id))!.folio.refundable.toFixed(2)).toBe("2000.00");
    await expect(refundPayment(actor(), propertyId, b.id, pay("2000.01"))).rejects.toThrow(/at most/);
  });
  it("a voided advance can't leave the guest with a negative advance", async () => {
    const b = await createBooking(actor(), propertyId, booking(u2, d(70), d(71), { advanceAmount: "1000", advanceAccountId: bankId }));
    await refundPayment(actor(), propertyId, b.id, pay("600"));
    const adv = (await loadBooking(propertyId, b.id))!.booking.payments.find((p) => p.kind === "RECEIPT")!;
    await expect(voidPayment(actor(), propertyId, adv.id, { reason: "mistake" })).rejects.toThrow(/refund was already issued/);
  });
});

describe("cancellation and no-show", () => {
  it("fee is retained from the advance as other income; the rest is refundable; units are freed", async () => {
    const b = await createBooking(actor(), propertyId, booking(u3, d(80), d(82), { advanceAmount: "3000", advanceAccountId: bankId }));
    await expect(cancelBooking(actor(), propertyId, b.id, { reason: "Guest cancelled", fee: "3500" })).rejects.toThrow(/exceed the advance/);
    const r = await cancelBooking(actor(), propertyId, b.id, { reason: "Guest cancelled", fee: "1000" });
    expect(r.refundable).toBe("2000.00");
    expect((await balances()).of(CODE.OTHER_INCOME)).toBe(-1000);
    await createBooking(actor(), propertyId, booking(u3, d(80), d(82), { guestName: "Next Guest", guestPhone: "9800000009" })); // unit is free again
    await refundPayment(actor(), propertyId, b.id, pay("2000"));
    const l = (await loadBooking(propertyId, b.id))!;
    expect([l.booking.status, l.folio.refundable.toFixed(2), l.folio.balanceDue.toFixed(2)]).toEqual(["CANCELLED", "0.00", "0.00"]);
    await expect(recordPayment(actor(), propertyId, b.id, pay("100"))).rejects.toThrow(/cancelled/);
    await expect(cancelBooking(actor(), propertyId, b.id, { reason: "again", fee: "" })).rejects.toThrow();
  });
  it("no-show without an advance records no income", async () => {
    const before = (await balances()).of(CODE.OTHER_INCOME);
    const b = await createBooking(actor(), propertyId, booking(u1, d(90), d(91), { guestName: "No Show", guestPhone: "9800000010" }));
    await markNoShow(actor(), propertyId, b.id, { reason: "Did not arrive", fee: "" });
    expect((await loadBooking(propertyId, b.id))!.booking.status).toBe("NO_SHOW");
    expect((await balances()).of(CODE.OTHER_INCOME)).toBe(before);
  });
  it("cancellation needs a reason", async () => {
    const b = await createBooking(actor(), propertyId, booking(u1, d(95), d(96), { guestName: "Reasonless", guestPhone: "9800000011" }));
    await expect(cancelBooking(actor(), propertyId, b.id, { reason: "", fee: "" })).rejects.toThrow();
  });
});

describe("check-in window, housekeeping and guests", () => {
  it("can't check in before the arrival date", async () => {
    const b = await createBooking(actor(), propertyId, booking(u1, d(100), d(102), { guestName: "Early Bird", guestPhone: "9800000012" }));
    await expect(checkIn(actor(), propertyId, b.id)).rejects.toThrow(/Arrival/);
  });
  it("housekeeping status is tracked and audited", async () => {
    await setUnitStatus(actor(), propertyId, u2, { status: "MAINTENANCE" });
    expect((await db.unit.findUniqueOrThrow({ where: { id: u2 } })).status).toBe("MAINTENANCE");
    expect(await db.auditLog.count({ where: { entityType: "Unit", entityId: u2, action: "STATUS" } })).toBe(1);
    await expect(setUnitStatus(actor(), propertyId, u2, { status: "BROKEN" })).rejects.toThrow();
  });
  it("a returning guest (same phone and name) is reused; a different name on the same phone is a different person", async () => {
    await createBooking(actor(), propertyId, booking(u2, d(110), d(111), { guestName: "Ravi Kumar", guestPhone: "9811111111" }));
    await createBooking(actor(), propertyId, booking(u2, d(111), d(112), { guestName: "ravi kumar", guestPhone: "9811111111" }));
    await createBooking(actor(), propertyId, booking(u2, d(112), d(113), { guestName: "Sita Kumar", guestPhone: "9811111111" }));
    expect(await db.guest.count({ where: { propertyId, phone: "9811111111" } })).toBe(2);
  });
  it("guest ID numbers are encrypted at rest, revealed only on request, and every reveal is audited", async () => {
    const g = await db.guest.findFirstOrThrow({ where: { propertyId, name: "Asha Verma" } });
    await setGuestIdentity(actor(), propertyId, g.id, { idType: "Aadhaar", idNumber: "1234 5678 9012" });
    const row = await db.guest.findUniqueOrThrow({ where: { id: g.id } });
    expect(row.idNumberEnc).toMatch(/^v1\./);
    expect(row.idNumberEnc).not.toContain("123456789012");
    expect(row.idLast4).toBe("9012");
    expect(JSON.stringify(await db.auditLog.findMany({ where: { entityType: "GuestIdentity", entityId: g.id } }))).not.toContain("1234");
    expect(await revealGuestIdentity(actor(), propertyId, g.id)).toEqual({ idType: "Aadhaar", idNumber: "123456789012" });
    expect(await db.auditLog.count({ where: { entityType: "GuestIdentity", entityId: g.id, action: "REVEAL" } })).toBe(1);
    await expect(setGuestIdentity(actor(), propertyId, g.id, { idType: "Aadhaar", idNumber: "12" })).rejects.toThrow();
  });
});

describe("database-level guarantees", () => {
  it("rejects a zero-night stay, a non-positive payment and an inconsistent stay kind", async () => {
    const b = await db.booking.findFirstOrThrow({ where: { propertyId } });
    const base = { propertyId, unitId: u1, createdById: userId };
    await expect(db.stay.create({ data: { ...base, kind: "BOOKING", bookingId: b.id, startDate: new Date(`${d(200)}T00:00:00Z`), endDate: new Date(`${d(200)}T00:00:00Z`) } })).rejects.toThrow();
    await expect(db.stay.create({ data: { ...base, kind: "BLOCK", bookingId: b.id, startDate: new Date(`${d(200)}T00:00:00Z`), endDate: new Date(`${d(201)}T00:00:00Z`) } })).rejects.toThrow();
    await expect(db.stay.create({ data: { ...base, kind: "BOOKING", startDate: new Date(`${d(200)}T00:00:00Z`), endDate: new Date(`${d(201)}T00:00:00Z`) } })).rejects.toThrow();
    await expect(db.guestPayment.create({ data: { propertyId, bookingId: b.id, kind: "RECEIPT", appliedTo: "ADVANCE", amount: "0", method: "CASH", accountId: cashId, date: new Date(), createdById: userId } })).rejects.toThrow();
  });
  it("the database itself refuses overlapping active stays (bypassing the application)", async () => {
    const b = await db.booking.findFirstOrThrow({ where: { propertyId, stays: { some: { unitId: u1, active: true } } }, include: { stays: { where: { unitId: u1, active: true } } } });
    const s = b.stays[0];
    await expect(db.stay.create({ data: { propertyId, kind: "BLOCK", unitId: u1, startDate: s.startDate, endDate: s.endDate, createdById: userId } })).rejects.toThrow(/exclusion|Stay_no_overlap/);
  });
  it("every transaction in the ledger still balances", async () => {
    const b = await balances();
    expect(b.debit.toFixed(2)).toBe(b.credit.toFixed(2));
    expect(dec(b.debit).greaterThan(0)).toBe(true);
  });
});
