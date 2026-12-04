/**
 * Pure reminder generation. Given the current data, returns the reminders that SHOULD exist.
 * The service reconciles these with the database idempotently (dedupeKey), never deleting resolved ones.
 */
import { addDays, addMonths, type YMD } from "../dates";
import { formatINR } from "@/lib/time/format";
import { escalationDates, lockInEnd, noticeDeadline, rentDueDates, type LeaseTerms } from "../lease/schedule";
import { EXPIRY_REMINDER_OFFSETS, INSPECTION_REMINDER_OFFSETS, type ComplianceLike } from "../compliance/status";
import type { ComplianceCategory } from "@prisma/client";

export interface DesiredReminder { dedupeKey: string; type: string; sourceType: string; sourceId: string; title: string; dueDate: YMD; remindOn: YMD }

export const LEASE_EXPIRY_OFFSETS = [90, 60, 30] as const;
export const NOTICE_OFFSETS = [30, 7] as const;
export const ESCALATION_OFFSETS = [30] as const;
export const RENT_OFFSETS = [3] as const;
export const RECURRING_OFFSETS = [7, 1] as const;
/** How far ahead we materialise reminders. */
export const HORIZON_DAYS = 400;

export interface LeaseIn extends LeaseTerms { id: string; status: "DRAFT" | "ACTIVE" | "EXPIRED" | "TERMINATED"; landlordName: string }
export interface ComplianceIn extends ComplianceLike { id: string; name: string; category: ComplianceCategory }
export interface RecurringIn { id: string; title: string; nextDueDate: YMD; active: boolean }

function offsets(base: { sourceType: string; sourceId: string; type: string; title: string; dueDate: YMD }, kind: string, offs: readonly number[], today: YMD, horizon: YMD): DesiredReminder[] {
  if (base.dueDate < today || base.dueDate > horizon) return [];
  return offs.map((o) => ({
    dedupeKey: `${base.sourceType}:${base.sourceId}:${kind}:${base.dueDate}:${o}`,
    type: base.type, sourceType: base.sourceType, sourceId: base.sourceId,
    title: o === 0 ? `${base.title} — today` : `${base.title} — in ${o} day${o === 1 ? "" : "s"}`,
    dueDate: base.dueDate, remindOn: addDays(base.dueDate, -o),
  }));
}

export function generateReminders(input: { today: YMD; leases: LeaseIn[]; compliance: ComplianceIn[]; recurring: RecurringIn[] }): DesiredReminder[] {
  const { today } = input;
  const horizon = addDays(today, HORIZON_DAYS);
  const out: DesiredReminder[] = [];

  for (const l of input.leases.filter((x) => x.status === "ACTIVE")) {
    const S = { sourceType: "Lease", sourceId: l.id };
    for (const r of rentDueDates(l, today, horizon)) {
      out.push(...offsets({ ...S, type: "RENT_DUE", title: `Rent ${formatINR(r.amount)} due to ${l.landlordName}`, dueDate: r.dueDate }, "rent", RENT_OFFSETS, today, horizon));
    }
    out.push(...offsets({ ...S, type: "LEASE_EXPIRY", title: "Lease expires — decide on renewal", dueDate: l.expiryDate }, "expiry", LEASE_EXPIRY_OFFSETS, today, horizon));
    if (l.noticePeriodMonths > 0) out.push(...offsets({ ...S, type: "NOTICE_DEADLINE", title: "Last date to give notice (renewal / exit)", dueDate: noticeDeadline(l) }, "notice", NOTICE_OFFSETS, today, horizon));
    for (const d of escalationDates(l)) out.push(...offsets({ ...S, type: "RENT_ESCALATION", title: "Rent escalation takes effect", dueDate: d }, "escalation", ESCALATION_OFFSETS, today, horizon));
    if (l.lockInMonths > 0) out.push(...offsets({ ...S, type: "LOCK_IN_END", title: "Lock-in period ends", dueDate: lockInEnd(l) }, "lockin", [30], today, horizon));
  }

  for (const c of input.compliance) {
    if (c.archived || c.status === "NOT_APPLICABLE" || c.applicability === "NOT_APPLICABLE") continue;
    const S = { sourceType: "ComplianceItem", sourceId: c.id };
    if (c.expiryDate) {
      const type = c.category === "INSURANCE" ? "INSURANCE_RENEWAL" : "COMPLIANCE_EXPIRY";
      out.push(...offsets({ ...S, type, title: `${c.name} expires`, dueDate: c.expiryDate }, "expiry", EXPIRY_REMINDER_OFFSETS, today, horizon));
    }
    if (c.nextInspectionDate) out.push(...offsets({ ...S, type: "INSPECTION", title: `${c.name}: inspection due`, dueDate: c.nextInspectionDate }, "inspection", INSPECTION_REMINDER_OFFSETS, today, horizon));
  }

  for (const t of input.recurring.filter((x) => x.active)) {
    out.push(...offsets({ sourceType: "RecurringTask", sourceId: t.id, type: "RECURRING_TASK", title: t.title, dueDate: t.nextDueDate }, "task", RECURRING_OFFSETS, today, horizon));
  }
  return out;
}

export const nextRecurringDate = (doneOn: YMD, everyMonths: number): YMD => addMonths(doneOn, everyMonths);
