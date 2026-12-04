import { dec, round2, type Dec, type DecimalInput } from "../money";
import { addDays, addMonths, daysInMonth, diffMonths, type YMD } from "../dates";
import type { RentFrequency } from "@prisma/client";

export interface LeaseTerms {
  monthlyRent: DecimalInput;
  rentFrequency: RentFrequency;
  rentDueDay: number;
  commencementDate: YMD;
  expiryDate: YMD;
  lockInMonths: number;
  noticePeriodMonths: number;
  escalationPct: DecimalInput;
  escalationEveryMonths: number;
}

const STEP: Record<RentFrequency, number> = { MONTHLY: 1, QUARTERLY: 3, HALF_YEARLY: 6, YEARLY: 12 };
export const stepMonths = (f: RentFrequency) => STEP[f];

/** Escalation dates strictly inside the term: commencement + k × escalationEveryMonths. Empty if no escalation is configured. */
export function escalationDates(l: LeaseTerms): YMD[] {
  const pct = dec(l.escalationPct);
  if (pct.isZero() || l.escalationEveryMonths <= 0) return [];
  const out: YMD[] = [];
  for (let k = 1; ; k++) {
    const d = addMonths(l.commencementDate, k * l.escalationEveryMonths);
    if (d >= l.expiryDate) break;
    out.push(d);
  }
  return out;
}

/** Monthly rent in force on `date`, compounding the escalation at each escalation date. */
export function monthlyRentAt(l: LeaseTerms, date: YMD): Dec {
  if (l.escalationEveryMonths <= 0 || dec(l.escalationPct).isZero()) return round2(l.monthlyRent);
  const steps = Math.max(0, Math.floor(diffMonths(l.commencementDate, date) / l.escalationEveryMonths));
  return round2(dec(l.monthlyRent).times(dec(1).plus(dec(l.escalationPct).dividedBy(100)).pow(steps)));
}

export interface RentDue { dueDate: YMD; amount: Dec; periodMonths: number }

/** Rent due dates (inclusive window). The first period is the commencement month; a due date earlier than commencement is skipped. */
export function rentDueDates(l: LeaseTerms, from: YMD, to: YMD): RentDue[] {
  const step = STEP[l.rentFrequency];
  const [cy, cm] = l.commencementDate.split("-").map(Number);
  const out: RentDue[] = [];
  for (let p = 0; p < 1200; p++) {
    const first = addMonths(`${String(cy).padStart(4, "0")}-${String(cm).padStart(2, "0")}-01`, p * step);
    const [y, m] = first.split("-").map(Number);
    const day = Math.min(l.rentDueDay, daysInMonth(y, m));
    const due = `${first.slice(0, 8)}${String(day).padStart(2, "0")}`;
    if (due > l.expiryDate) break;
    if (due < l.commencementDate || due < from) continue;
    if (due > to) break;
    out.push({ dueDate: due, periodMonths: step, amount: round2(monthlyRentAt(l, due < l.commencementDate ? l.commencementDate : due).times(step)) });
  }
  return out;
}

export const noticeDeadline = (l: LeaseTerms): YMD => addMonths(l.expiryDate, -l.noticePeriodMonths);
export const lockInEnd = (l: LeaseTerms): YMD => addMonths(l.commencementDate, l.lockInMonths);

/**
 * Total rent over the term (all months, with escalation) — for the investment case, not a payment schedule.
 */
export function totalRentOverTerm(l: LeaseTerms): Dec {
  // Expiry is the last day of the term (31 Mar 2027 ends a 12-month lease from 1 Apr 2026), so count through the end of that day.
  const months = Math.max(0, diffMonths(l.commencementDate, addDays(l.expiryDate, 1)));
  let total = dec(0);
  for (let i = 0; i < months; i++) total = total.plus(monthlyRentAt(l, addMonths(l.commencementDate, i)));
  return round2(total);
}
