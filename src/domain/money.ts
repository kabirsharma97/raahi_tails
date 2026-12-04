/**
 * Money primitives. All financial arithmetic goes through decimal.js — never JS numbers.
 * Currency is INR; amounts are rounded to paise (2 dp) using ROUND_HALF_UP, the
 * conventional rounding for Indian invoicing.
 */
import Decimal from "decimal.js";

// Isolated constructor so we never mutate the global Decimal config.
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = Decimal;
export type DecimalInput = Decimal.Value;

export const ZERO = new D(0);

/** Parse user/DB input into a Decimal. Throws on NaN/Infinity/garbage. */
export function dec(v: DecimalInput | null | undefined): Dec {
  if (v === null || v === undefined || v === "") return new D(0);
  const s = typeof v === "string" ? v.replace(/[₹,\s]/g, "") : v;
  const d = new D(s);
  if (!d.isFinite()) throw new Error(`Invalid decimal value: ${String(v)}`);
  return d;
}

/** Round to paise (2 dp). */
export function round2(v: DecimalInput): Dec {
  return dec(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function sum(values: DecimalInput[]): Dec {
  return values.reduce<Dec>((acc, v) => acc.plus(dec(v)), new D(0));
}

/** percent(1000, 18) = 180 — unrounded; round at the call site that owns the rounding rule. */
export function percentOf(amount: DecimalInput, pct: DecimalInput): Dec {
  return dec(amount).times(dec(pct)).dividedBy(100);
}

/** Safe division: returns null instead of Infinity/NaN when the divisor is zero. */
export function safeDiv(n: DecimalInput, d: DecimalInput): Dec | null {
  const den = dec(d);
  return den.isZero() ? null : dec(n).dividedBy(den);
}

/** Canonical string for Prisma Decimal(14,2) columns. */
export function toDb(v: DecimalInput): string {
  return round2(v).toFixed(2);
}

export function isNonNegative(v: DecimalInput): boolean {
  return dec(v).greaterThanOrEqualTo(0);
}
