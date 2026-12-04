import "server-only";
import type { PaymentMethod, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { opt, optDate, dateOf } from "@/lib/parse";
import { toYMD } from "@/domain/dates";
import { dec, round2, sum, toDb } from "@/domain/money";
import { calculateGst, type GstResult } from "@/domain/tax/gst";
import { postFundingReceipt, postSetupExpense } from "@/domain/ledger/posting";
import { summariseInvestment } from "@/domain/investment/summary";
import { accumulatedDepreciation, monthlyDepreciation } from "@/domain/finance/depreciation";
import { emi } from "@/domain/finance/loan";
import { todayInKolkata } from "@/lib/time/format";
import { ensureChartOfAccounts, postTransaction, reverseTransaction } from "@/modules/ledger/service";
import { assetSchema, budgetSchema, expenseSchema, fundingSchema, partnerSchema, receiptSchema, voidSchema, type AssetInput, type BudgetInput, type ExpenseInput, type FundingInput, type PartnerInput, type ReceiptInput, type VoidInput } from "./schema";

const KIND_TO_METHOD: Record<string, PaymentMethod> = { CASH: "CASH", BANK: "BANK_TRANSFER", UPI: "UPI" };

async function payAccount(propertyId: string, id: string) {
  await ensureChartOfAccounts(propertyId);
  const a = await db.account.findFirst({ where: { id, propertyId, active: true, paymentKind: { not: null } } });
  if (!a) throw new AppError("Choose a valid cash, bank or UPI account.");
  return a;
}

// ------------------------------------------------------------ partners & funding

export async function createPartner(actor: { id: string }, propertyId: string, raw: PartnerInput, ip?: string | null) {
  const i = partnerSchema.parse(raw);
  const p = await db.partner.create({ data: { propertyId, name: i.name, email: opt(i.email), phone: opt(i.phone), agreementNote: opt(i.agreementNote) } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "Partner", entityId: p.id, after: { name: i.name }, ip });
}

export async function createFunding(actor: { id: string }, propertyId: string, raw: FundingInput, ip?: string | null) {
  const i = fundingSchema.parse(raw);
  if (i.partnerId && !(await db.partner.findFirst({ where: { id: i.partnerId, propertyId } }))) throw new AppError("Partner not found.");
  await db.$transaction(async (tx) => {
    const f = await tx.fundingSource.create({
      data: {
        propertyId, kind: i.kind, partnerId: i.kind === "PARTNER_CONTRIBUTION" ? i.partnerId : null, label: i.label, committedAmount: i.committedAmount,
        expectedDate: optDate(i.expectedDate), personalNote: opt(i.personalNote), notes: opt(i.notes),
        ...(i.kind === "LOAN" ? { loan: { create: { lender: i.lender, annualInterestPct: i.annualInterestPct, tenureMonths: Number(i.tenureMonths), firstEmiDate: optDate(i.firstEmiDate) } } } : {}),
      },
    });
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "FundingSource", entityId: f.id, after: { kind: i.kind, label: i.label, committedAmount: i.committedAmount }, ip });
  });
}

export async function archiveFunding(actor: { id: string }, propertyId: string, id: string, ip?: string | null) {
  const f = await db.fundingSource.findFirst({ where: { id, propertyId, archivedAt: null }, include: { receipts: { where: { voidedAt: null } } } });
  if (!f) throw new AppError("Funding source not found.");
  if (f.receipts.length) throw new AppError("Money has been received against this source. Void the receipts first (each posts a reversal).");
  await db.fundingSource.update({ where: { id }, data: { archivedAt: new Date() } });
  await audit(db, { actorId: actor.id, propertyId, action: "ARCHIVE", entityType: "FundingSource", entityId: id, before: { label: f.label }, ip });
}

export async function createReceipt(actor: { id: string }, propertyId: string, raw: ReceiptInput, ip?: string | null) {
  const i = receiptSchema.parse(raw);
  const f = await db.fundingSource.findFirst({ where: { id: i.fundingSourceId, propertyId, archivedAt: null } });
  if (!f) throw new AppError("Funding source not found.");
  const acct = await payAccount(propertyId, i.accountId);
  const date = dateOf(i.date);
  await db.$transaction(async (tx) => {
    const t = await postTransaction(tx, {
      propertyId, date, description: `Funds received: ${f.label}`, paymentMethod: KIND_TO_METHOD[acct.paymentKind!], source: "FUNDING_RECEIPT", sourceId: f.id, createdById: actor.id,
      lines: postFundingReceipt(f.kind, i.amount, acct.code, f.label),
    });
    const r = await tx.fundingReceipt.create({ data: { fundingSourceId: f.id, date, amount: toDb(i.amount), accountId: acct.id, transactionId: t.id, createdById: actor.id } });
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "FundingReceipt", entityId: r.id, after: { source: f.label, amount: i.amount, date: i.date }, ip });
    await tx.domainEvent.create({ data: { propertyId, actorId: actor.id, type: "funding.received", payload: { fundingSourceId: f.id, kind: f.kind, amount: i.amount } } });
  });
}

export async function voidReceipt(actor: { id: string }, propertyId: string, id: string, raw: VoidInput, ip?: string | null) {
  const { reason } = voidSchema.parse(raw);
  const r = await db.fundingReceipt.findFirst({ where: { id, voidedAt: null, fundingSource: { propertyId } } });
  if (!r) throw new AppError("Receipt not found or already voided.");
  await db.$transaction(async (tx) => {
    await reverseTransaction(tx, { transactionId: r.transactionId, propertyId, actorId: actor.id, reason, ip });
    await tx.fundingReceipt.update({ where: { id }, data: { voidedAt: new Date() } });
    await audit(tx, { actorId: actor.id, propertyId, action: "VOID", entityType: "FundingReceipt", entityId: id, before: { amount: r.amount.toFixed() }, meta: { reason }, ip });
  });
}

// ------------------------------------------------------------ budget

export async function saveBudget(actor: { id: string }, propertyId: string, raw: BudgetInput, ip?: string | null) {
  const { lines } = budgetSchema.parse(raw);
  await db.$transaction(async (tx) => {
    const before = await tx.setupBudgetLine.findMany({ where: { propertyId } });
    for (const l of lines) {
      if (opt(l.plannedAmount) === null) await tx.setupBudgetLine.deleteMany({ where: { propertyId, category: l.category } });
      else await tx.setupBudgetLine.upsert({ where: { propertyId_category: { propertyId, category: l.category } }, create: { propertyId, category: l.category, plannedAmount: l.plannedAmount }, update: { plannedAmount: l.plannedAmount } });
    }
    await audit(tx, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "SetupBudget", before: Object.fromEntries(before.map((b) => [b.category, b.plannedAmount.toFixed()])), after: Object.fromEntries(lines.map((l) => [l.category, l.plannedAmount])), ip });
  });
}

// ------------------------------------------------------------ expenses

async function gstFor(propertyId: string, i: ExpenseInput): Promise<{ g: GstResult; rateId: string | null }> {
  if (!i.taxRateId) {
    return { g: calculateGst({ amount: i.enteredAmount, ratePercent: 0, basis: i.priceBasis, supply: i.supply, treatment: "NON_GST" }), rateId: null };
  }
  const t = await db.taxRate.findFirst({ where: { id: i.taxRateId, propertyId } });
  if (!t) throw new AppError("Tax rate not found.");
  return { g: calculateGst({ amount: i.enteredAmount, ratePercent: t.ratePercent, basis: i.priceBasis, supply: i.supply, treatment: t.treatment }), rateId: t.id };
}

function expenseData(i: ExpenseInput, g: GstResult, rateId: string | null, acctId: string, method: PaymentMethod) {
  return {
    date: dateOf(i.date), category: i.category, description: i.description, vendor: opt(i.vendor), reference: opt(i.reference), notes: opt(i.notes),
    enteredAmount: toDb(i.enteredAmount), priceBasis: i.priceBasis, supply: i.supply, taxRateId: rateId, ratePercent: g.ratePercent.toFixed(3), treatment: g.treatment,
    taxable: toDb(g.taxable), cgst: toDb(g.cgst), sgst: toDb(g.sgst), igst: toDb(g.igst), totalTax: toDb(g.totalTax), gross: toDb(g.gross),
    itcEligible: i.itcEligible && !g.totalTax.isZero(), accountingClass: i.accountingClass, paymentAccountId: acctId, paymentMethod: method,
  } satisfies Partial<Prisma.SetupExpenseUncheckedCreateInput>;
}

function assetCost(g: GstResult, itc: boolean) { return itc && !g.totalTax.isZero() ? g.taxable : g.gross; }

export async function createExpense(actor: { id: string }, propertyId: string, raw: ExpenseInput, ip?: string | null) {
  const i = expenseSchema.parse(raw);
  const acct = await payAccount(propertyId, i.paymentAccountId);
  const { g, rateId } = await gstFor(propertyId, i);
  const method = KIND_TO_METHOD[acct.paymentKind!];
  const data = expenseData(i, g, rateId, acct.id, method);
  return db.$transaction(async (tx) => {
    const e = await tx.setupExpense.create({ data: { ...data, propertyId, createdById: actor.id } });
    const t = await postTransaction(tx, {
      propertyId, date: data.date, description: i.description, reference: opt(i.reference), paymentMethod: method, source: "SETUP_EXPENSE", sourceId: e.id, createdById: actor.id,
      lines: postSetupExpense({ accountingClass: i.accountingClass, taxable: g.taxable, totalTax: g.totalTax, gross: g.gross, itcEligible: data.itcEligible, paymentAccountCode: acct.code, memo: i.description }),
    });
    await tx.setupExpense.update({ where: { id: e.id }, data: { transactionId: t.id } });
    if (i.accountingClass === "FIXED_ASSET") {
      await tx.fixedAsset.create({ data: { propertyId, setupExpenseId: e.id, name: i.description, category: i.category, cost: toDb(assetCost(g, data.itcEligible)), salvageValue: opt(i.salvageValue) ?? "0", usefulLifeMonths: Number(i.usefulLifeMonths), inServiceDate: optDate(i.inServiceDate) } });
    }
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "SetupExpense", entityId: e.id, after: { ...i, gross: g.gross.toFixed(2), totalTax: g.totalTax.toFixed(2) }, ip });
    await tx.domainEvent.create({ data: { propertyId, actorId: actor.id, type: "setup_expense.recorded", payload: { category: i.category, class: i.accountingClass, gross: g.gross.toFixed(2) } } });
    return e;
  });
}

/** A posted ledger entry is never edited: the old posting is reversed and a corrected one is written, atomically. */
export async function updateExpense(actor: { id: string }, propertyId: string, id: string, raw: ExpenseInput & { reason?: string }, ip?: string | null) {
  const i = expenseSchema.parse(raw);
  const reason = voidSchema.parse({ reason: raw.reason ?? "" }).reason;
  const old = await db.setupExpense.findFirst({ where: { id, propertyId, voidedAt: null } });
  if (!old) throw new AppError("Expense not found or already voided.");
  const acct = await payAccount(propertyId, i.paymentAccountId);
  const { g, rateId } = await gstFor(propertyId, i);
  const method = KIND_TO_METHOD[acct.paymentKind!];
  const data = expenseData(i, g, rateId, acct.id, method);
  await db.$transaction(async (tx) => {
    if (old.transactionId) await reverseTransaction(tx, { transactionId: old.transactionId, propertyId, actorId: actor.id, reason: `Correction: ${reason}`, ip });
    const t = await postTransaction(tx, {
      propertyId, date: data.date, description: i.description, reference: opt(i.reference), paymentMethod: method, source: "SETUP_EXPENSE", sourceId: id, createdById: actor.id, notes: `Correction: ${reason}`,
      lines: postSetupExpense({ accountingClass: i.accountingClass, taxable: g.taxable, totalTax: g.totalTax, gross: g.gross, itcEligible: data.itcEligible, paymentAccountCode: acct.code, memo: i.description }),
    });
    await tx.setupExpense.update({ where: { id }, data: { ...data, transactionId: t.id } });
    const asset = await tx.fixedAsset.findUnique({ where: { setupExpenseId: id } });
    if (i.accountingClass === "FIXED_ASSET") {
      const assetData = { name: i.description, category: i.category, cost: toDb(assetCost(g, data.itcEligible)), salvageValue: opt(i.salvageValue) ?? "0", usefulLifeMonths: Number(i.usefulLifeMonths), inServiceDate: optDate(i.inServiceDate), voidedAt: null };
      if (asset) await tx.fixedAsset.update({ where: { id: asset.id }, data: assetData });
      else await tx.fixedAsset.create({ data: { ...assetData, propertyId, setupExpenseId: id } });
    } else if (asset) await tx.fixedAsset.update({ where: { id: asset.id }, data: { voidedAt: new Date() } });
    await audit(tx, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "SetupExpense", entityId: id, before: { gross: old.gross.toFixed(), class: old.accountingClass, category: old.category, date: toYMD(old.date) }, after: { gross: g.gross.toFixed(2), class: i.accountingClass, category: i.category, date: i.date }, meta: { reason }, ip });
  });
}

export async function voidExpense(actor: { id: string }, propertyId: string, id: string, raw: VoidInput, ip?: string | null) {
  const { reason } = voidSchema.parse(raw);
  const e = await db.setupExpense.findFirst({ where: { id, propertyId, voidedAt: null } });
  if (!e) throw new AppError("Expense not found or already voided.");
  await db.$transaction(async (tx) => {
    if (e.transactionId) await reverseTransaction(tx, { transactionId: e.transactionId, propertyId, actorId: actor.id, reason, ip });
    await tx.setupExpense.update({ where: { id }, data: { voidedAt: new Date(), voidedById: actor.id } });
    await tx.fixedAsset.updateMany({ where: { setupExpenseId: id }, data: { voidedAt: new Date() } });
    await audit(tx, { actorId: actor.id, propertyId, action: "VOID", entityType: "SetupExpense", entityId: id, before: { gross: e.gross.toFixed(), description: e.description }, meta: { reason }, ip });
  });
}

export async function updateAsset(actor: { id: string }, propertyId: string, id: string, raw: AssetInput, ip?: string | null) {
  const i = assetSchema.parse(raw);
  const a = await db.fixedAsset.findFirst({ where: { id, propertyId, voidedAt: null } });
  if (!a) throw new AppError("Asset not found.");
  const salvage = dec(opt(i.salvageValue) ?? 0);
  if (salvage.greaterThan(a.cost)) throw new AppError("Salvage value cannot exceed the asset cost.");
  await db.fixedAsset.update({ where: { id }, data: { usefulLifeMonths: Number(i.usefulLifeMonths), inServiceDate: optDate(i.inServiceDate), salvageValue: toDb(salvage) } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "FixedAsset", entityId: id, before: { life: a.usefulLifeMonths, inService: a.inServiceDate && toYMD(a.inServiceDate), salvage: a.salvageValue.toFixed() }, after: i, ip });
}

// ------------------------------------------------------------ read models

export async function loadInvestment(propertyId: string, opts: { seePersonal: boolean }) {
  const [budget, expenses, fundingRows, partners, assets] = await Promise.all([
    db.setupBudgetLine.findMany({ where: { propertyId } }),
    db.setupExpense.findMany({ where: { propertyId, voidedAt: null } }),
    db.fundingSource.findMany({ where: { propertyId, archivedAt: null }, include: { receipts: { where: { voidedAt: null }, orderBy: { date: "desc" } }, loan: true, partner: true }, orderBy: { createdAt: "asc" } }),
    db.partner.findMany({ where: { propertyId }, orderBy: { name: "asc" } }),
    db.fixedAsset.findMany({ where: { propertyId, voidedAt: null }, orderBy: { createdAt: "asc" } }),
  ]);
  // Without owner.personal, personal capital allocations (e.g. a mutual-fund redemption) are shown as plain "Owner capital":
  // totals stay correct, the personal detail is withheld.
  const masked = (f: (typeof fundingRows)[number]) => !opts.seePersonal && f.kind === "PERSONAL_CAPITAL_ALLOCATION";
  const funding = fundingRows.map((f) => ({ ...f, kind: masked(f) ? ("OWNER_CONTRIBUTION" as const) : f.kind, label: masked(f) ? "Owner capital" : f.label, personalNote: opts.seePersonal ? f.personalNote : null, partner: f.partner ? { ...f.partner, agreementNote: opts.seePersonal ? f.partner.agreementNote : null } : null, received: sum(f.receipts.map((r) => r.amount)), emi: f.loan ? emi(f.committedAmount, f.loan.annualInterestPct, f.loan.tenureMonths) : null }));
  const summary = summariseInvestment(
    budget.map((b) => ({ category: b.category, planned: b.plannedAmount })),
    expenses.map((e) => ({ category: e.category, accountingClass: e.accountingClass, gross: e.gross, totalTax: e.totalTax, itcEligible: e.itcEligible })),
    funding.map((f) => ({ id: f.id, kind: f.kind, partnerId: f.partnerId, label: f.label, committed: f.committedAmount, received: f.received })),
  );
  const today = todayInKolkata();
  const assetRows = assets.map((a) => {
    const input = { cost: a.cost, salvage: a.salvageValue, usefulLifeMonths: a.usefulLifeMonths, inServiceDate: a.inServiceDate ? toYMD(a.inServiceDate) : null };
    const acc = accumulatedDepreciation(input, today);
    return { ...a, monthly: monthlyDepreciation(input), accumulated: acc, netBook: round2(dec(a.cost).minus(acc)) };
  });
  return { budget, expenses, funding, partners: partners.map((p) => ({ ...p, agreementNote: opts.seePersonal ? p.agreementNote : null })), summary, assets: assetRows, today };
}
