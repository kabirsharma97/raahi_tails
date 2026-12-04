/**
 * GST calculation (India). Pure functions; no DB access.
 *
 * Design rules
 *  - Rates are CONFIGURABLE per item/category (percent, e.g. "5", "18"). Nothing here assumes a
 *    particular rate for any hospitality service — slab/threshold rules are passed in as data.
 *  - Tax is rounded to paise PER LINE (ROUND_HALF_UP); invoice totals are the sum of rounded lines.
 *  - Intra-state supply: tax splits into CGST + SGST (equal halves; any odd paisa goes to SGST so
 *    CGST + SGST === total tax exactly). Inter-state: IGST.
 *  - This module computes arithmetic only. It does not decide what is taxable — that is user
 *    configuration, and is not tax advice.
 */
import { D, dec, round2, sum, type Dec, type DecimalInput } from "../money";

export type SupplyType = "INTRA_STATE" | "INTER_STATE";
/** How the entered price relates to tax. */
export type PriceBasis = "EXCLUSIVE" | "INCLUSIVE";
/** Reporting treatment. Anything other than TAXABLE carries 0% tax but is reported distinctly. */
export type TaxTreatment = "TAXABLE" | "EXEMPT" | "NIL_RATED" | "ZERO_RATED" | "NON_GST";

export interface GstInput {
  /** Price as entered, per `basis`. */
  amount: DecimalInput;
  /** Percent, e.g. 18 for 18%. Ignored (treated as 0) unless treatment is TAXABLE. */
  ratePercent: DecimalInput;
  basis: PriceBasis;
  supply: SupplyType;
  treatment?: TaxTreatment;
}

export interface GstResult {
  treatment: TaxTreatment;
  ratePercent: Dec;
  taxable: Dec; // value on which tax is levied
  cgst: Dec;
  sgst: Dec;
  igst: Dec;
  totalTax: Dec;
  gross: Dec; // taxable + totalTax
}

export function assertValidRate(rate: DecimalInput): Dec {
  const r = dec(rate);
  if (r.isNegative() || r.greaterThan(100)) throw new Error(`GST rate out of range: ${r.toString()}`);
  return r;
}

export function calculateGst(input: GstInput): GstResult {
  const treatment = input.treatment ?? "TAXABLE";
  const amount = dec(input.amount);
  if (amount.isNegative()) throw new Error("Amount cannot be negative; record refunds as reversals");
  const rate = treatment === "TAXABLE" ? assertValidRate(input.ratePercent) : new D(0);

  let taxable: Dec;
  let totalTax: Dec;
  if (input.basis === "INCLUSIVE") {
    // gross = taxable * (1 + r/100)  =>  taxable = gross / (1 + r/100)
    taxable = round2(amount.dividedBy(new D(1).plus(rate.dividedBy(100))));
    totalTax = round2(amount.minus(taxable));
    // Re-derive so taxable + tax === entered gross exactly.
    taxable = round2(amount.minus(totalTax));
  } else {
    taxable = round2(amount);
    totalTax = round2(taxable.times(rate).dividedBy(100));
  }

  let cgst = new D(0);
  let sgst = new D(0);
  let igst = new D(0);
  if (input.supply === "INTER_STATE") {
    igst = totalTax;
  } else {
    cgst = round2(totalTax.dividedBy(2));
    sgst = totalTax.minus(cgst);
  }
  return { treatment, ratePercent: rate, taxable, cgst, sgst, igst, totalTax, gross: taxable.plus(totalTax) };
}

/** Slab rule: highest `upTo` bound is Infinity/null for "no upper limit". */
export interface RateSlab {
  /** Applies when unit price <= upTo (inclusive). null = no upper bound. */
  upTo: DecimalInput | null;
  ratePercent: DecimalInput;
}

/**
 * Pick the rate for a tariff-based service (e.g. room rent where the rate depends on the
 * per-night tariff). Slabs are user-configured data; this only evaluates them.
 */
export function rateFromSlabs(unitPrice: DecimalInput, slabs: RateSlab[]): Dec {
  if (slabs.length === 0) throw new Error("No slabs configured");
  const price = dec(unitPrice);
  const sorted = [...slabs].sort((a, b) => {
    if (a.upTo === null) return 1;
    if (b.upTo === null) return -1;
    return dec(a.upTo).comparedTo(dec(b.upTo));
  });
  for (const s of sorted) {
    if (s.upTo === null || price.lessThanOrEqualTo(dec(s.upTo))) return assertValidRate(s.ratePercent);
  }
  throw new Error("No slab covers this price; add an open-ended (upTo: null) slab");
}

export interface GstSummary {
  taxable: Dec;
  cgst: Dec;
  sgst: Dec;
  igst: Dec;
  totalTax: Dec;
  gross: Dec;
}

export function summariseGst(results: GstResult[]): GstSummary {
  return {
    taxable: sum(results.map((r) => r.taxable)),
    cgst: sum(results.map((r) => r.cgst)),
    sgst: sum(results.map((r) => r.sgst)),
    igst: sum(results.map((r) => r.igst)),
    totalTax: sum(results.map((r) => r.totalTax)),
    gross: sum(results.map((r) => r.gross)),
  };
}

export interface NetGst {
  outputTax: Dec;
  inputTaxCredit: Dec;
  /** > 0: payable to government. */
  netPayable: Dec;
  /** > 0: unutilised credit that may carry forward (subject to law — user must confirm eligibility). */
  creditCarriedForward: Dec;
}

/**
 * Net position for a period = output tax − input tax credit.
 * `eligibleInput` must already exclude blocked/ineligible credits (item-level flag in later modules).
 */
export function netGstPosition(outputTax: DecimalInput, eligibleInput: DecimalInput, openingCredit: DecimalInput = 0): NetGst {
  const out = round2(outputTax);
  const itc = round2(dec(eligibleInput).plus(dec(openingCredit)));
  const net = out.minus(itc);
  return {
    outputTax: out,
    inputTaxCredit: itc,
    netPayable: net.isPositive() ? net : new D(0),
    creditCarriedForward: net.isNegative() ? net.abs() : new D(0),
  };
}
