import { D, dec, type Dec } from "../money";
import { forecast } from "./engine";
import { summarise } from "./metrics";
import type { Assumptions, Metrics } from "./types";

const SEASON_FLAT = Array.from({ length: 12 }, () => "1");

/**
 * Illustrative starting point so the simulator opens with something to edit. These are PLACEHOLDERS,
 * not benchmarks for any location: replace each with your own estimate or quote.
 */
export function defaultAssumptions(startMonth: string): Assumptions {
  return {
    startMonth, months: 36,
    rooms: 8, steadyOccupancyPct: "55", seasonality: [...SEASON_FLAT], rampMonths: 9, rampStartPct: "30", adr: "2500", adrGrowthPct: "5",
    cafeSpendPerOccupiedNight: "400", cafeWalkInMonthly: "30000", otherRevenueMonthly: "0", otaSharePct: "40", otaCommissionPct: "15",
    cafeCogsPct: "35", variableCostPerOccupiedNight: "150", maintenancePctOfRoomRevenue: "3",
    monthlyRent: "60000", rentEscalationPct: "5", rentEscalationEveryMonths: 12, rentFreeMonths: 0,
    staffMonthly: "90000", staffRaisePct: "6", utilitiesMonthly: "20000", marketingMonthly: "10000", otherFixedMonthly: "10000", costInflationPct: "5",
    openingCash: "0", minCashReserve: "0", initialInvestment: "0", monthlyDepreciation: "0", depreciationMonths: 0,
    loanPrincipal: "0", loanRatePct: "0", loanTenureMonths: 0, loanFirstEmiMonth: 1, ownerDrawMonthly: "0", ownerDrawFromMonth: 1, oneOffs: [],
  };
}

/** Relative changes applied to a base case to derive a scenario (percent points; +10 = 10% more). */
export interface Adjustments {
  occupancyPct: number;      // relative change to steady occupancy
  adrPct: number;            // relative change to ADR
  costPct: number;           // relative change to staff, utilities, marketing, other fixed, per-night costs (rent is contractual and untouched)
  rampExtraMonths: number;   // slower (+) or faster (−) ramp-up
}
export const SCENARIO_PRESETS: Record<"CONSERVATIVE" | "OPTIMISTIC", Adjustments> = {
  CONSERVATIVE: { occupancyPct: -25, adrPct: -10, costPct: 10, rampExtraMonths: 3 },
  OPTIMISTIC: { occupancyPct: 15, adrPct: 8, costPct: -5, rampExtraMonths: -2 },
};

const scale = (v: string, relPct: number): string => dec(v).times(D(100).plus(relPct)).dividedBy(100).toDecimalPlaces(2).toFixed(2);

export function applyAdjustments(base: Assumptions, adj: Adjustments): Assumptions {
  const occ = D.min(dec(base.steadyOccupancyPct).times(D(100).plus(adj.occupancyPct)).dividedBy(100), D(100));
  return {
    ...base,
    steadyOccupancyPct: occ.toDecimalPlaces(2).toFixed(2),
    adr: scale(base.adr, adj.adrPct),
    staffMonthly: scale(base.staffMonthly, adj.costPct), utilitiesMonthly: scale(base.utilitiesMonthly, adj.costPct),
    marketingMonthly: scale(base.marketingMonthly, adj.costPct), otherFixedMonthly: scale(base.otherFixedMonthly, adj.costPct),
    variableCostPerOccupiedNight: scale(base.variableCostPerOccupiedNight, adj.costPct),
    rampMonths: Math.max(0, base.rampMonths + adj.rampExtraMonths),
  };
}

export interface GridCell { occupancyDeltaPct: number; adrDeltaPct: number; minCash: Dec; endingCash: Dec; profitBreakEvenMonth: number | null }

/** What-if grid over occupancy × ADR changes (relative %). Each cell is a full re-forecast. */
export function sensitivityGrid(base: Assumptions, occDeltas: number[], adrDeltas: number[]): GridCell[] {
  const out: GridCell[] = [];
  for (const o of occDeltas) for (const p of adrDeltas) {
    const m: Metrics = summarise(forecast(applyAdjustments(base, { occupancyPct: o, adrPct: p, costPct: 0, rampExtraMonths: 0 })), base);
    out.push({ occupancyDeltaPct: o, adrDeltaPct: p, minCash: m.minCash, endingCash: m.endingCash, profitBreakEvenMonth: m.profitBreakEvenMonth });
  }
  return out;
}
