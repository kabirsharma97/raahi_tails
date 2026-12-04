import { describe, expect, it } from "vitest";
import { daysInWindow, hospitalityMetrics, nightsWithin, profitAndLoss } from "@/domain/reports/metrics";
import { summariseAttendance } from "@/domain/staff/attendance";
import { postSalary } from "@/domain/ledger/posting";
import { SAFETY_ITEMS, SEASONS } from "@/domain/maintenance/safety";

describe("nights within a window", () => {
  it("counts only nights inside the inclusive window; check-out day is not a night", () => {
    expect(nightsWithin("2026-06-01", "2026-06-05", "2026-06-01", "2026-06-30")).toBe(4);
    expect(nightsWithin("2026-05-30", "2026-06-03", "2026-06-01", "2026-06-30")).toBe(2);
    expect(nightsWithin("2026-06-29", "2026-07-03", "2026-06-01", "2026-06-30")).toBe(2);
    expect(nightsWithin("2026-07-01", "2026-07-03", "2026-06-01", "2026-06-30")).toBe(0);
    expect(nightsWithin("2026-05-01", "2026-06-01", "2026-06-01", "2026-06-30")).toBe(0);
    expect(daysInWindow("2026-06-01", "2026-06-30")).toBe(30);
  });
});
describe("occupancy, ADR and RevPAR", () => {
  it("computes the three metrics and RevPAR = ADR × occupancy", () => {
    const m = hospitalityMetrics({ unitCount: 5, days: 30, blockedNights: 10, soldNights: 70, revenue: 140000 });
    expect(m.availableNights).toBe(140);
    expect(m.occupancyPct!.toString()).toBe("50");
    expect(m.adr!.toFixed(2)).toBe("2000.00");
    expect(m.revPar!.toFixed(2)).toBe("1000.00");
  });
  it("returns null, not zero or infinity, when there is nothing to divide by", () => {
    const m = hospitalityMetrics({ unitCount: 0, days: 30, blockedNights: 0, soldNights: 0, revenue: 0 });
    expect([m.occupancyPct, m.adr, m.revPar]).toEqual([null, null, null]);
    expect(hospitalityMetrics({ unitCount: 2, days: 10, blockedNights: 100, soldNights: 0, revenue: 0 }).availableNights).toBe(0);
  });
});
describe("profit and loss", () => {
  const rows = [
    { code: "4000", name: "Accommodation", type: "INCOME" as const, amount: 100000 }, { code: "4100", name: "Café", type: "INCOME" as const, amount: 50000 },
    { code: "5500", name: "COGS", type: "EXPENSE" as const, amount: 15000 }, { code: "5100", name: "Rent", type: "EXPENSE" as const, amount: 30000 },
    { code: "5600", name: "Salaries", type: "EXPENSE" as const, amount: 40000 }, { code: "5200", name: "Interest", type: "EXPENSE" as const, amount: 5000 },
    { code: "1000", name: "Cash", type: "ASSET" as const, amount: 999 }, { code: "5400", name: "Utilities", type: "EXPENSE" as const, amount: 0 },
  ];
  it("separates cost of sales, operating costs and finance costs", () => {
    const p = profitAndLoss(rows);
    expect(p.totalRevenue.toString()).toBe("150000");
    expect(p.grossProfit.toString()).toBe("135000");
    expect(p.grossMarginPct!.toString()).toBe("90");
    expect(p.totalOperating.toString()).toBe("70000");
    expect(p.operatingProfit.toString()).toBe("65000");
    expect(p.netProfit.toString()).toBe("60000");
    expect(p.operating.map((l) => l.code)).toEqual(["5100", "5600"]); // zero lines and balance-sheet accounts omitted
  });
  it("handles no revenue", () => { expect(profitAndLoss([]).grossMarginPct).toBeNull(); });
});
describe("attendance, salary and checklists", () => {
  it("counts half days as 0.5 and keeps leave separate", () => {
    const s = summariseAttendance(["PRESENT", "PRESENT", "HALF_DAY", "ABSENT", "LEAVE"]);
    expect(s).toMatchObject({ present: 2, halfDay: 1, absent: 1, leave: 1, daysWorked: 2.5, marked: 5 });
  });
  it("posts salary as an expense paid from an account", () => {
    expect(postSalary({ amount: 15000, paymentAccountCode: "1010" }).map((l) => l.accountCode)).toEqual(["5600", "1010"]);
  });
  it("every season has items with unique keys", () => {
    for (const s of SEASONS) { const k = SAFETY_ITEMS[s.value].map((i) => i.key); expect(k.length).toBeGreaterThan(4); expect(new Set(k).size).toBe(k.length); }
  });
});
