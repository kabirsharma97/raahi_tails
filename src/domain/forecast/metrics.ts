import { ZERO, dec, sum, type Dec } from "../money";
import type { Assumptions, Metrics, MonthRow, YearSummary } from "./types";

/** First 1-based index i such that pred holds for every row from i to the end. */
function sustainedFrom(rows: MonthRow[], pred: (r: MonthRow) => boolean): number | null {
  let start: number | null = null;
  for (const r of rows) { if (pred(r)) { if (start === null) start = r.index; } else start = null; }
  return start;
}

export function summarise(rows: MonthRow[], a: Assumptions): Metrics {
  if (!rows.length) throw new Error("No forecast rows");
  const reserve = dec(a.minCashReserve);
  const closing = rows.map((r) => r.closingCash);
  let minCash = closing[0], minCashMonth = 1;
  for (const r of rows) if (r.closingCash.lessThan(minCash)) { minCash = r.closingCash; minCashMonth = r.index; }

  let cumulative = ZERO, payback: number | null = null;
  const invest = dec(a.initialInvestment);
  for (const r of rows) {
    cumulative = cumulative.plus(r.ebitda).minus(r.oneOff);
    if (payback === null && invest.greaterThan(0) && cumulative.greaterThanOrEqualTo(invest)) payback = r.index;
  }

  const years: YearSummary[] = [];
  for (let i = 0; i < rows.length; i += 12) {
    const ys = rows.slice(i, i + 12);
    years.push({
      year: i / 12 + 1, revenue: sum(ys.map((r) => r.revenue)), ebitda: sum(ys.map((r) => r.ebitda)), netProfit: sum(ys.map((r) => r.netProfit)),
      netCashFlow: sum(ys.map((r) => r.netCashFlow)), avgOccupancyPct: sum(ys.map((r) => r.occupancyPct)).dividedBy(ys.length).toDecimalPlaces(2), closingCash: ys[ys.length - 1].closingCash,
    });
  }
  const shortfall: Dec = reserve.minus(minCash);
  return {
    totalRevenue: sum(rows.map((r) => r.revenue)),
    avgOccupancyPct: sum(rows.map((r) => r.occupancyPct)).dividedBy(rows.length).toDecimalPlaces(2),
    profitBreakEvenMonth: sustainedFrom(rows, (r) => r.netProfit.greaterThanOrEqualTo(0)),
    cashBreakEvenMonth: sustainedFrom(rows, (r) => r.netCashFlow.greaterThanOrEqualTo(0)),
    firstProfitableMonth: rows.find((r) => r.netProfit.greaterThanOrEqualTo(0))?.index ?? null,
    paybackMonth: payback,
    minCash, minCashMonth,
    cashOutMonth: rows.find((r) => r.closingCash.isNegative())?.index ?? null,
    monthsBelowReserve: rows.filter((r) => r.closingCash.lessThan(reserve)).length,
    fundingNeeded: shortfall.greaterThan(0) ? shortfall : ZERO,
    endingCash: closing[closing.length - 1],
    years,
  };
}
