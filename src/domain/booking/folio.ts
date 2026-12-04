import { ZERO, dec, sum, type Dec, type DecimalInput } from "../money";

export interface FolioPayment { kind: "RECEIPT" | "REFUND"; appliedTo: "ADVANCE" | "RECEIVABLE"; amount: DecimalInput }
export interface FolioInput {
  /** Charges while the booking is still open (sum of active stays, GST-inclusive). */
  openGross: DecimalInput;
  /** Set once the booking is finalised: an invoice at check-out, or a retained cancellation / no-show fee. */
  finalised?: { amount: DecimalInput; advanceApplied: DecimalInput } | null;
  /** Non-voided payments only. */
  payments: FolioPayment[];
}
export type PaymentStatus = "NO_CHARGES" | "UNPAID" | "PARTIAL" | "PAID";

export interface Folio {
  amount: Dec;            // what the guest owes in total (open charges, or the final amount)
  advanceHeld: Dec;       // advances received − refunded (liability to the guest)
  advanceApplied: Dec;    // advance consumed by the final invoice / fee
  settledLater: Dec;      // receipts after finalisation, against the receivable
  balanceDue: Dec;        // still to collect
  refundable: Dec;        // credit that may be returned to the guest
  paymentStatus: PaymentStatus;
  finalised: boolean;
}

/**
 * Guest folio. Advances are held as a liability until check-out; check-out recognises revenue and consumes the advance
 * (up to the invoice), leaving either a receivable (balance due) or a refundable credit.
 */
export function summariseFolio(i: FolioInput): Folio {
  const advIn = sum(i.payments.filter((p) => p.kind === "RECEIPT" && p.appliedTo === "ADVANCE").map((p) => p.amount));
  const advOut = sum(i.payments.filter((p) => p.kind === "REFUND").map((p) => p.amount));
  const advanceHeldNet = advIn.minus(advOut);
  const settledLater = sum(i.payments.filter((p) => p.kind === "RECEIPT" && p.appliedTo === "RECEIVABLE").map((p) => p.amount));

  const fin = i.finalised;
  const amount = fin ? dec(fin.amount) : dec(i.openGross);
  const applied = fin ? dec(fin.advanceApplied) : ZERO;
  const balanceDue = fin ? amount.minus(applied).minus(settledLater) : Dec0(amount.minus(advanceHeldNet));
  const refundable = fin ? advanceHeldNet.minus(applied) : advanceHeldNet;

  let paymentStatus: PaymentStatus;
  if (amount.isZero()) paymentStatus = "NO_CHARGES";
  else if (balanceDue.lessThanOrEqualTo(0)) paymentStatus = "PAID";
  else if (balanceDue.lessThan(amount)) paymentStatus = "PARTIAL";
  else paymentStatus = "UNPAID";
  return { amount, advanceHeld: advanceHeldNet, advanceApplied: applied, settledLater, balanceDue: Dec0(balanceDue), refundable: Dec0(refundable), paymentStatus, finalised: !!fin };
}
const Dec0 = (d: Dec): Dec => (d.isNegative() ? ZERO : d);
