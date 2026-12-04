import { describe, expect, it } from "vitest";
import { D } from "@/domain/money";
import { assertBalanced, fundingCreditAccount, postFundingReceipt, postSetupExpense, reverseLines } from "@/domain/ledger/posting";
import { CODE, DEFAULT_CHART } from "@/domain/ledger/chart";
import { calculateGst } from "@/domain/tax/gst";

const f = (x: { toFixed: (n: number) => string }) => x.toFixed(2);

describe("setup expense posting", () => {
  const g = calculateGst({ amount: "10000", ratePercent: "18", basis: "EXCLUSIVE", supply: "INTRA_STATE" });
  const base = { accountingClass: "FIXED_ASSET" as const, taxable: g.taxable, totalTax: g.totalTax, gross: g.gross, paymentAccountCode: CODE.BANK };

  it("capitalises the net cost and books claimable GST as input credit", () => {
    const lines = postSetupExpense({ ...base, itcEligible: true });
    expect(lines.map((l) => [l.accountCode, f(l.debit), f(l.credit)])).toEqual([
      [CODE.FIXED_ASSETS, "10000.00", "0.00"], [CODE.GST_INPUT, "1800.00", "0.00"], [CODE.BANK, "0.00", "11800.00"],
    ]);
  });
  it("adds non-claimable GST to the cost of the asset", () => {
    const lines = postSetupExpense({ ...base, itcEligible: false });
    expect(lines.map((l) => [l.accountCode, f(l.debit), f(l.credit)])).toEqual([[CODE.FIXED_ASSETS, "11800.00", "0.00"], [CODE.BANK, "0.00", "11800.00"]]);
  });
  it("security deposit is an asset (never expense); advance rent is prepaid; legal is expense", () => {
    const p = (c: "DEPOSIT_ASSET" | "PREPAID_ASSET" | "EXPENSE") => postSetupExpense({ accountingClass: c, taxable: 5000, totalTax: 0, gross: 5000, itcEligible: false, paymentAccountCode: CODE.CASH })[0].accountCode;
    expect(p("DEPOSIT_ASSET")).toBe(CODE.SECURITY_DEPOSIT);
    expect(p("PREPAID_ASSET")).toBe(CODE.PREPAID_RENT);
    expect(p("EXPENSE")).toBe(CODE.PREOPENING_EXPENSE);
  });
  it("rejects gross that does not equal taxable + tax", () => {
    expect(() => postSetupExpense({ ...base, gross: "11801", itcEligible: true })).toThrow(/gross/);
  });
});

describe("funding receipts", () => {
  it("credits equity or liability — capital and loan principal are never income", () => {
    expect(fundingCreditAccount("OWNER_CONTRIBUTION")).toBe(CODE.OWNER_CAPITAL);
    expect(fundingCreditAccount("PERSONAL_CAPITAL_ALLOCATION")).toBe(CODE.OWNER_CAPITAL);
    expect(fundingCreditAccount("PARTNER_CONTRIBUTION")).toBe(CODE.PARTNER_CAPITAL);
    expect(fundingCreditAccount("LOAN")).toBe(CODE.LOANS);
    const types = new Map(DEFAULT_CHART.map((a) => [a.code, a.type]));
    expect(types.get(fundingCreditAccount("PARTNER_CONTRIBUTION"))).toBe("EQUITY");
    expect(types.get(fundingCreditAccount("LOAN"))).toBe("LIABILITY");
    for (const k of ["OWNER_CONTRIBUTION", "PARTNER_CONTRIBUTION", "PERSONAL_CAPITAL_ALLOCATION", "LOAN", "OTHER"] as const) {
      expect(types.get(fundingCreditAccount(k))).not.toBe("INCOME");
    }
  });
  it("posts Dr bank / Cr capital", () => {
    const l = postFundingReceipt("PARTNER_CONTRIBUTION", "250000", CODE.BANK);
    expect(l.map((x) => [x.accountCode, f(x.debit), f(x.credit)])).toEqual([[CODE.BANK, "250000.00", "0.00"], [CODE.PARTNER_CAPITAL, "0.00", "250000.00"]]);
  });
  it("rejects non-positive amounts", () => {
    expect(() => postFundingReceipt("LOAN", 0, CODE.BANK)).toThrow();
    expect(() => postFundingReceipt("LOAN", -5, CODE.BANK)).toThrow();
  });
});

describe("balance and reversal", () => {
  it("assertBalanced catches unbalanced, one-sided, zero and single-line postings", () => {
    const dr = (c: string, n: number) => ({ accountCode: c, debit: new D(n), credit: new D(0) });
    const cr = (c: string, n: number) => ({ accountCode: c, debit: new D(0), credit: new D(n) });
    expect(() => assertBalanced([dr("a", 100), cr("b", 99.99)])).toThrow(/Unbalanced/);
    expect(() => assertBalanced([dr("a", 100)])).toThrow(/two lines/);
    expect(() => assertBalanced([dr("a", 0), cr("b", 0)])).toThrow(/Zero/);
    expect(() => assertBalanced([{ accountCode: "a", debit: new D(5), credit: new D(5) }, cr("b", 5)])).toThrow(/either/);
    expect(() => assertBalanced([dr("a", 100), cr("b", 100)])).not.toThrow();
  });
  it("reversal swaps debit and credit and stays balanced", () => {
    const orig = postSetupExpense({ accountingClass: "EXPENSE", taxable: 1000, totalTax: 180, gross: 1180, itcEligible: true, paymentAccountCode: CODE.UPI });
    const rev = reverseLines(orig);
    expect(() => assertBalanced(rev)).not.toThrow();
    orig.forEach((l, i) => { expect(rev[i].debit.equals(l.credit)).toBe(true); expect(rev[i].credit.equals(l.debit)).toBe(true); });
  });
});
