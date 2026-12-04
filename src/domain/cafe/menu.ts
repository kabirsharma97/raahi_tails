/**
 * Menu costing and menu engineering (documented in docs/METRICS.md).
 *
 *  recipe cost      = Σ ingredient qty × current unit cost   (excl. recoverable GST)
 *  food cost %      = recipe cost ÷ net selling price (price excl. GST) × 100
 *  contribution     = net selling price − recipe cost
 *  menu engineering (Kasavana–Smith): popularity "high" when an item's share of units sold ≥ 70% × (1 ÷ items sold);
 *                    margin "high" when its contribution ≥ the sales-weighted average contribution.
 *                    STAR high/high · PLOWHORSE high pop/low margin · PUZZLE low pop/high margin · DOG low/low.
 */
import { dec, round2, safeDiv, sum, type Dec, type DecimalInput } from "../money";

export function recipeCost(lines: { quantity: DecimalInput; unitCost: DecimalInput }[]): Dec {
  return round2(sum(lines.map((l) => dec(l.quantity).times(dec(l.unitCost)))));
}
/** null when there's no price. */
export function foodCostPct(cost: DecimalInput, netPrice: DecimalInput): Dec | null {
  const r = safeDiv(cost, netPrice);
  return r === null ? null : r.times(100).toDecimalPlaces(1);
}
export const contribution = (netPrice: DecimalInput, cost: DecimalInput): Dec => round2(dec(netPrice).minus(dec(cost)));

export type MenuClass = "STAR" | "PLOWHORSE" | "PUZZLE" | "DOG";
export interface EngineeringRow { id: string; name: string; unitsSold: number; contribution: Dec }
export interface EngineeringResult extends EngineeringRow { share: Dec; klass: MenuClass; highPopularity: boolean; highMargin: boolean }

export function menuEngineering(rows: EngineeringRow[]): { items: EngineeringResult[]; popularityCutoff: Dec; avgContribution: Dec } | null {
  const sold = rows.filter((r) => r.unitsSold > 0);
  const totalUnits = sold.reduce((s, r) => s + r.unitsSold, 0);
  if (sold.length < 2 || totalUnits === 0) return null; // classification is meaningless on fewer than two sold items
  const cutoff = dec(0.7).dividedBy(sold.length);
  const avg = sum(sold.map((r) => r.contribution.times(r.unitsSold))).dividedBy(totalUnits);
  const items = sold.map((r) => {
    const share = dec(r.unitsSold).dividedBy(totalUnits);
    const highPopularity = share.greaterThanOrEqualTo(cutoff), highMargin = r.contribution.greaterThanOrEqualTo(avg);
    const klass: MenuClass = highPopularity ? (highMargin ? "STAR" : "PLOWHORSE") : highMargin ? "PUZZLE" : "DOG";
    return { ...r, share, klass, highPopularity, highMargin };
  });
  return { items, popularityCutoff: cutoff, avgContribution: avg };
}
