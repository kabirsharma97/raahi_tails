import { describe, expect, it } from "vitest";
import { summariseInvestment, type ExpenseIn } from "@/domain/investment/summary";
import { SETUP_CATEGORIES, CATEGORY_LABEL, defaultAccountingClass, defaultUsefulLifeMonths } from "@/domain/investment/classification";

const f = (x: { toFixed: (n: number) => string } | null) => (x ? x.toFixed(2) : null);
const exp = (category: ExpenseIn["category"], gross: number, accountingClass: ExpenseIn["accountingClass"], totalTax = 0, itcEligible = false): ExpenseIn => ({ category, gross, accountingClass, totalTax, itcEligible });

describe("accounting classification", () => {
  it("refundable deposit is an asset; advance rent is prepaid; professional fees are expensed", () => {
    expect(defaultAccountingClass("SECURITY_DEPOSIT")).toBe("DEPOSIT_ASSET");
    expect(defaultAccountingClass("RENT_ADVANCE")).toBe("PREPAID_ASSET");
    expect(defaultAccountingClass("LEGAL_PROFESSIONAL")).toBe("EXPENSE");
    expect(defaultAccountingClass("FURNITURE")).toBe("FIXED_ASSET");
    expect(defaultAccountingClass("INITIAL_INVENTORY")).toBe("INVENTORY_ASSET");
  });
  it("covers all 15 categories with labels and positive useful lives", () => {
    expect(SETUP_CATEGORIES).toHaveLength(15);
    for (const c of SETUP_CATEGORIES) {
      expect(CATEGORY_LABEL[c.value]).toBeTruthy();
      expect(defaultUsefulLifeMonths(c.value)).toBeGreaterThan(0);
    }
  });
});

describe("investment summary", () => {
  const budget = [{ category: "FURNITURE" as const, planned: 100000 }, { category: "SECURITY_DEPOSIT" as const, planned: 200000 }, { category: "MARKETING" as const, planned: 50000 }];
  const expenses = [exp("FURNITURE", 90000, "FIXED_ASSET"), exp("FURNITURE", 20000, "FIXED_ASSET"), exp("SECURITY_DEPOSIT", 200000, "DEPOSIT_ASSET"), exp("LEGAL_PROFESSIONAL", 15000, "EXPENSE")];
  const funding = [
    { id: "f1", kind: "OWNER_CONTRIBUTION" as const, partnerId: null, label: "Owner", committed: 300000, received: 300000 },
    { id: "f2", kind: "PARTNER_CONTRIBUTION" as const, partnerId: "p1", label: "Partner A", committed: 200000, received: 100000 },
    { id: "f3", kind: "LOAN" as const, partnerId: null, label: "Bank", committed: 100000, received: 100000 },
  ];
  const s = summariseInvestment(budget, expenses, funding);

  it("totals plan, spend and remaining budget", () => {
    expect([f(s.totalPlanned), f(s.actualSpent), f(s.remainingBudget), f(s.budgetUsedPct)]).toEqual(["350000.00", "325000.00", "25000.00", "92.86"]);
  });
  it("variance per category with state flags", () => {
    const by = Object.fromEntries(s.byCategory.map((r) => [r.category, r]));
    expect([f(by.FURNITURE.variance), by.FURNITURE.state]).toEqual(["-10000.00", "OVER"]);
    expect(by.SECURITY_DEPOSIT.state).toBe("ON_TRACK");
    expect(by.MARKETING.state).toBe("UNDER");
    expect(by.LEGAL_PROFESSIONAL.state).toBe("UNBUDGETED");
  });
  it("splits spend by accounting class so deposits are not mistaken for expenses", () => {
    expect([f(s.byClass.DEPOSIT_ASSET), f(s.byClass.FIXED_ASSET), f(s.byClass.EXPENSE)]).toEqual(["200000.00", "110000.00", "15000.00"]);
  });
  it("capital: committed, received, available capital, unallocated cash and funding gap", () => {
    expect([f(s.committed), f(s.received), f(s.availableCapital), f(s.unallocatedCash), f(s.fundingGap)]).toEqual(["600000.00", "500000.00", "275000.00", "175000.00", "-250000.00"]);
    expect([f(s.equityCommitted), f(s.debtCommitted)]).toEqual(["500000.00", "100000.00"]);
    expect(s.spentExceedsReceived).toBe(false);
  });
  it("capital committed by each partner", () => {
    expect(s.byPartner).toHaveLength(1);
    expect([s.byPartner[0].partnerId, f(s.byPartner[0].committed), f(s.byPartner[0].received)]).toEqual(["p1", "200000.00", "100000.00"]);
  });
  it("flags spending beyond money received and a funding shortfall", () => {
    const r = summariseInvestment(budget, expenses, [{ id: "x", kind: "OWNER_CONTRIBUTION", partnerId: null, label: "o", committed: 100000, received: 0 }]);
    expect(r.spentExceedsReceived).toBe(true);
    expect(f(r.fundingGap)).toBe("250000.00");
    expect(f(r.unallocatedCash)).toBe("-325000.00");
  });
  it("reports recoverable GST input separately from spend", () => {
    const r = summariseInvestment([], [exp("FURNITURE", 11800, "FIXED_ASSET", 1800, true), exp("MARKETING", 5900, "EXPENSE", 900, false)], []);
    expect(f(r.recoverableGstInput)).toBe("1800.00");
    expect(f(r.actualSpent)).toBe("17700.00");
  });
  it("empty input yields zeros and null percentages (no divide-by-zero)", () => {
    const e = summariseInvestment([], [], []);
    expect([f(e.totalPlanned), f(e.actualSpent), e.budgetUsedPct]).toEqual(["0.00", "0.00", null]);
  });
});
