import { forecast } from "@/domain/forecast/engine";
import { summarise } from "@/domain/forecast/metrics";
import type { Assumptions } from "@/domain/forecast/types";
import { formatINR } from "@/lib/time/format";
import { MONTH_NAMES } from "./fields";

export const monthLabel = (ymd: string) => `${MONTH_NAMES[Number(ymd.slice(5, 7)) - 1]} ${ymd.slice(0, 4)}`;

/** Plain, client-safe summary of one scenario (no Decimals cross to the browser). */
export function evaluate(a: Assumptions) {
  const rows = forecast(a);
  const m = summarise(rows, a);
  const when = (n: number | null) => (n === null ? "Not within forecast" : `Month ${n} (${monthLabel(rows[n - 1].date)})`);
  const inr = (d: Parameters<typeof formatINR>[0]) => formatINR(d, { decimals: 0 });
  return {
    cash: rows.map((r) => r.closingCash.toNumber()),
    lines: {
      "Average occupancy": `${m.avgOccupancyPct.toFixed(1)}%`,
      "Revenue, 36 months": inr(m.totalRevenue),
      "Year 1 EBITDA": inr(m.years[0].ebitda), "Year 2 EBITDA": m.years[1] ? inr(m.years[1].ebitda) : "—", "Year 3 EBITDA": m.years[2] ? inr(m.years[2].ebitda) : "—",
      "Profit break-even": when(m.profitBreakEvenMonth),
      "Cash break-even": when(m.cashBreakEvenMonth),
      "Payback": Number(a.initialInvestment) > 0 ? when(m.paybackMonth) : "No investment set",
      "Lowest cash": `${inr(m.minCash)} (month ${m.minCashMonth})`,
      "Extra capital for reserve": inr(m.fundingNeeded),
      "Cash at end": inr(m.endingCash),
    } as Record<string, string>,
    cashOutMonth: m.cashOutMonth,
    minCashNegative: m.minCash.isNegative(),
    headline: { breakEven: when(m.profitBreakEvenMonth), lowestCash: inr(m.minCash), endingCash: inr(m.endingCash), cashOut: m.cashOutMonth !== null },
  };
}
