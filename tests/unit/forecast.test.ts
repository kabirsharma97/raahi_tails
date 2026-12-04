import { describe, expect, it } from "vitest";
import { forecast } from "@/domain/forecast/engine";
import { summarise } from "@/domain/forecast/metrics";
import { SCENARIO_PRESETS, applyAdjustments, defaultAssumptions, sensitivityGrid } from "@/domain/forecast/scenarios";
import { sum } from "@/domain/money";
import type { Assumptions } from "@/domain/forecast/types";

/** A deliberately plain case: only room revenue and rent, so every figure can be checked by hand. */
function plain(over: Partial<Assumptions> = {}): Assumptions {
  return {
    ...defaultAssumptions("2027-01-01"),
    rooms: 10, steadyOccupancyPct: "50", rampMonths: 0, rampStartPct: "100", adr: "1000", adrGrowthPct: "0",
    cafeSpendPerOccupiedNight: "0", cafeWalkInMonthly: "0", otherRevenueMonthly: "0", otaSharePct: "0", otaCommissionPct: "0",
    cafeCogsPct: "0", variableCostPerOccupiedNight: "0", maintenancePctOfRoomRevenue: "0",
    monthlyRent: "50000", rentEscalationPct: "0", staffMonthly: "0", staffRaisePct: "0", utilitiesMonthly: "0", marketingMonthly: "0", otherFixedMonthly: "0", costInflationPct: "0",
    ...over,
  };
}
const row = (a: Assumptions, i: number) => forecast(a)[i - 1];

describe("revenue", () => {
  it("uses the real number of days in each month (10 rooms × 50% × days × ₹1000)", () => {
    expect(row(plain(), 1).roomRevenue.toFixed(2)).toBe("155000.00"); // Jan: 31 days
    expect(row(plain(), 2).roomRevenue.toFixed(2)).toBe("140000.00"); // Feb 2027: 28 days
    expect(row(plain(), 3).occupiedNights.toFixed(2)).toBe("155.00");
  });
  it("applies leap-year February correctly", () => {
    expect(row(plain({ startMonth: "2028-01-01" }), 2).roomRevenue.toFixed(2)).toBe("145000.00"); // 29 days
  });
  it("seasonality scales occupancy and is capped at 100%", () => {
    const a = plain({ seasonality: ["2", ...Array(11).fill("1")] });
    expect(row(a, 1).occupancyPct.toFixed(2)).toBe("100.00");
    expect(row(plain({ steadyOccupancyPct: "80", seasonality: ["2", ...Array(11).fill("1")] }), 1).occupancyPct.toFixed(2)).toBe("100.00");
    expect(row(a, 2).occupancyPct.toFixed(2)).toBe("50.00");
  });
  it("ramps linearly from the start % to steady state", () => {
    const a = plain({ rampMonths: 10, rampStartPct: "50" });
    expect(row(a, 1).occupancyPct.toFixed(2)).toBe("25.00");  // 50% × 50%
    expect(row(a, 6).occupancyPct.toFixed(2)).toBe("37.50");  // 75% of 50
    expect(row(a, 11).occupancyPct.toFixed(2)).toBe("50.00");
  });
  it("steps ADR up once a year", () => {
    const a = plain({ adrGrowthPct: "10" });
    expect(row(a, 12).adr.toFixed(2)).toBe("1000.00");
    expect(row(a, 13).adr.toFixed(2)).toBe("1100.00");
    expect(row(a, 25).adr.toFixed(2)).toBe("1210.00");
  });
  it("charges OTA commission only on the OTA share of room revenue", () => {
    const r = row(plain({ otaSharePct: "40", otaCommissionPct: "15" }), 1);
    expect(r.otaCommission.toFixed(2)).toBe("9300.00"); // 155000 × 40% × 15%
  });
  it("café: spend per night plus walk-ins, less COGS", () => {
    const r = row(plain({ cafeSpendPerOccupiedNight: "200", cafeWalkInMonthly: "10000", cafeCogsPct: "30" }), 1);
    expect(r.cafeRevenue.toFixed(2)).toBe("41000.00"); // 155×200 + 10000
    expect(r.cafeCogs.toFixed(2)).toBe("12300.00");
  });
});

describe("costs", () => {
  it("escalates rent at the configured step and respects rent-free months", () => {
    const a = plain({ rentEscalationPct: "10", rentEscalationEveryMonths: 12, rentFreeMonths: 2 });
    expect(row(a, 1).rent.toFixed(2)).toBe("0.00");
    expect(row(a, 3).rent.toFixed(2)).toBe("50000.00");
    expect(row(a, 13).rent.toFixed(2)).toBe("55000.00");
    expect(row(a, 25).rent.toFixed(2)).toBe("60500.00");
  });
  it("staff raise and cost inflation apply yearly", () => {
    const a = plain({ staffMonthly: "100000", staffRaisePct: "10", utilitiesMonthly: "10000", costInflationPct: "5" });
    expect(row(a, 13).staff.toFixed(2)).toBe("110000.00");
    expect(row(a, 13).utilities.toFixed(2)).toBe("10500.00");
  });
  it("EBITDA = revenue − all operating costs", () => {
    expect(row(plain(), 1).ebitda.toFixed(2)).toBe("105000.00");
  });
});

describe("financing and cash are kept separate from profit", () => {
  const loan = plain({ loanPrincipal: "120000", loanRatePct: "12", loanTenureMonths: 12, loanFirstEmiMonth: 3, ownerDrawMonthly: "5000", ownerDrawFromMonth: 2, monthlyDepreciation: "2000", depreciationMonths: 6, openingCash: "100000" });
  const rows = forecast(loan);
  it("interest-only before the first EMI; principal repaid in full afterwards", () => {
    expect(rows[0].interest.toFixed(2)).toBe("1200.00");
    expect(rows[0].principal.toFixed(2)).toBe("0.00");
    expect(rows[2].principal.isPositive()).toBe(true);
    expect(sum(rows.map((r) => r.principal)).toFixed(2)).toBe("120000.00");
  });
  it("principal and owner draws reduce cash but are NOT expenses; depreciation is non-cash", () => {
    const r = rows[2];
    expect(r.netProfit.toFixed(2)).toBe(r.ebitda.minus(r.depreciation).minus(r.interest).toFixed(2));
    expect(r.netCashFlow.toFixed(2)).toBe(r.ebitda.minus(r.interest).minus(r.principal).minus(r.ownerDraw).toFixed(2));
    expect(rows[6].depreciation.toFixed(2)).toBe("0.00"); // stops after 6 months
    expect(rows[0].ownerDraw.toFixed(2)).toBe("0.00");
    expect(rows[1].ownerDraw.toFixed(2)).toBe("5000.00");
  });
  it("closing cash = opening cash + cumulative net cash flow, and chains month to month", () => {
    expect(rows[0].openingCash.toFixed(2)).toBe("100000.00");
    expect(rows[35].closingCash.toFixed(2)).toBe(sum(rows.map((r) => r.netCashFlow)).plus(100000).toFixed(2));
    for (let i = 1; i < rows.length; i++) expect(rows[i].openingCash.toFixed(2)).toBe(rows[i - 1].closingCash.toFixed(2));
  });
  it("one-off outflows hit cash in their month only", () => {
    const r = forecast(plain({ oneOffs: [{ month: 4, amount: "30000", label: "Refurb" }] }));
    expect(r[3].oneOff.toFixed(2)).toBe("30000.00");
    expect(r[3].netCashFlow.toFixed(2)).toBe(r[3].ebitda.minus(30000).toFixed(2));
    expect(r[4].oneOff.toFixed(2)).toBe("0.00");
  });
});

describe("metrics", () => {
  it("sustained break-even ignores a one-off good month; first-profitable month does not", () => {
    // ₹150k staff, no rent: +5k in 31-day months, 0 in 30-day, −10k in a 28-day February → dips every February.
    const a = plain({ monthlyRent: "0", staffMonthly: "150000" });
    const m = summarise(forecast(a), a);
    expect(m.firstProfitableMonth).toBe(1);
    expect(m.profitBreakEvenMonth).toBe(27); // Feb 2029 (month 26) is the last loss month
  });
  it("sustained break-even when profit never dips", () => {
    const a = plain({ staffMonthly: "80000" }); // 50k rent + 80k staff: even February (₹140k) stays positive
    expect(summarise(forecast(a), a).profitBreakEvenMonth).toBe(1);
  });
  it("never breaking even gives null, not zero", () => {
    const a = plain({ staffMonthly: "500000" });
    const m = summarise(forecast(a), a);
    expect(m.profitBreakEvenMonth).toBeNull();
    expect(m.cashBreakEvenMonth).toBeNull();
  });
  it("payback month: cumulative EBITDA first covers the investment", () => {
    const a = plain({ initialInvestment: "300000" }); // EBITDA 105k + 90k + 105k = 300k by month 3
    expect(summarise(forecast(a), a).paybackMonth).toBe(3);
    expect(summarise(forecast(plain({ initialInvestment: "0" })), plain()).paybackMonth).toBeNull();
  });
  it("cash-out month, reserve breaches and funding needed", () => {
    const a = plain({ staffMonthly: "200000", openingCash: "100000", minCashReserve: "50000" }); // −95k/month in a 31-day month
    const m = summarise(forecast(a), a);
    expect(m.cashOutMonth).toBe(2);
    expect(m.minCashMonth).toBe(36);
    expect(m.fundingNeeded.toFixed(2)).toBe(m.minCash.negated().plus(50000).toFixed(2));
    expect(m.monthsBelowReserve).toBe(36);
  });
  it("annual summaries add up to the totals", () => {
    const a = plain();
    const rows = forecast(a);
    const m = summarise(rows, a);
    expect(m.years).toHaveLength(3);
    expect(sum(m.years.map((y) => y.revenue)).toFixed(2)).toBe(m.totalRevenue.toFixed(2));
    expect(m.years[2].closingCash.toFixed(2)).toBe(m.endingCash.toFixed(2));
  });
});

describe("scenarios", () => {
  const base = defaultAssumptions("2027-01-01");
  const end = (a: Assumptions) => summarise(forecast(a), a).endingCash;
  it("conservative < base < optimistic on ending cash", () => {
    const lo = end(applyAdjustments(base, SCENARIO_PRESETS.CONSERVATIVE));
    const hi = end(applyAdjustments(base, SCENARIO_PRESETS.OPTIMISTIC));
    expect(lo.lessThan(end(base))).toBe(true);
    expect(end(base).lessThan(hi)).toBe(true);
  });
  it("adjustments never push occupancy above 100% or rampMonths below zero, and leave rent untouched", () => {
    const a = applyAdjustments({ ...base, steadyOccupancyPct: "95", rampMonths: 1 }, { occupancyPct: 50, adrPct: 0, costPct: 0, rampExtraMonths: -5 });
    expect(Number(a.steadyOccupancyPct)).toBe(100);
    expect(a.rampMonths).toBe(0);
    expect(applyAdjustments(base, SCENARIO_PRESETS.CONSERVATIVE).monthlyRent).toBe(base.monthlyRent);
  });
  it("sensitivity grid: more occupancy and a higher rate never reduce ending cash", () => {
    const g = sensitivityGrid(base, [-20, 0, 20], [-10, 0, 10]);
    expect(g).toHaveLength(9);
    const at = (o: number, p: number) => g.find((c) => c.occupancyDeltaPct === o && c.adrDeltaPct === p)!.endingCash;
    expect(at(20, 0).greaterThan(at(0, 0))).toBe(true);
    expect(at(0, 10).greaterThan(at(0, 0))).toBe(true);
    expect(at(0, 0).toFixed(2)).toBe(end(base).toFixed(2));
  });
});

describe("guard rails", () => {
  it("is deterministic", () => {
    const a = defaultAssumptions("2027-04-01");
    expect(JSON.stringify(forecast(a))).toBe(JSON.stringify(forecast(a)));
  });
  it("rejects nonsense", () => {
    expect(() => forecast(plain({ startMonth: "2027-01-15" }))).toThrow(/1st/);
    expect(() => forecast(plain({ steadyOccupancyPct: "120" }))).toThrow(/0–100/);
    expect(() => forecast(plain({ seasonality: ["1"] }))).toThrow(/12/);
    expect(() => forecast(plain({ oneOffs: [{ month: 99, amount: "1", label: "x" }] }))).toThrow(/outside/);
  });
});
