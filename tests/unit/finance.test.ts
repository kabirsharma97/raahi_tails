import { describe, expect, it } from "vitest";
import { accumulatedDepreciation, monthlyDepreciation, netBookValue } from "@/domain/finance/depreciation";
import { amortisationSchedule, emi } from "@/domain/finance/loan";
import { sum } from "@/domain/money";

const f = (x: { toFixed: (n: number) => string }) => x.toFixed(2);

describe("straight-line depreciation", () => {
  const a = { cost: "120000", salvage: "0", usefulLifeMonths: 60, inServiceDate: "2026-01-01" };
  it("charges evenly by whole months in service", () => {
    expect(f(monthlyDepreciation(a))).toBe("2000.00");
    expect(f(accumulatedDepreciation(a, "2026-01-01"))).toBe("0.00");
    expect(f(accumulatedDepreciation(a, "2026-07-01"))).toBe("12000.00");
    expect(f(accumulatedDepreciation(a, "2026-06-30"))).toBe("10000.00");
  });
  it("stops at cost − salvage and never goes below zero", () => {
    expect(f(accumulatedDepreciation(a, "2031-01-01"))).toBe("120000.00");
    expect(f(accumulatedDepreciation(a, "2045-01-01"))).toBe("120000.00");
    expect(f(netBookValue(a, "2045-01-01"))).toBe("0.00");
  });
  it("respects salvage value", () => {
    const s = { ...a, salvage: "12000" };
    expect(f(accumulatedDepreciation(s, "2027-01-01"))).toBe("21600.00");
    expect(f(netBookValue(s, "2045-01-01"))).toBe("12000.00");
  });
  it("no depreciation before the asset is in service", () => {
    expect(f(accumulatedDepreciation({ ...a, inServiceDate: null }, "2030-01-01"))).toBe("0.00");
    expect(f(accumulatedDepreciation(a, "2025-06-01"))).toBe("0.00");
  });
  it("does not accumulate rounding error", () => {
    const odd = { cost: "100000", usefulLifeMonths: 36, inServiceDate: "2026-01-01" };
    expect(f(monthlyDepreciation(odd))).toBe("2777.78");
    expect(f(accumulatedDepreciation(odd, "2027-01-01"))).toBe("33333.33");
    expect(f(accumulatedDepreciation(odd, "2029-01-01"))).toBe("100000.00");
  });
  it("validates inputs", () => {
    expect(() => monthlyDepreciation({ ...a, usefulLifeMonths: 0 })).toThrow();
    expect(() => monthlyDepreciation({ ...a, salvage: "999999" })).toThrow(/Salvage/);
  });
});

describe("loan EMI and schedule", () => {
  it("matches the standard annuity result (₹10,00,000 @ 12% for 12 months = ₹88,848.79)", () => {
    expect(f(emi("1000000", "12", 12))).toBe("88848.79");
  });
  it("zero-rate loans split evenly", () => {
    expect(f(emi("120000", "0", 12))).toBe("10000.00");
  });
  it("schedule: principal repaid sums to the loan, closing balance is exactly zero", () => {
    const rows = amortisationSchedule("1000000", "12", 12);
    expect(rows).toHaveLength(12);
    expect(f(rows[0].interest)).toBe("10000.00");
    expect(f(rows[0].principal)).toBe("78848.79");
    expect(f(sum(rows.map((r) => r.principal)))).toBe("1000000.00");
    expect(f(rows[11].closing)).toBe("0.00");
    for (const r of rows) expect(r.payment.equals(r.principal.plus(r.interest))).toBe(true);
  });
  it("principal is separate from interest (interest is the only finance cost)", () => {
    const rows = amortisationSchedule("500000", "10", 60);
    const interest = sum(rows.map((r) => r.interest));
    const principal = sum(rows.map((r) => r.principal));
    expect(f(principal)).toBe("500000.00");
    expect(interest.greaterThan(0)).toBe(true);
    expect(f(rows[59].closing)).toBe("0.00");
  });
  it("rejects invalid inputs", () => {
    expect(() => emi(1000, 10, 0)).toThrow();
    expect(() => emi(1000, -1, 12)).toThrow();
    expect(() => emi(-1, 10, 12)).toThrow();
  });
});
