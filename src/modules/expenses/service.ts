import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { opt, dateOf } from "@/lib/parse";
import { todayInKolkata } from "@/lib/time/format";
import { toDb } from "@/domain/money";
import { calculateGst } from "@/domain/tax/gst";
import { OPEX_ACCOUNT, postPaidPurchase } from "@/domain/ledger/posting";
import { assertNotFuture, postTransaction, requirePaymentAccount, reverseTransaction } from "@/modules/ledger/service";
import { opexSchema, reasonSchema, type OpexInput, type ReasonInput } from "./schema";

export async function gstForLine(propertyId: string, a: { amount: string; priceBasis: "EXCLUSIVE" | "INCLUSIVE"; supply: "INTRA_STATE" | "INTER_STATE"; taxRateId: string }) {
  if (!a.taxRateId) return { g: calculateGst({ amount: a.amount, ratePercent: 0, basis: a.priceBasis, supply: a.supply, treatment: "NON_GST" }), rateId: null as string | null };
  const t = await db.taxRate.findFirst({ where: { id: a.taxRateId, propertyId, active: true } });
  if (!t) throw new AppError("Tax rate not found.");
  return { g: calculateGst({ amount: a.amount, ratePercent: t.ratePercent, basis: a.priceBasis, supply: a.supply, treatment: t.treatment }), rateId: t.id };
}

export async function recordExpense(actor: { id: string }, propertyId: string, raw: OpexInput, ip?: string | null) {
  const i = opexSchema.parse(raw);
  assertNotFuture(i.date, todayInKolkata(), "An expense");
  const { account, method } = await requirePaymentAccount(propertyId, i.paymentAccountId);
  const { g, rateId } = await gstForLine(propertyId, { amount: i.enteredAmount, priceBasis: i.priceBasis, supply: i.supply, taxRateId: i.taxRateId });
  const itc = i.itcEligible && !g.totalTax.isZero();
  return db.$transaction(async (tx) => {
    const e = await tx.operatingExpense.create({
      data: {
        propertyId, date: dateOf(i.date), category: i.category, description: i.description, vendor: opt(i.vendor), reference: opt(i.reference), notes: opt(i.notes),
        enteredAmount: toDb(i.enteredAmount), priceBasis: i.priceBasis, supply: i.supply, taxRateId: rateId, ratePercent: g.ratePercent.toFixed(3), treatment: g.treatment,
        taxable: toDb(g.taxable), cgst: toDb(g.cgst), sgst: toDb(g.sgst), igst: toDb(g.igst), totalTax: toDb(g.totalTax), gross: toDb(g.gross), itcEligible: itc,
        paymentAccountId: account.id, paymentMethod: method, createdById: actor.id,
      },
    });
    const t = await postTransaction(tx, {
      propertyId, date: dateOf(i.date), description: i.description, reference: opt(i.reference), paymentMethod: method, source: "OPERATING_EXPENSE", sourceId: e.id, createdById: actor.id,
      lines: postPaidPurchase({ debitAccountCode: OPEX_ACCOUNT[i.category], taxable: g.taxable, totalTax: g.totalTax, gross: g.gross, itcEligible: itc, paymentAccountCode: account.code, memo: i.description }),
    });
    await tx.operatingExpense.update({ where: { id: e.id }, data: { transactionId: t.id } });
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "OperatingExpense", entityId: e.id, after: { category: i.category, gross: g.gross.toFixed(2), date: i.date }, ip });
    return e;
  });
}

export async function voidExpense(actor: { id: string }, propertyId: string, id: string, raw: ReasonInput, ip?: string | null) {
  const { reason } = reasonSchema.parse(raw);
  await db.$transaction(async (tx) => {
    const claimed = await tx.operatingExpense.updateMany({ where: { id, propertyId, voidedAt: null }, data: { voidedAt: new Date(), voidedById: actor.id } });
    if (claimed.count === 0) throw new AppError("Expense not found or already voided.");
    const e = await tx.operatingExpense.findUniqueOrThrow({ where: { id } });
    if (e.transactionId) await reverseTransaction(tx, { transactionId: e.transactionId, propertyId, actorId: actor.id, reason, ip });
    await audit(tx, { actorId: actor.id, propertyId, action: "VOID", entityType: "OperatingExpense", entityId: id, before: { gross: e.gross.toFixed(), description: e.description }, meta: { reason }, ip });
  });
}

export function listExpenses(propertyId: string, f: { from?: string; to?: string; category?: string } = {}) {
  return db.operatingExpense.findMany({
    where: { propertyId, ...(f.category ? { category: f.category as never } : {}), date: { ...(f.from ? { gte: dateOf(f.from) } : {}), ...(f.to ? { lte: dateOf(f.to) } : {}) } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 500,
  });
}
