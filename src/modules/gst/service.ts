import "server-only";
import { db } from "@/lib/db";
import { dateOf } from "@/lib/parse";
import { toYMD } from "@/domain/dates";
import { ZERO, dec } from "@/domain/money";
import { CODE } from "@/domain/ledger/chart";
import { buildGstReport, type GstRow } from "@/domain/tax/report";
import { ensureChartOfAccounts } from "@/modules/ledger/service";

/**
 * Collects every GST-bearing record dated in the period from its source document (rate/treatment are snapshots taken at the time),
 * then proves the totals against the ledger's GST accounts. A mismatch is shown, never hidden.
 */
export async function gstReport(propertyId: string, from: string, to: string, openingCredit = "0") {
  await ensureChartOfAccounts(propertyId);
  const range = { gte: dateOf(from), lte: dateOf(to) };
  const [invoices, cafeLines, setup, opex, purchaseLines] = await Promise.all([
    db.transaction.findMany({ where: { propertyId, source: "STAY_INVOICE", date: range, reversedBy: null, reversalOfId: null }, select: { date: true, sourceId: true } }),
    db.cafeSaleLine.findMany({ where: { sale: { propertyId, voidedAt: null, date: range } }, include: { sale: { select: { code: true, date: true } } } }),
    db.setupExpense.findMany({ where: { propertyId, voidedAt: null, date: range } }),
    db.operatingExpense.findMany({ where: { propertyId, voidedAt: null, date: range } }),
    db.purchaseLine.findMany({ where: { purchase: { propertyId, voidedAt: null, date: range } }, include: { purchase: { select: { date: true, supplier: true, itcEligible: true, invoiceNo: true } } } }),
  ]);
  const bookings = await db.booking.findMany({ where: { propertyId, id: { in: invoices.map((x) => x.sourceId!).filter(Boolean) } }, include: { stays: { where: { active: true, kind: "BOOKING" } } } });
  const invDate = new Map(invoices.map((x) => [x.sourceId, toYMD(x.date)]));

  const rows: GstRow[] = [
    ...bookings.flatMap((b) => b.stays.map((s): GstRow => ({ source: "ACCOMMODATION", direction: "OUTPUT", date: invDate.get(b.id)!, ref: b.code, treatment: s.treatment, ratePercent: s.ratePercent, taxable: s.taxable, cgst: s.cgst, sgst: s.sgst, igst: s.igst, totalTax: s.totalTax }))),
    ...cafeLines.map((l): GstRow => ({ source: "CAFE", direction: "OUTPUT", date: toYMD(l.sale.date), ref: l.sale.code, treatment: l.treatment, ratePercent: l.ratePercent, taxable: l.taxable, cgst: l.cgst, sgst: l.sgst, igst: l.igst, totalTax: l.totalTax })),
    ...setup.map((e): GstRow => ({ source: "SETUP_EXPENSE", direction: "INPUT", date: toYMD(e.date), ref: e.description, treatment: e.treatment, ratePercent: e.ratePercent, taxable: e.taxable, cgst: e.cgst, sgst: e.sgst, igst: e.igst, totalTax: e.totalTax, itcEligible: e.itcEligible })),
    ...opex.map((e): GstRow => ({ source: "OPERATING_EXPENSE", direction: "INPUT", date: toYMD(e.date), ref: e.description, treatment: e.treatment, ratePercent: e.ratePercent, taxable: e.taxable, cgst: e.cgst, sgst: e.sgst, igst: e.igst, totalTax: e.totalTax, itcEligible: e.itcEligible })),
    ...purchaseLines.map((l): GstRow => ({ source: "STOCK_PURCHASE", direction: "INPUT", date: toYMD(l.purchase.date), ref: `${l.purchase.supplier}${l.purchase.invoiceNo ? ` #${l.purchase.invoiceNo}` : ""}`, treatment: l.treatment, ratePercent: l.ratePercent, taxable: l.taxable, cgst: l.cgst, sgst: l.sgst, igst: l.igst, totalTax: l.totalTax, itcEligible: l.purchase.itcEligible })),
  ];
  const report = buildGstReport(rows, openingCredit);

  // Ledger proof: the same period according to the books (reversals included).
  const ledger = await db.transactionLine.groupBy({ by: ["accountId"], where: { transaction: { propertyId, date: range }, account: { code: { in: [CODE.GST_OUTPUT, CODE.GST_INPUT] } } }, _sum: { debit: true, credit: true } });
  const accts = await db.account.findMany({ where: { propertyId, code: { in: [CODE.GST_OUTPUT, CODE.GST_INPUT] } } });
  const code = new Map(accts.map((a) => [a.id, a.code]));
  let ledgerOutput = ZERO, ledgerInput = ZERO;
  for (const l of ledger) {
    const d = dec(l._sum.debit ?? 0), c = dec(l._sum.credit ?? 0);
    if (code.get(l.accountId) === CODE.GST_OUTPUT) ledgerOutput = c.minus(d); else ledgerInput = d.minus(c);
  }
  return { rows, report, ledger: { output: ledgerOutput, input: ledgerInput, outputMatches: ledgerOutput.equals(report.outputTax), inputMatches: ledgerInput.equals(report.eligibleInputTax) } };
}
