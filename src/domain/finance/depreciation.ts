import { D, dec, round2, type Dec, type DecimalInput } from "../money";
import { diffMonths, type YMD } from "../dates";

export interface AssetInput { cost: DecimalInput; salvage?: DecimalInput; usefulLifeMonths: number; inServiceDate: YMD | null }

/** Straight-line monthly charge (unrounded basis: (cost − salvage) / life). */
export function monthlyDepreciation(a: AssetInput): Dec {
  if (a.usefulLifeMonths <= 0) throw new Error("Useful life must be positive");
  const base = dec(a.cost).minus(dec(a.salvage ?? 0));
  if (base.isNegative()) throw new Error("Salvage value exceeds cost");
  return round2(base.dividedBy(a.usefulLifeMonths));
}

/**
 * Accumulated straight-line depreciation at `asOf`. Computed from the total depreciable base ×
 * months/life (rounded once) so rounding never accumulates; fully depreciated assets stop at cost − salvage.
 */
export function accumulatedDepreciation(a: AssetInput, asOf: YMD): Dec {
  if (!a.inServiceDate || asOf < a.inServiceDate) return new D(0);
  const months = Math.min(Math.max(diffMonths(a.inServiceDate, asOf), 0), a.usefulLifeMonths);
  const base = dec(a.cost).minus(dec(a.salvage ?? 0));
  return round2(base.times(months).dividedBy(a.usefulLifeMonths));
}

export function netBookValue(a: AssetInput, asOf: YMD): Dec {
  return dec(a.cost).minus(accumulatedDepreciation(a, asOf));
}
