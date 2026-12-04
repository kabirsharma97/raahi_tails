/**
 * Double-entry posting rules. Pure: returns the lines to write; the service writes them in a DB
 * transaction (and the database independently rejects unbalanced or edited entries).
 */
import { D, ZERO, dec, round2, sum, type Dec, type DecimalInput } from "../money";
import { CODE } from "./chart";
import type { AccountingClass, FundingKind } from "@prisma/client";

export interface PostingLine { accountCode: string; debit: Dec; credit: Dec; memo?: string }

export function assertBalanced(lines: PostingLine[]): void {
  if (lines.length < 2) throw new Error("A transaction needs at least two lines");
  for (const l of lines) {
    if (l.debit.isNegative() || l.credit.isNegative()) throw new Error("Negative line amount");
    if (!l.debit.isZero() && !l.credit.isZero()) throw new Error("A line is either a debit or a credit");
    if (l.debit.isZero() && l.credit.isZero()) throw new Error("Zero-value line");
  }
  const d = sum(lines.map((l) => l.debit));
  const c = sum(lines.map((l) => l.credit));
  if (!d.equals(c)) throw new Error(`Unbalanced posting: debits ${d.toFixed(2)} ≠ credits ${c.toFixed(2)}`);
}

/** Reversal = same lines with debit and credit swapped. The original is never edited. */
export function reverseLines(lines: PostingLine[]): PostingLine[] {
  return lines.map((l) => ({ accountCode: l.accountCode, debit: l.credit, credit: l.debit, memo: l.memo ? `Reversal: ${l.memo}` : "Reversal" }));
}

const CLASS_ACCOUNT: Record<AccountingClass, string> = {
  DEPOSIT_ASSET: CODE.SECURITY_DEPOSIT,
  PREPAID_ASSET: CODE.PREPAID_RENT,
  FIXED_ASSET: CODE.FIXED_ASSETS,
  INVENTORY_ASSET: CODE.INVENTORY,
  EXPENSE: CODE.PREOPENING_EXPENSE,
};
export function accountForClass(c: AccountingClass): string {
  return CLASS_ACCOUNT[c];
}

export interface SetupExpensePostingInput {
  accountingClass: AccountingClass;
  taxable: DecimalInput;
  totalTax: DecimalInput;
  gross: DecimalInput;
  itcEligible: boolean;
  /** Account code of the cash/bank/UPI account that paid. */
  paymentAccountCode: string;
  memo?: string;
}

/**
 *  Dr  asset / expense      taxable (+ tax if input credit is NOT claimable)
 *  Dr  GST input credit     tax   (only if claimable)
 *  Cr  cash / bank / UPI    gross
 */
export function postSetupExpense(i: SetupExpensePostingInput): PostingLine[] {
  const taxable = round2(i.taxable), tax = round2(i.totalTax), gross = round2(i.gross);
  if (!taxable.plus(tax).equals(gross)) throw new Error("gross must equal taxable + tax");
  const claim = i.itcEligible && !tax.isZero();
  const cost = claim ? taxable : gross;
  const lines: PostingLine[] = [{ accountCode: accountForClass(i.accountingClass), debit: cost, credit: new D(0), memo: i.memo }];
  if (claim) lines.push({ accountCode: CODE.GST_INPUT, debit: tax, credit: new D(0), memo: "GST input tax credit" });
  lines.push({ accountCode: i.paymentAccountCode, debit: new D(0), credit: gross, memo: i.memo });
  assertBalanced(lines);
  return lines;
}

/** Where money received against a funding source is credited. Partner/owner capital is EQUITY, never income. */
export function fundingCreditAccount(kind: FundingKind): string {
  switch (kind) {
    case "OWNER_CONTRIBUTION":
    case "PERSONAL_CAPITAL_ALLOCATION": return CODE.OWNER_CAPITAL;
    case "PARTNER_CONTRIBUTION": return CODE.PARTNER_CAPITAL;
    case "LOAN": return CODE.LOANS; // principal is a liability, not income and not an expense
    case "OTHER": return CODE.OTHER_FUNDING;
  }
}

export function postFundingReceipt(kind: FundingKind, amount: DecimalInput, paymentAccountCode: string, memo?: string): PostingLine[] {
  const a = round2(amount);
  if (!a.isPositive()) throw new Error("Receipt amount must be positive");
  const lines = [
    { accountCode: paymentAccountCode, debit: a, credit: new D(0), memo },
    { accountCode: fundingCreditAccount(kind), debit: new D(0), credit: a, memo },
  ];
  assertBalanced(lines);
  return lines;
}

export function balanceOf(lines: { debit: DecimalInput; credit: DecimalInput }[], normal: "DEBIT" | "CREDIT"): Dec {
  const d = sum(lines.map((l) => dec(l.debit))), c = sum(lines.map((l) => dec(l.credit)));
  return normal === "DEBIT" ? d.minus(c) : c.minus(d);
}

// ------------------------------------------------------------------ guest payments and stays (Milestone 4)
/** Money from a guest. Before check-out it is an advance (a liability); after, it settles the receivable. */
export function postGuestReceipt(i: { amount: DecimalInput; paymentAccountCode: string; appliedTo: "ADVANCE" | "RECEIVABLE"; memo?: string }): PostingLine[] {
  const a = round2(i.amount);
  const credit = i.appliedTo === "ADVANCE" ? CODE.GUEST_ADVANCES : CODE.RECEIVABLE;
  const lines = [{ accountCode: i.paymentAccountCode, debit: a, credit: ZERO, memo: i.memo }, { accountCode: credit, debit: ZERO, credit: a, memo: i.memo }];
  assertBalanced(lines);
  return lines;
}

/** Money returned to a guest comes out of their advance balance. */
export function postGuestRefund(i: { amount: DecimalInput; paymentAccountCode: string; memo?: string }): PostingLine[] {
  const a = round2(i.amount);
  const lines = [{ accountCode: CODE.GUEST_ADVANCES, debit: a, credit: ZERO, memo: i.memo }, { accountCode: i.paymentAccountCode, debit: ZERO, credit: a, memo: i.memo }];
  assertBalanced(lines);
  return lines;
}

/**
 * Check-out: revenue and output GST are recognised. The guest's advance is consumed up to the invoice;
 * anything not covered becomes a receivable.
 */
export function postStayInvoice(i: { taxable: DecimalInput; totalTax: DecimalInput; advanceApplied: DecimalInput; memo?: string }): PostingLine[] {
  const taxable = round2(i.taxable), tax = round2(i.totalTax), gross = taxable.plus(tax), applied = round2(i.advanceApplied);
  if (applied.greaterThan(gross)) throw new Error("Advance applied cannot exceed the invoice");
  const lines: PostingLine[] = [];
  if (applied.greaterThan(0)) lines.push({ accountCode: CODE.GUEST_ADVANCES, debit: applied, credit: ZERO, memo: i.memo });
  if (gross.minus(applied).greaterThan(0)) lines.push({ accountCode: CODE.RECEIVABLE, debit: gross.minus(applied), credit: ZERO, memo: i.memo });
  if (taxable.greaterThan(0)) lines.push({ accountCode: CODE.INCOME_ACCOMMODATION, debit: ZERO, credit: taxable, memo: i.memo });
  if (tax.greaterThan(0)) lines.push({ accountCode: CODE.GST_OUTPUT, debit: ZERO, credit: tax, memo: i.memo });
  assertBalanced(lines);
  return lines;
}

/** A cancellation / no-show fee retained out of the guest's advance. (GST on such fees is not modelled.) */
export function postCancellationFee(i: { fee: DecimalInput; memo?: string }): PostingLine[] {
  const f = round2(i.fee);
  const lines = [{ accountCode: CODE.GUEST_ADVANCES, debit: f, credit: ZERO, memo: i.memo }, { accountCode: CODE.OTHER_INCOME, debit: ZERO, credit: f, memo: i.memo }];
  assertBalanced(lines);
  return lines;
}

// ------------------------------------------------------------------ operating expenses, inventory and café (Milestone 5)
/** Operating-expense categories and the ledger account each one is charged to. */
export const OPEX_ACCOUNT = {
  RENT: CODE.RENT_EXPENSE, UTILITIES: CODE.UTILITIES_EXPENSE, REPAIRS_MAINTENANCE: CODE.REPAIRS_EXPENSE, SUPPLIES: CODE.SUPPLIES_EXPENSE,
  MARKETING: CODE.MARKETING_EXPENSE, OTHER: CODE.MISC_EXPENSE,
} as const;
export type OpexCategoryName = keyof typeof OPEX_ACCOUNT;

/**
 * A paid purchase (operating expense, or stock bought): Dr cost account (taxable, plus tax if input credit is not
 * claimable) · Dr GST input credit · Cr cash/bank/UPI.
 */
export function postPaidPurchase(i: { debitAccountCode: string; taxable: DecimalInput; totalTax: DecimalInput; gross: DecimalInput; itcEligible: boolean; paymentAccountCode: string; memo?: string }): PostingLine[] {
  const taxable = round2(i.taxable), tax = round2(i.totalTax), gross = round2(i.gross);
  if (!taxable.plus(tax).equals(gross)) throw new Error("gross must equal taxable + tax");
  const claim = i.itcEligible && !tax.isZero();
  const lines: PostingLine[] = [{ accountCode: i.debitAccountCode, debit: claim ? taxable : gross, credit: ZERO, memo: i.memo }];
  if (claim) lines.push({ accountCode: CODE.GST_INPUT, debit: tax, credit: ZERO, memo: "GST input tax credit" });
  lines.push({ accountCode: i.paymentAccountCode, debit: ZERO, credit: gross, memo: i.memo });
  assertBalanced(lines);
  return lines;
}

/** A café sale paid at the counter, with the cost of the ingredients used moved from inventory to cost of sales. */
export function postCafeSale(i: { taxable: DecimalInput; totalTax: DecimalInput; paymentAccountCode: string; costOfGoods: DecimalInput; memo?: string }): PostingLine[] {
  const taxable = round2(i.taxable), tax = round2(i.totalTax), cost = round2(i.costOfGoods);
  const lines: PostingLine[] = [{ accountCode: i.paymentAccountCode, debit: taxable.plus(tax), credit: ZERO, memo: i.memo }];
  if (taxable.greaterThan(0)) lines.push({ accountCode: CODE.INCOME_CAFE, debit: ZERO, credit: taxable, memo: i.memo });
  if (tax.greaterThan(0)) lines.push({ accountCode: CODE.GST_OUTPUT, debit: ZERO, credit: tax, memo: i.memo });
  if (cost.greaterThan(0)) {
    lines.push({ accountCode: CODE.COGS_FOOD, debit: cost, credit: ZERO, memo: "Ingredients used" });
    lines.push({ accountCode: CODE.INVENTORY, debit: ZERO, credit: cost, memo: "Ingredients used" });
  }
  assertBalanced(lines);
  return lines;
}

/** Stock written off (positive value) — wastage — or a stock-count correction (positive = stock found, negative = shortage). */
export function postStockWriteOff(i: { value: DecimalInput; memo?: string }): PostingLine[] {
  const v = round2(i.value);
  const lines = [{ accountCode: CODE.WASTAGE_EXPENSE, debit: v, credit: ZERO, memo: i.memo }, { accountCode: CODE.INVENTORY, debit: ZERO, credit: v, memo: i.memo }];
  assertBalanced(lines);
  return lines;
}
export function postStockCountAdjustment(i: { value: DecimalInput; memo?: string }): PostingLine[] {
  const v = round2(i.value);
  if (v.isZero()) throw new Error("No adjustment to post");
  const abs = v.abs();
  const lines = v.greaterThan(0)
    ? [{ accountCode: CODE.INVENTORY, debit: abs, credit: ZERO, memo: i.memo }, { accountCode: CODE.STOCK_VARIANCE, debit: ZERO, credit: abs, memo: i.memo }]
    : [{ accountCode: CODE.STOCK_VARIANCE, debit: abs, credit: ZERO, memo: i.memo }, { accountCode: CODE.INVENTORY, debit: ZERO, credit: abs, memo: i.memo }];
  assertBalanced(lines);
  return lines;
}

/** A manual journal (owner-only, for corrections the screens cannot express). Lines must balance. */
export function manualJournal(lines: { accountCode: string; debit: DecimalInput; credit: DecimalInput; memo?: string }[]): PostingLine[] {
  const out = lines.map((l) => ({ accountCode: l.accountCode, debit: round2(l.debit), credit: round2(l.credit), memo: l.memo }));
  assertBalanced(out);
  return out;
}

/** Salary paid to an employee: an operating expense paid from cash/bank/UPI. (Statutory deductions are not modelled.) */
export function postSalary(i: { amount: DecimalInput; paymentAccountCode: string; memo?: string }): PostingLine[] {
  const a = round2(i.amount);
  const lines = [{ accountCode: CODE.SALARY_EXPENSE, debit: a, credit: ZERO, memo: i.memo }, { accountCode: i.paymentAccountCode, debit: ZERO, credit: a, memo: i.memo }];
  assertBalanced(lines);
  return lines;
}
