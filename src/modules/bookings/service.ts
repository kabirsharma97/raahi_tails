import "server-only";
import type { Prisma, PaymentMethod } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { decryptField, encryptField } from "@/lib/crypto";
import { dateOf, int, opt } from "@/lib/parse";
import { todayInKolkata } from "@/lib/time/format";
import { D, ZERO, dec, sum, toDb, type Dec } from "@/domain/money";
import { addDays, toYMD, type YMD } from "@/domain/dates";
import { priceStay } from "@/domain/booking/stay";
import { summariseFolio } from "@/domain/booking/folio";
import { canTransition, checkInProblem, checkOutProblem } from "@/domain/booking/lifecycle";
import { postCancellationFee, postGuestReceipt, postGuestRefund, postStayInvoice } from "@/domain/ledger/posting";
import { ensureChartOfAccounts, postTransaction, reverseTransaction } from "@/modules/ledger/service";
import { mapOverlap } from "@/modules/accommodation/service";
import { bookingSchema, cancelSchema, checkoutSchema, identitySchema, paymentSchema, voidPaymentSchema, type BookingInput, type CancelInput, type CheckoutInput, type IdentityInput, type PaymentInput } from "./schema";

type Tx = Prisma.TransactionClient;
type Actor = { id: string };
const KIND_TO_METHOD: Record<string, PaymentMethod> = { CASH: "CASH", BANK: "BANK_TRANSFER", UPI: "UPI" };

// ------------------------------------------------------------------------------------------ helpers
/** Serialises concurrent changes to one booking (payments, refunds, status changes). */
async function lockBooking(tx: Tx, id: string) { await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${id} FOR UPDATE`; }

async function payAccount(propertyId: string, id: string) {
  await ensureChartOfAccounts(propertyId);
  const a = await db.account.findFirst({ where: { id, propertyId, active: true, paymentKind: { not: null } } });
  if (!a) throw new AppError("Choose a valid cash, bank or UPI account.");
  return a;
}

async function folioOf(tx: Tx, b: { id: string; finalisedAt: Date | null; finalAmount: Prisma.Decimal | null; advanceApplied: Prisma.Decimal | null }, excludePaymentId?: string) {
  const [stays, payments] = await Promise.all([
    tx.stay.findMany({ where: { bookingId: b.id, active: true, kind: "BOOKING" }, select: { gross: true } }),
    tx.guestPayment.findMany({ where: { bookingId: b.id, voidedAt: null, ...(excludePaymentId ? { id: { not: excludePaymentId } } : {}) } }),
  ]);
  return summariseFolio({
    openGross: sum(stays.map((s) => s.gross)),
    finalised: b.finalisedAt ? { amount: b.finalAmount!, advanceApplied: b.advanceApplied! } : null,
    payments: payments.map((p) => ({ kind: p.kind, appliedTo: p.appliedTo, amount: p.amount })),
  });
}

async function priceLines(propertyId: string, lines: BookingInput["stays"]) {
  const rateIds = [...new Set(lines.map((l) => l.taxRateId).filter(Boolean))];
  const rates = await db.taxRate.findMany({ where: { propertyId, id: { in: rateIds } } });
  const units = await db.unit.findMany({ where: { propertyId, active: true, id: { in: lines.map((l) => l.unitId) } } });
  return lines.map((l) => {
    const unit = units.find((u) => u.id === l.unitId);
    if (!unit) throw new AppError("One of the selected units no longer exists.");
    const rate = l.taxRateId ? rates.find((r) => r.id === l.taxRateId) : undefined;
    if (l.taxRateId && !rate) throw new AppError("Tax rate not found.");
    const treatment = rate?.treatment ?? "NON_GST";
    const p = priceStay({ startDate: l.startDate, endDate: l.endDate, ratePerNight: l.ratePerNight, priceBasis: l.priceBasis, supply: l.supply, ratePercent: rate?.ratePercent ?? 0, treatment });
    return { unit, line: l, rate, price: p, treatment };
  });
}

const stayData = (propertyId: string, bookingId: string, actorId: string, x: Awaited<ReturnType<typeof priceLines>>[number]) => ({
  propertyId, bookingId, kind: "BOOKING" as const, unitId: x.unit.id, startDate: dateOf(x.line.startDate), endDate: dateOf(x.line.endDate), createdById: actorId,
  ratePerNight: toDb(x.line.ratePerNight), priceBasis: x.line.priceBasis, supply: x.line.supply, taxRateId: x.rate?.id ?? null, ratePercent: x.price.ratePercent.toFixed(3), treatment: x.treatment,
  nights: x.price.nights, taxable: toDb(x.price.taxable), cgst: toDb(x.price.cgst), sgst: toDb(x.price.sgst), igst: toDb(x.price.igst), totalTax: toDb(x.price.totalTax), gross: toDb(x.price.gross),
});

async function syncBookingDates(tx: Tx, bookingId: string) {
  const a = await tx.stay.aggregate({ where: { bookingId, active: true, kind: "BOOKING" }, _min: { startDate: true }, _max: { endDate: true } });
  if (a._min.startDate && a._max.endDate) await tx.booking.update({ where: { id: bookingId }, data: { startDate: a._min.startDate, endDate: a._max.endDate } });
}

async function upsertGuest(tx: Tx, propertyId: string, i: BookingInput) {
  const phone = opt(i.guestPhone);
  // Reuse a returning guest only when phone AND name match; families sharing a phone stay separate people.
  const existing = phone ? await tx.guest.findFirst({ where: { propertyId, phone, name: { equals: i.guestName.trim(), mode: "insensitive" } } }) : null;
  if (existing) {
    await tx.guest.update({ where: { id: existing.id }, data: { email: existing.email ?? opt(i.guestEmail), nationality: existing.nationality ?? opt(i.nationality) } });
    return existing;
  }
  return tx.guest.create({ data: { propertyId, name: i.guestName.trim(), phone, email: opt(i.guestEmail), nationality: opt(i.nationality) } });
}

// ------------------------------------------------------------------------------------------ availability & lists
export async function availability(propertyId: string, start: YMD, end: YMD, excludeBookingId?: string) {
  if (!(start < end)) throw new AppError("Check-out must be after check-in.");
  const busy = await db.stay.findMany({
    where: { propertyId, active: true, startDate: { lt: dateOf(end) }, endDate: { gt: dateOf(start) }, ...(excludeBookingId ? { OR: [{ bookingId: null }, { bookingId: { not: excludeBookingId } }] } : {}) },
    select: { unitId: true },
  });
  const taken = new Set(busy.map((b) => b.unitId));
  const units = await db.unit.findMany({ where: { propertyId, active: true, type: { active: true } }, orderBy: { code: "asc" }, include: { type: { include: { taxRate: true } } } });
  return units.filter((u) => !taken.has(u.id));
}

export async function calendar(propertyId: string, from: YMD, days: number) {
  const to = addDays(from, days);
  const [units, stays] = await Promise.all([
    db.unit.findMany({ where: { propertyId, active: true }, orderBy: { code: "asc" }, include: { type: true } }),
    db.stay.findMany({ where: { propertyId, active: true, startDate: { lt: dateOf(to) }, endDate: { gt: dateOf(from) } }, include: { booking: { include: { guest: { select: { name: true } } } } } }),
  ]);
  return { units, stays, from, to };
}

export interface BookingFilter { status?: string; q?: string; from?: YMD; to?: YMD }
export async function listBookings(propertyId: string, f: BookingFilter = {}) {
  const where: Prisma.BookingWhereInput = { propertyId };
  if (f.status) where.status = f.status as never;
  if (f.q) where.OR = [{ code: { contains: f.q, mode: "insensitive" } }, { guest: { name: { contains: f.q, mode: "insensitive" } } }, { guest: { phone: { contains: f.q } } }];
  if (f.from) where.endDate = { gt: dateOf(f.from) };
  if (f.to) where.startDate = { lt: dateOf(f.to) };
  const rows = await db.booking.findMany({
    where, orderBy: [{ startDate: "desc" }, { createdAt: "desc" }], take: 300,
    include: { guest: { select: { name: true, phone: true } }, stays: { where: { active: true, kind: "BOOKING" }, include: { unit: { select: { code: true } } } }, payments: { where: { voidedAt: null } } },
  });
  return rows.map((b) => ({ ...b, folio: summariseFolio({ openGross: sum(b.stays.map((s) => s.gross)), finalised: b.finalisedAt ? { amount: b.finalAmount!, advanceApplied: b.advanceApplied! } : null, payments: b.payments.map((p) => ({ kind: p.kind, appliedTo: p.appliedTo, amount: p.amount })) }) }));
}

export async function loadBooking(propertyId: string, id: string) {
  const b = await db.booking.findFirst({
    where: { id, propertyId },
    include: { guest: true, stays: { where: { kind: "BOOKING" }, orderBy: { startDate: "asc" }, include: { unit: { include: { type: true } } } }, payments: { orderBy: { createdAt: "asc" } } },
  });
  if (!b) return null;
  const live = b.payments.filter((p) => !p.voidedAt);
  const folio = summariseFolio({ openGross: sum(b.stays.filter((s) => s.active).map((s) => s.gross)), finalised: b.finalisedAt ? { amount: b.finalAmount!, advanceApplied: b.advanceApplied! } : null, payments: live.map((p) => ({ kind: p.kind, appliedTo: p.appliedTo, amount: p.amount })) });
  const accounts = await db.account.findMany({ where: { propertyId, id: { in: [...new Set(b.payments.map((p) => p.accountId))] } }, select: { id: true, name: true } });
  return { booking: b, folio, accountName: (id: string) => accounts.find((a) => a.id === id)?.name ?? "—" };
}

// ------------------------------------------------------------------------------------------ create / update
export async function createBooking(actor: Actor, propertyId: string, raw: BookingInput, ip?: string | null) {
  const i = bookingSchema.parse(raw);
  const priced = await priceLines(propertyId, i.stays);
  const advance = i.advanceAmount && Number(i.advanceAmount) > 0 ? dec(i.advanceAmount) : null;
  const acct = advance ? await payAccount(propertyId, i.advanceAccountId) : null;
  const today = todayInKolkata();

  try {
    return await db.$transaction(async (tx) => {
      const { bookingSeq } = await tx.property.update({ where: { id: propertyId }, data: { bookingSeq: { increment: 1 } }, select: { bookingSeq: true } });
      const code = `BK-${String(bookingSeq).padStart(6, "0")}`;
      const guest = await upsertGuest(tx, propertyId, i);
      const starts = priced.map((x) => x.line.startDate).sort(), ends = priced.map((x) => x.line.endDate).sort();
      const b = await tx.booking.create({
        data: { propertyId, code, guestId: guest.id, source: i.source, sourceNote: opt(i.sourceNote), adults: int(i.adults), children: int(i.children), startDate: dateOf(starts[0]), endDate: dateOf(ends[ends.length - 1]), notes: opt(i.notes), createdById: actor.id },
      });
      for (const x of priced) await tx.stay.create({ data: stayData(propertyId, b.id, actor.id, x) });

      if (advance && acct) {
        const method = KIND_TO_METHOD[acct.paymentKind!];
        const p = await tx.guestPayment.create({ data: { propertyId, bookingId: b.id, kind: "RECEIPT", appliedTo: "ADVANCE", amount: toDb(advance), method, accountId: acct.id, date: dateOf(opt(i.advanceDate) ?? today), reference: opt(i.advanceReference), createdById: actor.id } });
        const t = await postTransaction(tx, { propertyId, date: p.date, description: `Advance ${code} — ${guest.name}`, reference: p.reference, paymentMethod: method, source: "GUEST_PAYMENT", sourceId: p.id, createdById: actor.id, lines: postGuestReceipt({ amount: advance, paymentAccountCode: acct.code, appliedTo: "ADVANCE", memo: code }) });
        await tx.guestPayment.update({ where: { id: p.id }, data: { transactionId: t.id } });
      }
      await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "Booking", entityId: b.id, after: { code, units: priced.map((x) => x.unit.code), start: starts[0], end: ends[ends.length - 1], advance: advance?.toFixed(2) ?? null }, ip });
      await tx.domainEvent.create({ data: { propertyId, actorId: actor.id, type: "booking.created", payload: { code, source: i.source } } });
      return b;
    });
  } catch (e) { return mapOverlap(e, "One of the selected units"); }
}

/** Dates, units, rates and guest details of a CONFIRMED booking. Old stays are kept (inactive) for history. */
export async function updateBooking(actor: Actor, propertyId: string, id: string, raw: BookingInput, ip?: string | null) {
  const i = bookingSchema.parse(raw);
  const priced = await priceLines(propertyId, i.stays);
  try {
    await db.$transaction(async (tx) => {
      await lockBooking(tx, id);
      const b = await tx.booking.findFirst({ where: { id, propertyId }, include: { guest: true } });
      if (!b) throw new AppError("Booking not found.");
      if (b.status !== "CONFIRMED" || b.finalisedAt) throw new AppError("Only a confirmed booking that has not been checked in can be edited.");
      await tx.stay.updateMany({ where: { bookingId: id, active: true, kind: "BOOKING" }, data: { active: false } });
      for (const x of priced) await tx.stay.create({ data: stayData(propertyId, id, actor.id, x) });
      await syncBookingDates(tx, id);
      await tx.guest.update({ where: { id: b.guestId }, data: { name: i.guestName.trim(), phone: opt(i.guestPhone), email: opt(i.guestEmail), nationality: opt(i.nationality) } });
      await tx.booking.update({ where: { id }, data: { source: i.source, sourceNote: opt(i.sourceNote), adults: int(i.adults), children: int(i.children), notes: opt(i.notes) } });
      await audit(tx, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "Booking", entityId: id, before: { start: toYMD(b.startDate), end: toYMD(b.endDate) }, after: { stays: priced.map((x) => `${x.unit.code} ${x.line.startDate}→${x.line.endDate}`) }, ip });
    });
  } catch (e) { mapOverlap(e, "One of the selected units"); }
}

// ------------------------------------------------------------------------------------------ lifecycle
export async function checkIn(actor: Actor, propertyId: string, id: string, ip?: string | null) {
  const today = todayInKolkata();
  return db.$transaction(async (tx) => {
    await lockBooking(tx, id);
    const b = await tx.booking.findFirst({ where: { id, propertyId }, include: { guest: true } });
    if (!b) throw new AppError("Booking not found.");
    if (!canTransition(b.status, "CHECKED_IN")) throw new AppError(`A ${b.status.toLowerCase().replace("_", "-")} booking can't be checked in.`);
    const problem = checkInProblem({ startDate: toYMD(b.startDate), endDate: toYMD(b.endDate) }, today);
    if (problem) throw new AppError(problem);
    await tx.booking.update({ where: { id }, data: { status: "CHECKED_IN", checkedInAt: new Date() } });
    const stays = await tx.stay.findMany({ where: { bookingId: id, active: true, kind: "BOOKING", startDate: { lte: dateOf(today) }, endDate: { gt: dateOf(today) } } });
    await tx.unit.updateMany({ where: { id: { in: stays.map((s) => s.unitId) } }, data: { status: "OCCUPIED" } });
    await audit(tx, { actorId: actor.id, propertyId, action: "CHECK_IN", entityType: "Booking", entityId: id, after: { code: b.code }, ip });
    return { idRecorded: !!b.guest.idNumberEnc };
  });
}

/**
 * Check-out: the stay is shortened or extended to the actual date, charges are finalised, revenue and output GST are recognised,
 * and the guest's advance is applied. Whatever isn't covered becomes a receivable; excess advance stays refundable.
 */
export async function checkOut(actor: Actor, propertyId: string, id: string, raw: CheckoutInput, ip?: string | null) {
  const input = checkoutSchema.parse(raw);
  const today = todayInKolkata();
  const actual = opt(input.date) ?? today;
  try {
    return await db.$transaction(async (tx) => {
      await lockBooking(tx, id);
      const b = await tx.booking.findFirst({ where: { id, propertyId }, include: { guest: true } });
      if (!b) throw new AppError("Booking not found.");
      if (!canTransition(b.status, "CHECKED_OUT")) throw new AppError("Only a checked-in booking can be checked out.");
      const problem = checkOutProblem({ startDate: toYMD(b.startDate) }, actual, today);
      if (problem) throw new AppError(problem);

      const stays = await tx.stay.findMany({ where: { bookingId: id, active: true, kind: "BOOKING" }, include: { unit: true } });
      const lastEnd = stays.map((s) => toYMD(s.endDate)).sort().at(-1)!;
      for (const s of stays) {
        const start = toYMD(s.startDate), end = toYMD(s.endDate);
        let newEnd: YMD | null = null;
        if (actual < lastEnd && end > actual) newEnd = actual;       // leaving early
        else if (actual > lastEnd && end === lastEnd) newEnd = actual; // staying longer
        if (newEnd === null) continue;
        if (newEnd <= start) { await tx.stay.update({ where: { id: s.id }, data: { active: false } }); continue; } // never began
        const p = priceStay({ startDate: start, endDate: newEnd, ratePerNight: s.ratePerNight, priceBasis: s.priceBasis, supply: s.supply, ratePercent: s.ratePercent, treatment: s.treatment });
        await tx.stay.update({ where: { id: s.id }, data: { endDate: dateOf(newEnd), nights: p.nights, taxable: toDb(p.taxable), cgst: toDb(p.cgst), sgst: toDb(p.sgst), igst: toDb(p.igst), totalTax: toDb(p.totalTax), gross: toDb(p.gross) } });
      }
      await syncBookingDates(tx, id);

      const final = await tx.stay.findMany({ where: { bookingId: id, active: true, kind: "BOOKING" } });
      const taxable = sum(final.map((s) => s.taxable)), tax = sum(final.map((s) => s.totalTax)), gross = taxable.plus(tax);
      const folioBefore = await folioOf(tx, b);
      const applied = D.min(folioBefore.advanceHeld, gross);

      let txnId: string | null = null;
      if (gross.greaterThan(0)) {
        const t = await postTransaction(tx, { propertyId, date: dateOf(actual), description: `Stay ${b.code} — ${b.guest.name}`, source: "STAY_INVOICE", sourceId: id, createdById: actor.id, lines: postStayInvoice({ taxable, totalTax: tax, advanceApplied: applied, memo: b.code }) });
        txnId = t.id;
      }
      await tx.booking.update({ where: { id }, data: { status: "CHECKED_OUT", checkedOutAt: new Date(), finalisedAt: new Date(), finalAmount: toDb(gross), advanceApplied: toDb(applied), finalTransactionId: txnId } });
      await tx.unit.updateMany({ where: { id: { in: stays.map((s) => s.unitId) } }, data: { status: "CLEANING" } });
      await audit(tx, { actorId: actor.id, propertyId, action: "CHECK_OUT", entityType: "Booking", entityId: id, before: { plannedEnd: lastEnd }, after: { actual, gross: gross.toFixed(2), tax: tax.toFixed(2), advanceApplied: applied.toFixed(2) }, ip });
      await tx.domainEvent.create({ data: { propertyId, actorId: actor.id, type: "booking.checked_out", payload: { code: b.code, gross: gross.toFixed(2) } } });
      return { gross: gross.toFixed(2), balanceDue: gross.minus(applied).toFixed(2) };
    });
  } catch (e) { return mapOverlap(e, "The unit"); }
}

async function release(actor: Actor, propertyId: string, id: string, to: "CANCELLED" | "NO_SHOW", raw: CancelInput, ip?: string | null) {
  const i = cancelSchema.parse(raw);
  const fee = opt(i.fee) ? dec(i.fee) : ZERO;
  return db.$transaction(async (tx) => {
    await lockBooking(tx, id);
    const b = await tx.booking.findFirst({ where: { id, propertyId }, include: { guest: true } });
    if (!b) throw new AppError("Booking not found.");
    if (!canTransition(b.status, to)) throw new AppError("Only a confirmed booking that has not checked in can be cancelled.");
    const folio = await folioOf(tx, b);
    if (fee.greaterThan(folio.advanceHeld)) throw new AppError(`The fee can't exceed the advance held (₹${folio.advanceHeld.toFixed(2)}). Record the payment first if the guest owes it.`);
    await tx.stay.updateMany({ where: { bookingId: id, active: true, kind: "BOOKING" }, data: { active: false } }); // frees the units
    let txnId: string | null = null;
    if (fee.greaterThan(0)) txnId = (await postTransaction(tx, { propertyId, date: dateOf(todayInKolkata()), description: `${to === "NO_SHOW" ? "No-show" : "Cancellation"} fee ${b.code} — ${b.guest.name}`, source: "CANCELLATION_FEE", sourceId: id, createdById: actor.id, lines: postCancellationFee({ fee, memo: b.code }) })).id;
    await tx.booking.update({ where: { id }, data: { status: to, cancelledAt: new Date(), cancelReason: i.reason, finalisedAt: new Date(), finalAmount: toDb(fee), advanceApplied: toDb(fee), finalTransactionId: txnId } });
    await audit(tx, { actorId: actor.id, propertyId, action: to, entityType: "Booking", entityId: id, after: { reason: i.reason, fee: fee.toFixed(2) }, ip });
    return { refundable: folio.advanceHeld.minus(fee).toFixed(2) };
  });
}
export const cancelBooking = (a: Actor, p: string, id: string, raw: CancelInput, ip?: string | null) => release(a, p, id, "CANCELLED", raw, ip);
export const markNoShow = (a: Actor, p: string, id: string, raw: CancelInput, ip?: string | null) => release(a, p, id, "NO_SHOW", raw, ip);

// ------------------------------------------------------------------------------------------ payments
export async function recordPayment(actor: Actor, propertyId: string, bookingId: string, raw: PaymentInput, ip?: string | null) {
  const i = paymentSchema.parse(raw);
  const acct = await payAccount(propertyId, i.accountId);
  const amount = dec(i.amount);
  const method = KIND_TO_METHOD[acct.paymentKind!];
  return db.$transaction(async (tx) => {
    await lockBooking(tx, bookingId);
    const b = await tx.booking.findFirst({ where: { id: bookingId, propertyId }, include: { guest: true } });
    if (!b) throw new AppError("Booking not found.");
    if (b.status === "CANCELLED" || b.status === "NO_SHOW") throw new AppError("This booking is cancelled. Nothing more is due; use a refund to return money.");
    const folio = await folioOf(tx, b);
    const appliedTo = b.finalisedAt ? ("RECEIVABLE" as const) : ("ADVANCE" as const);
    if (appliedTo === "RECEIVABLE" && amount.greaterThan(folio.balanceDue)) throw new AppError(`That is more than the balance due (₹${folio.balanceDue.toFixed(2)}).`);
    const p = await tx.guestPayment.create({ data: { propertyId, bookingId, kind: "RECEIPT", appliedTo, amount: toDb(amount), method, accountId: acct.id, date: dateOf(i.date), reference: opt(i.reference), notes: opt(i.notes), createdById: actor.id } });
    const t = await postTransaction(tx, { propertyId, date: p.date, description: `${appliedTo === "ADVANCE" ? "Advance" : "Payment"} ${b.code} — ${b.guest.name}`, reference: p.reference, paymentMethod: method, source: "GUEST_PAYMENT", sourceId: p.id, createdById: actor.id, lines: postGuestReceipt({ amount, paymentAccountCode: acct.code, appliedTo, memo: b.code }) });
    await tx.guestPayment.update({ where: { id: p.id }, data: { transactionId: t.id } });
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "GuestPayment", entityId: p.id, after: { booking: b.code, amount: amount.toFixed(2), appliedTo, method }, ip });
    return p;
  });
}

export async function refundPayment(actor: Actor, propertyId: string, bookingId: string, raw: PaymentInput, ip?: string | null) {
  const i = paymentSchema.parse(raw);
  const acct = await payAccount(propertyId, i.accountId);
  const amount = dec(i.amount);
  const method = KIND_TO_METHOD[acct.paymentKind!];
  return db.$transaction(async (tx) => {
    await lockBooking(tx, bookingId);
    const b = await tx.booking.findFirst({ where: { id: bookingId, propertyId }, include: { guest: true } });
    if (!b) throw new AppError("Booking not found.");
    const folio = await folioOf(tx, b);
    if (amount.greaterThan(folio.refundable)) throw new AppError(`You can refund at most ₹${folio.refundable.toFixed(2)} (the guest's unused advance).`);
    const p = await tx.guestPayment.create({ data: { propertyId, bookingId, kind: "REFUND", appliedTo: "ADVANCE", amount: toDb(amount), method, accountId: acct.id, date: dateOf(i.date), reference: opt(i.reference), notes: opt(i.notes), createdById: actor.id } });
    const t = await postTransaction(tx, { propertyId, date: p.date, description: `Refund ${b.code} — ${b.guest.name}`, reference: p.reference, paymentMethod: method, source: "GUEST_PAYMENT", sourceId: p.id, createdById: actor.id, lines: postGuestRefund({ amount, paymentAccountCode: acct.code, memo: b.code }) });
    await tx.guestPayment.update({ where: { id: p.id }, data: { transactionId: t.id } });
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "GuestPayment", entityId: p.id, after: { booking: b.code, refund: amount.toFixed(2), method }, ip });
    return p;
  });
}

/** Voiding writes a reversal. An advance that has been applied to an invoice or fee cannot be voided; refund it instead. */
export async function voidPayment(actor: Actor, propertyId: string, paymentId: string, raw: unknown, ip?: string | null) {
  const { reason } = voidPaymentSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const p0 = await tx.guestPayment.findFirst({ where: { id: paymentId, propertyId } });
    if (!p0) throw new AppError("Payment not found.");
    await lockBooking(tx, p0.bookingId);
    const p = await tx.guestPayment.findFirst({ where: { id: paymentId, propertyId, voidedAt: null } });
    if (!p) throw new AppError("This payment was already voided.");
    const b = await tx.booking.findUniqueOrThrow({ where: { id: p.bookingId } });
    if (p.kind === "RECEIPT" && p.appliedTo === "ADVANCE") {
      if (b.finalisedAt) throw new AppError("This advance has already been applied to the final invoice. Record a refund instead.");
      const after = await folioOf(tx, b, p.id);
      if (after.advanceHeld.isNegative()) throw new AppError("A refund was already issued against this advance. Void the refund first.");
    }
    if (p.transactionId) await reverseTransaction(tx, { transactionId: p.transactionId, propertyId, actorId: actor.id, reason: `Void payment: ${reason}`, ip });
    await tx.guestPayment.update({ where: { id: p.id }, data: { voidedAt: new Date(), voidedById: actor.id } });
    await audit(tx, { actorId: actor.id, propertyId, action: "VOID", entityType: "GuestPayment", entityId: p.id, after: { reason, amount: p.amount.toFixed(2) }, ip });
  });
}

// ------------------------------------------------------------------------------------------ guest identity (restricted)
export async function setGuestIdentity(actor: Actor, propertyId: string, guestId: string, raw: IdentityInput, ip?: string | null) {
  const i = identitySchema.parse(raw);
  const g = await db.guest.findFirst({ where: { id: guestId, propertyId } });
  if (!g) throw new AppError("Guest not found.");
  const compact = i.idNumber.replace(/\s+/g, "");
  await db.guest.update({ where: { id: guestId }, data: { idType: i.idType, idNumberEnc: encryptField(compact), idLast4: compact.slice(-4) } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "GuestIdentity", entityId: guestId, after: { idType: i.idType }, ip }); // the number itself is never logged
}

/** Revealing the full number is permission-gated by the caller and always audited. */
export async function revealGuestIdentity(actor: Actor, propertyId: string, guestId: string, ip?: string | null) {
  const g = await db.guest.findFirst({ where: { id: guestId, propertyId } });
  if (!g?.idNumberEnc) throw new AppError("No ID number is recorded for this guest.");
  await audit(db, { actorId: actor.id, propertyId, action: "REVEAL", entityType: "GuestIdentity", entityId: guestId, ip });
  return { idType: g.idType ?? "", idNumber: decryptField(g.idNumberEnc) };
}

export type { Dec };
