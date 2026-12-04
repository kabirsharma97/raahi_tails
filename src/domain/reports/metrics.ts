/**
 * Hospitality metrics and profit & loss structure (definitions in docs/METRICS.md). Pure.
 *
 *  occupancy = sold unit-nights ÷ available unit-nights      (available excludes nights a unit is blocked)
 *  ADR       = room revenue (before GST) ÷ sold unit-nights
 *  RevPAR    = room revenue (before GST) ÷ available unit-nights   (= ADR × occupancy)
 */
import { dec, round2, safeDiv, sum, type Dec, type DecimalInput } from "../money";
import { addDays } from "../dates";

/** Nights of a half-open stay [start, end) that fall inside the inclusive window [from, to]. */
export function nightsWithin(start: string, end: string, from: string, to: string): number {
  const lo = start > from ? start : from;
  const hiExclusive = end < addDays(to, 1) ? end : addDays(to, 1);
  if (hiExclusive <= lo) return 0;
  return Math.round((Date.parse(`${hiExclusive}T00:00:00Z`) - Date.parse(`${lo}T00:00:00Z`)) / 86_400_000);
}
export const daysInWindow = (from: string, to: string) => nightsWithin(from, addDays(to, 1), from, to);

export interface HospitalityMetrics { occupancyPct: Dec | null; adr: Dec | null; revPar: Dec | null; soldNights: number; availableNights: number; revenue: Dec }
export function hospitalityMetrics(i: { unitCount: number; days: number; blockedNights: number; soldNights: number; revenue: DecimalInput }): HospitalityMetrics {
  const available = Math.max(0, i.unitCount * i.days - i.blockedNights);
  const revenue = round2(i.revenue);
  return {
    soldNights: i.soldNights, availableNights: available, revenue,
    occupancyPct: available === 0 ? null : dec(i.soldNights).dividedBy(available).times(100).toDecimalPlaces(1),
    adr: i.soldNights === 0 ? null : round2(revenue.dividedBy(i.soldNights)),
    revPar: available === 0 ? null : round2(revenue.dividedBy(available)),
  };
}

export interface BalanceRow { code: string; name: string; type: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE"; /** net movement on the account's normal side */ amount: DecimalInput }
export interface PnlLine { code: string; name: string; amount: Dec }
export interface Pnl {
  revenue: PnlLine[]; costOfSales: PnlLine[]; operating: PnlLine[]; other: PnlLine[];
  totalRevenue: Dec; totalCostOfSales: Dec; grossProfit: Dec; grossMarginPct: Dec | null; totalOperating: Dec; operatingProfit: Dec; totalOther: Dec; netProfit: Dec;
}
const COST_OF_SALES = new Set(["5500", "5510", "5520"]);
const OTHER = new Set(["5000", "5200", "5300"]); // pre-opening, finance cost, depreciation: below operating profit

export function profitAndLoss(rows: BalanceRow[]): Pnl {
  const line = (r: BalanceRow): PnlLine => ({ code: r.code, name: r.name, amount: round2(r.amount) });
  const nz = (l: PnlLine) => !l.amount.isZero();
  const rev = rows.filter((r) => r.type === "INCOME").map(line).filter(nz);
  const exp = rows.filter((r) => r.type === "EXPENSE").map(line).filter(nz);
  const costOfSales = exp.filter((l) => COST_OF_SALES.has(l.code)), other = exp.filter((l) => OTHER.has(l.code)), operating = exp.filter((l) => !COST_OF_SALES.has(l.code) && !OTHER.has(l.code));
  const tot = (ls: PnlLine[]) => sum(ls.map((l) => l.amount));
  const totalRevenue = tot(rev), totalCostOfSales = tot(costOfSales), grossProfit = totalRevenue.minus(totalCostOfSales), totalOperating = tot(operating), totalOther = tot(other);
  const margin = safeDiv(grossProfit, totalRevenue);
  return { revenue: rev, costOfSales, operating, other, totalRevenue, totalCostOfSales, grossProfit, grossMarginPct: margin ? margin.times(100).toDecimalPlaces(1) : null, totalOperating, operatingProfit: grossProfit.minus(totalOperating), totalOther, netProfit: grossProfit.minus(totalOperating).minus(totalOther) };
}
