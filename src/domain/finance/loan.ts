import { D, dec, round2, type Dec, type DecimalInput } from "../money";

/** Equated monthly instalment: P·r·(1+r)^n / ((1+r)^n − 1), r = annual%/12/100. Zero-rate loans split evenly. */
export function emi(principal: DecimalInput, annualPct: DecimalInput, months: number): Dec {
  if (!Number.isInteger(months) || months <= 0) throw new Error("Tenure must be a positive whole number of months");
  const p = dec(principal);
  if (p.isNegative()) throw new Error("Principal cannot be negative");
  const r = dec(annualPct).dividedBy(1200);
  if (r.isNegative()) throw new Error("Interest rate cannot be negative");
  if (r.isZero()) return round2(p.dividedBy(months));
  const f = r.plus(1).pow(months);
  return round2(p.times(r).times(f).dividedBy(f.minus(1)));
}

export interface ScheduleRow { period: number; opening: Dec; interest: Dec; principal: Dec; payment: Dec; closing: Dec }

/** Amortisation schedule. Interest is a FINANCE COST; principal repayment is NOT an expense. Final row clears the balance exactly. */
export function amortisationSchedule(principal: DecimalInput, annualPct: DecimalInput, months: number): ScheduleRow[] {
  const pay = emi(principal, annualPct, months);
  const r = dec(annualPct).dividedBy(1200);
  let bal = round2(principal);
  const rows: ScheduleRow[] = [];
  for (let k = 1; k <= months; k++) {
    const interest = round2(bal.times(r));
    let prin = pay.minus(interest);
    let payment = pay;
    if (k === months || prin.greaterThan(bal)) { prin = bal; payment = prin.plus(interest); }
    const closing = bal.minus(prin);
    rows.push({ period: k, opening: bal, interest, principal: prin, payment, closing });
    bal = closing;
  }
  return rows;
}
export const ZERO_DEC = new D(0);
