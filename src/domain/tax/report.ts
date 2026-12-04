/**
 * GST period report: output tax (collected on sales), input tax (paid on purchases), and the net position.
 * Pure aggregation over rows the services collect from their source records. Not a return filing and not tax advice:
 * eligibility of input credit is the user's determination (`itcEligible`), and rates come from the user's settings.
 */
import { ZERO, dec, round2, sum, type Dec, type DecimalInput } from "../money";
import { netGstPosition, type NetGst } from "./gst";

export type GstSource = "ACCOMMODATION" | "CAFE" | "SETUP_EXPENSE" | "OPERATING_EXPENSE" | "STOCK_PURCHASE";
export interface GstRow {
  source: GstSource; direction: "OUTPUT" | "INPUT"; date: string; ref: string;
  treatment: string; ratePercent: DecimalInput; taxable: DecimalInput; cgst: DecimalInput; sgst: DecimalInput; igst: DecimalInput; totalTax: DecimalInput;
  /** INPUT only: whether the user claims the credit. */
  itcEligible?: boolean;
}
export interface GstGroup { key: string; label: string; treatment: string; ratePercent: Dec; taxable: Dec; cgst: Dec; sgst: Dec; igst: Dec; totalTax: Dec; count: number }
export interface GstReport { output: GstGroup[]; inputEligible: GstGroup[]; inputIneligible: GstGroup[]; outputTax: Dec; eligibleInputTax: Dec; ineligibleInputTax: Dec; net: NetGst; bySource: Record<string, { output: Dec; input: Dec }> }

const label = (treatment: string, rate: Dec) => (treatment === "TAXABLE" ? `${rate.toFixed()}% taxable` : treatment === "EXEMPT" ? "Exempt" : treatment === "NIL_RATED" ? "Nil-rated" : treatment === "ZERO_RATED" ? "Zero-rated" : "Not under GST");

function group(rows: GstRow[]): GstGroup[] {
  const m = new Map<string, GstGroup>();
  for (const r of rows) {
    const rate = dec(r.ratePercent), key = `${r.treatment}|${rate.toFixed()}`;
    const g = m.get(key) ?? { key, label: label(r.treatment, rate), treatment: r.treatment, ratePercent: rate, taxable: ZERO, cgst: ZERO, sgst: ZERO, igst: ZERO, totalTax: ZERO, count: 0 };
    g.taxable = g.taxable.plus(dec(r.taxable)); g.cgst = g.cgst.plus(dec(r.cgst)); g.sgst = g.sgst.plus(dec(r.sgst)); g.igst = g.igst.plus(dec(r.igst)); g.totalTax = g.totalTax.plus(dec(r.totalTax)); g.count += 1;
    m.set(key, g);
  }
  return [...m.values()].sort((a, b) => b.ratePercent.comparedTo(a.ratePercent) || a.treatment.localeCompare(b.treatment));
}

export function buildGstReport(rows: GstRow[], openingCredit: DecimalInput = 0): GstReport {
  const out = rows.filter((r) => r.direction === "OUTPUT");
  const inp = rows.filter((r) => r.direction === "INPUT");
  const eligible = inp.filter((r) => r.itcEligible && !dec(r.totalTax).isZero());
  const ineligible = inp.filter((r) => !(r.itcEligible && !dec(r.totalTax).isZero()));
  const outputTax = round2(sum(out.map((r) => r.totalTax))), eligibleInputTax = round2(sum(eligible.map((r) => r.totalTax)));
  const bySource: GstReport["bySource"] = {};
  for (const r of rows) {
    const b = (bySource[r.source] ??= { output: ZERO, input: ZERO });
    if (r.direction === "OUTPUT") b.output = b.output.plus(dec(r.totalTax)); else if (r.itcEligible) b.input = b.input.plus(dec(r.totalTax));
  }
  return { output: group(out), inputEligible: group(eligible), inputIneligible: group(ineligible), outputTax, eligibleInputTax, ineligibleInputTax: round2(sum(ineligible.map((r) => r.totalTax))), net: netGstPosition(outputTax, eligibleInputTax, openingCredit), bySource };
}
