import { dec, type Dec, type DecimalInput } from "../money";
import { diffDays, isYMD, type YMD } from "../dates";
import { calculateGst, type GstResult, type PriceBasis, type SupplyType, type TaxTreatment } from "../tax/gst";

/** A stay occupies [startDate, endDate): the check-out day is free for the next guest. */
export function nightsBetween(startDate: YMD, endDate: YMD): number {
  if (!isYMD(startDate) || !isYMD(endDate)) throw new Error("Invalid stay dates");
  const n = diffDays(startDate, endDate);
  if (n < 1) throw new Error("Check-out must be after check-in");
  return n;
}

export interface StayPricingInput {
  startDate: YMD; endDate: YMD;
  ratePerNight: DecimalInput; priceBasis: PriceBasis; supply: SupplyType; ratePercent: DecimalInput; treatment: TaxTreatment;
}
export interface StayPrice extends GstResult { nights: number }

/** Total charge for the stay: nights × nightly rate, with GST computed once on the total (one rounding). */
export function priceStay(i: StayPricingInput): StayPrice {
  const nights = nightsBetween(i.startDate, i.endDate);
  if (dec(i.ratePerNight).isNegative()) throw new Error("Rate cannot be negative");
  const g = calculateGst({ amount: dec(i.ratePerNight).times(nights), ratePercent: i.ratePercent, basis: i.priceBasis, supply: i.supply, treatment: i.treatment });
  return { ...g, nights };
}

/** Do two half-open date ranges overlap? Back-to-back (checkout day = next check-in) does not. */
export function rangesOverlap(a: { startDate: YMD; endDate: YMD }, b: { startDate: YMD; endDate: YMD }): boolean {
  return a.startDate < b.endDate && b.startDate < a.endDate;
}
export type { Dec };
