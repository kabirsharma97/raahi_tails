import { dec, type Dec, type DecimalInput } from "../money";

/** Cash needed before opening the doors on this property: deposit + brokerage + advance rent. Excludes fit-out. */
export function upfrontLeaseCash(p: { securityDeposit?: DecimalInput | null; brokerage?: DecimalInput | null; advanceRentMonths?: DecimalInput | null; askingMonthlyRent?: DecimalInput | null }): Dec {
  return dec(p.securityDeposit ?? 0).plus(dec(p.brokerage ?? 0)).plus(dec(p.advanceRentMonths ?? 0).times(dec(p.askingMonthlyRent ?? 0)));
}

/** Which direction is "better" for highlighting in the side-by-side view. */
export type Better = "low" | "high" | null;

/** Index of the best value (ties → all best). Ignores null/undefined. */
export function bestIndexes(values: (DecimalInput | null | undefined)[], better: Better): number[] {
  if (!better) return [];
  const nums = values.map((v) => (v === null || v === undefined || v === "" ? null : dec(v)));
  const present = nums.filter((n): n is Dec => n !== null);
  if (present.length < 2) return [];
  const target = present.reduce((a, b) => (better === "low" ? (b.lessThan(a) ? b : a) : b.greaterThan(a) ? b : a));
  return nums.flatMap((n, i) => (n !== null && n.equals(target) ? [i] : []));
}
