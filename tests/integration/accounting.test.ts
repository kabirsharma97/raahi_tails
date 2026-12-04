import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { dec, sum } from "@/domain/money";
import { CODE } from "@/domain/ledger/chart";
import { ensureChartOfAccounts } from "@/modules/ledger/service";
import { createExpense, createFunding, createPartner, createReceipt, loadInvestment, saveBudget, updateExpense, voidExpense, voidReceipt } from "@/modules/investment/service";
import type { ExpenseInput } from "@/modules/investment/schema";

const run = Date.now().toString(36);
let propertyId: string, userId: string, bankId: string, cashId: string, taxId: string;
const actor = () => ({ id: userId });

const expense = (o: Partial<ExpenseInput> = {}): ExpenseInput => ({
  date: "2026-12-01", category: "FURNITURE", description: "Beds", vendor: "", reference: "", notes: "", enteredAmount: "10000", priceBasis: "EXCLUSIVE", supply: "INTRA_STATE",
  taxRateId: taxId, itcEligible: true, accountingClass: "FIXED_ASSET", paymentAccountId: bankId, usefulLifeMonths: "60", inServiceDate: "2027-01-01", salvageValue: "", ...o,
});

/** Net balance (debit − credit) per account code for this property. */
async function balances() {
  const lines = await db.transactionLine.findMany({ where: { transaction: { propertyId } }, include: { account: true } });
  const m = new Map<string, ReturnType<typeof dec>>();
  for (const l of lines) m.set(l.account.code, (m.get(l.account.code) ?? dec(0)).plus(l.debit).minus(l.credit));
  return (code: string) => (m.get(code) ?? dec(0)).toFixed(2);
}

beforeAll(async () => {
  const b = await db.business.create({ data: { name: `Test ${run}` } });
  const p = await db.property.create({ data: { businessId: b.id, name: `Test property ${run}` } });
  const u = await db.user.create({ data: { businessId: b.id, email: `it-${run}@example.test`, name: "IT", role: "OWNER", status: "ACTIVE" } });
  propertyId = p.id; userId = u.id;
  await ensureChartOfAccounts(propertyId);
  const accts = await db.account.findMany({ where: { propertyId, paymentKind: { not: null } } });
  bankId = accts.find((a) => a.code === CODE.BANK)!.id; cashId = accts.find((a) => a.code === CODE.CASH)!.id;
  taxId = (await db.taxRate.create({ data: { propertyId, name: "GST 18%", ratePercent: "18", treatment: "TAXABLE" } })).id;
});
afterAll(async () => { await db.$disconnect(); });

describe("setup expenses post balanced, correctly-classified ledger entries", () => {
  it("furniture with claimable GST: asset at net cost, input credit separate, bank credited gross", async () => {
    await createExpense(actor(), propertyId, expense());
    const bal = await balances();
    expect([bal(CODE.FIXED_ASSETS), bal(CODE.GST_INPUT), bal(CODE.BANK)]).toEqual(["10000.00", "1800.00", "-11800.00"]);
    const asset = await db.fixedAsset.findFirstOrThrow({ where: { propertyId } });
    expect(asset.cost.toFixed(2)).toBe("10000.00");
  });
  it("refundable deposit is an ASSET and never touches expense accounts", async () => {
    await createExpense(actor(), propertyId, expense({ category: "SECURITY_DEPOSIT", description: "Deposit", enteredAmount: "150000", taxRateId: "", itcEligible: false, accountingClass: "DEPOSIT_ASSET", paymentAccountId: bankId, usefulLifeMonths: "" }));
    const bal = await balances();
    expect(bal(CODE.SECURITY_DEPOSIT)).toBe("150000.00");
    expect(bal(CODE.PREOPENING_EXPENSE)).toBe("0.00");
  });
  it("inclusive pricing extracts GST; non-claimable GST is capitalised", async () => {
    await createExpense(actor(), propertyId, expense({ category: "MARKETING", description: "Flyers", enteredAmount: "1180", priceBasis: "INCLUSIVE", itcEligible: false, accountingClass: "EXPENSE", usefulLifeMonths: "" }));
    const bal = await balances();
    expect(bal(CODE.PREOPENING_EXPENSE)).toBe("1180.00");
    expect(bal(CODE.GST_INPUT)).toBe("1800.00"); // unchanged: this tax wasn't claimed
  });
  it("snapshots the GST computation on the expense", async () => {
    const e = await db.setupExpense.findFirstOrThrow({ where: { propertyId, description: "Beds" } });
    expect([e.taxable.toFixed(2), e.cgst.toFixed(2), e.sgst.toFixed(2), e.totalTax.toFixed(2), e.gross.toFixed(2)]).toEqual(["10000.00", "900.00", "900.00", "1800.00", "11800.00"]);
  });
  it("rejects an invalid payment account and an unknown tax rate", async () => {
    await expect(createExpense(actor(), propertyId, expense({ paymentAccountId: "nope" }))).rejects.toThrow(/account/i);
    await expect(createExpense(actor(), propertyId, expense({ taxRateId: "nope" }))).rejects.toThrow(/Tax rate/i);
  });
});

describe("funding and capital are not income or expense", () => {
  it("partner capital → equity, loan → liability, both debit the receiving account", async () => {
    await createPartner(actor(), propertyId, { name: "Asha", email: "", phone: "", agreementNote: "secret terms" });
    const partner = await db.partner.findFirstOrThrow({ where: { propertyId } });
    await createFunding(actor(), propertyId, { kind: "PARTNER_CONTRIBUTION", partnerId: partner.id, label: "Asha capital", committedAmount: "500000", expectedDate: "", personalNote: "", notes: "", lender: "", annualInterestPct: "", tenureMonths: "", firstEmiDate: "" });
    await createFunding(actor(), propertyId, { kind: "LOAN", partnerId: "", label: "Bank loan", committedAmount: "300000", expectedDate: "", personalNote: "", notes: "", lender: "SBI", annualInterestPct: "10", tenureMonths: "36", firstEmiDate: "" });
    const [f1, f2] = await db.fundingSource.findMany({ where: { propertyId }, orderBy: { createdAt: "asc" } });
    await createReceipt(actor(), propertyId, { fundingSourceId: f1.id, date: "2026-11-01", amount: "500000", accountId: bankId });
    await createReceipt(actor(), propertyId, { fundingSourceId: f2.id, date: "2026-11-02", amount: "300000", accountId: bankId });
    const bal = await balances();
    expect(bal(CODE.PARTNER_CAPITAL)).toBe("-500000.00");
    expect(bal(CODE.LOANS)).toBe("-300000.00");
    expect(bal(CODE.INCOME_ACCOMMODATION)).toBe("0.00");
  });
  it("summary: committed, received, spent, available and unallocated cash reconcile with the ledger", async () => {
    await saveBudget(actor(), propertyId, { lines: [{ category: "FURNITURE", plannedAmount: "12000" }, { category: "SECURITY_DEPOSIT", plannedAmount: "150000" }] });
    const { summary: s, funding } = await loadInvestment(propertyId, { seePersonal: true });
    expect(s.committed.toFixed(2)).toBe("800000.00");
    expect(s.received.toFixed(2)).toBe("800000.00");
    expect(s.actualSpent.toFixed(2)).toBe((11800 + 150000 + 1180).toFixed(2));
    expect(s.unallocatedCash.toFixed(2)).toBe("637020.00");
    // Cash received − cash paid must equal the bank account's ledger balance.
    const bal = await balances();
    expect(dec(bal(CODE.BANK)).toFixed(2)).toBe(s.unallocatedCash.toFixed(2));
    expect(funding.find((f) => f.kind === "LOAN")!.emi!.toFixed(2)).toBe("9680.16");
  });
  it("non-personal viewers don't see the partner agreement note; personal allocations are masked as owner capital", async () => {
    await createFunding(actor(), propertyId, { kind: "PERSONAL_CAPITAL_ALLOCATION", partnerId: "", label: "Redeem HDFC fund", committedAmount: "100000", expectedDate: "", personalNote: "HDFC Flexicap", notes: "", lender: "", annualInterestPct: "", tenureMonths: "", firstEmiDate: "" });
    const hidden = await loadInvestment(propertyId, { seePersonal: false });
    expect(hidden.partners[0].agreementNote).toBeNull();
    const masked = hidden.funding.find((f) => f.label === "Owner capital")!;
    expect(masked.kind).toBe("OWNER_CONTRIBUTION");
    expect(masked.personalNote).toBeNull();
    expect(JSON.stringify(hidden)).not.toContain("HDFC");
    expect(JSON.stringify(hidden)).not.toContain("secret terms");
    const full = await loadInvestment(propertyId, { seePersonal: true });
    expect(full.partners[0].agreementNote).toBe("secret terms");
    expect(hidden.summary.committed.toFixed(2)).toBe(full.summary.committed.toFixed(2));
  });
});

describe("corrections never rewrite history", () => {
  it("editing reverses the old posting and writes a new one; both remain", async () => {
    const e = await db.setupExpense.findFirstOrThrow({ where: { propertyId, description: "Beds" } });
    const oldTxn = await db.transaction.findUniqueOrThrow({ where: { id: e.transactionId! }, include: { lines: true } });
    await updateExpense(actor(), propertyId, e.id, { ...expense({ enteredAmount: "20000" }), reason: "Wrong amount on the bill" });
    const bal = await balances();
    expect(bal(CODE.FIXED_ASSETS)).toBe("20000.00");
    expect(bal(CODE.GST_INPUT)).toBe("3600.00");
    // Original transaction is byte-for-byte unchanged and now has a reversal pointing at it.
    const same = await db.transaction.findUniqueOrThrow({ where: { id: oldTxn.id }, include: { lines: true, reversedBy: true } });
    expect(same.lines.map((l) => l.debit.toFixed(2) + "/" + l.credit.toFixed(2)).sort()).toEqual(oldTxn.lines.map((l) => l.debit.toFixed(2) + "/" + l.credit.toFixed(2)).sort());
    expect(same.reversedBy).not.toBeNull();
    expect((await db.fixedAsset.findFirstOrThrow({ where: { setupExpenseId: e.id } })).cost.toFixed(2)).toBe("20000.00");
    const audit = await db.auditLog.findMany({ where: { entityType: "SetupExpense", entityId: e.id, action: "UPDATE" } });
    expect(audit).toHaveLength(1);
  });
  it("a correction requires a reason", async () => {
    const e = await db.setupExpense.findFirstOrThrow({ where: { propertyId, description: "Beds" } });
    await expect(updateExpense(actor(), propertyId, e.id, { ...expense({ enteredAmount: "5" }), reason: "" })).rejects.toThrow();
  });
  it("voiding nets the ledger to zero, stops the asset, and cannot be repeated", async () => {
    const before = await balances();
    const e = await db.setupExpense.findFirstOrThrow({ where: { propertyId, description: "Beds" } });
    await voidExpense(actor(), propertyId, e.id, { reason: "Returned to vendor" });
    const after = await balances();
    expect(dec(after(CODE.FIXED_ASSETS)).toFixed(2)).toBe(dec(before(CODE.FIXED_ASSETS)).minus(20000).toFixed(2));
    expect(after(CODE.FIXED_ASSETS)).toBe("0.00");
    expect((await db.fixedAsset.findFirstOrThrow({ where: { setupExpenseId: e.id } })).voidedAt).not.toBeNull();
    await expect(voidExpense(actor(), propertyId, e.id, { reason: "again" })).rejects.toThrow(/already voided|not found/i);
    const s = (await loadInvestment(propertyId, { seePersonal: true })).summary;
    expect(s.actualSpent.toFixed(2)).toBe("151180.00");
  });
  it("voiding a receipt reverses its posting", async () => {
    const r = await db.fundingReceipt.findFirstOrThrow({ where: { fundingSource: { propertyId, label: "Bank loan" } } });
    await voidReceipt(actor(), propertyId, r.id, { reason: "Loan cancelled" });
    expect((await balances())(CODE.LOANS)).toBe("0.00");
  });
});

describe("database-level ledger guarantees", () => {
  it("rejects an unbalanced transaction at commit", async () => {
    const [a, b] = await db.account.findMany({ where: { propertyId }, take: 2 });
    await expect(db.transaction.create({ data: { propertyId, date: new Date("2026-12-02"), description: "bad", source: "TEST", createdById: userId, lines: { create: [{ accountId: a.id, debit: "100.00", credit: "0" }, { accountId: b.id, debit: "0", credit: "99.00" }] } } })).rejects.toThrow(/balanced/i);
  });
  it("rejects two-sided, zero and negative lines", async () => {
    const [a, b] = await db.account.findMany({ where: { propertyId }, take: 2 });
    for (const lines of [[{ debit: "5", credit: "5" }, { debit: "0", credit: "5" }], [{ debit: "0", credit: "0" }, { debit: "0", credit: "0" }], [{ debit: "-5", credit: "0" }, { debit: "0", credit: "-5" }]]) {
      await expect(db.transaction.create({ data: { propertyId, date: new Date("2026-12-02"), description: "bad", source: "TEST", createdById: userId, lines: { create: [{ accountId: a.id, ...lines[0] }, { accountId: b.id, ...lines[1] }] } } })).rejects.toThrow();
    }
  });
  it("forbids UPDATE and DELETE of transactions, lines and audit rows", async () => {
    const t = await db.transaction.findFirstOrThrow({ where: { propertyId } });
    const l = await db.transactionLine.findFirstOrThrow({ where: { transactionId: t.id } });
    await expect(db.transaction.update({ where: { id: t.id }, data: { description: "tampered" } })).rejects.toThrow(/append-only/);
    await expect(db.transaction.delete({ where: { id: t.id } })).rejects.toThrow(/append-only/);
    await expect(db.transactionLine.update({ where: { id: l.id }, data: { debit: "1" } })).rejects.toThrow(/append-only/);
    await expect(db.transactionLine.delete({ where: { id: l.id } })).rejects.toThrow(/append-only/);
    const a = await db.auditLog.findFirstOrThrow({ where: { propertyId } });
    await expect(db.auditLog.update({ where: { id: a.id }, data: { action: "x" } })).rejects.toThrow(/append-only/);
    await expect(db.auditLog.delete({ where: { id: a.id } })).rejects.toThrow(/append-only/);
  });
  it("a transaction can be reversed only once", async () => {
    const t = await db.transaction.findFirstOrThrow({ where: { propertyId, reversalOfId: { not: null } } });
    const [a, b] = await db.account.findMany({ where: { propertyId }, take: 2 });
    await expect(db.transaction.create({ data: { propertyId, date: new Date("2026-12-02"), description: "dup reversal", source: "REVERSAL", createdById: userId, reversalOfId: t.reversalOfId, lines: { create: [{ accountId: a.id, debit: "1", credit: "0" }, { accountId: b.id, debit: "0", credit: "1" }] } } })).rejects.toThrow();
  });
  it("every posted transaction in the ledger balances to the paisa", async () => {
    const lines = await db.transactionLine.findMany({ where: { transaction: { propertyId } } });
    expect(sum(lines.map((l) => l.debit)).toFixed(2)).toBe(sum(lines.map((l) => l.credit)).toFixed(2));
  });
});
