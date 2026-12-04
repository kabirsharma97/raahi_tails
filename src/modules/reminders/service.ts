import "server-only";
import { db } from "@/lib/db";
import { generateReminders } from "@/domain/reminders/generate";
import { toYMD, fromYMD, addDays } from "@/domain/dates";
import { todayInKolkata } from "@/lib/time/format";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/audit/log";

const SYNC_TTL_MS = 6 * 3_600_000;

/**
 * Reconcile stored reminders with what the data says should exist (idempotent):
 *  - creates missing ones (dedupeKey unique),
 *  - removes PENDING future ones that no longer apply (e.g. expiry date edited),
 *  - never deletes DONE / DISMISSED history, and never silently drops an overdue pending one.
 */
export async function syncReminders(propertyId: string) {
  const today = todayInKolkata();
  const [leases, compliance, recurring] = await Promise.all([
    db.lease.findMany({ where: { propertyId } }),
    db.complianceItem.findMany({ where: { propertyId } }),
    db.recurringTask.findMany({ where: { propertyId } }),
  ]);
  const desired = generateReminders({
    today,
    leases: leases.map((l) => ({ id: l.id, status: l.status, landlordName: l.landlordName, monthlyRent: l.monthlyRent, rentFrequency: l.rentFrequency, rentDueDay: l.rentDueDay, commencementDate: toYMD(l.commencementDate), expiryDate: toYMD(l.expiryDate), lockInMonths: l.lockInMonths, noticePeriodMonths: l.noticePeriodMonths, escalationPct: l.escalationPct, escalationEveryMonths: l.escalationEveryMonths })),
    compliance: compliance.map((c) => ({ id: c.id, name: c.name, category: c.category, status: c.status, applicability: c.applicability, expiryDate: c.expiryDate ? toYMD(c.expiryDate) : null, nextInspectionDate: c.nextInspectionDate ? toYMD(c.nextInspectionDate) : null, archived: !!c.archivedAt })),
    recurring: recurring.map((t) => ({ id: t.id, title: t.title, nextDueDate: toYMD(t.nextDueDate), active: t.active })),
  });
  const keys = new Set(desired.map((d) => d.dedupeKey));
  const existing = await db.reminder.findMany({ where: { propertyId }, select: { id: true, dedupeKey: true, status: true, dueDate: true } });
  const have = new Set(existing.map((e) => e.dedupeKey));
  const stale = existing.filter((e) => e.status === "PENDING" && !keys.has(e.dedupeKey) && toYMD(e.dueDate) >= today).map((e) => e.id);

  await db.$transaction([
    db.reminder.createMany({
      data: desired.filter((d) => !have.has(d.dedupeKey)).map((d) => ({ propertyId, type: d.type, sourceType: d.sourceType, sourceId: d.sourceId, title: d.title, dueDate: fromYMD(d.dueDate), remindOn: fromYMD(d.remindOn), dedupeKey: d.dedupeKey })),
      skipDuplicates: true,
    }),
    db.reminder.deleteMany({ where: { id: { in: stale } } }),
    db.property.update({ where: { id: propertyId }, data: { remindersSyncedAt: new Date() } }),
  ]);
}

/** Cheap staleness guard for page loads; mutations call syncReminders directly. */
export async function syncRemindersIfStale(propertyId: string, syncedAt: Date | null) {
  if (!syncedAt || Date.now() - syncedAt.getTime() > SYNC_TTL_MS) await syncReminders(propertyId);
}

export interface DueReminder { id: string; type: string; title: string; dueDate: string; remindOn: string; overdue: boolean; sourceType: string; sourceId: string }

/** Pending reminders whose remind-on date has arrived (including overdue ones). */
export async function dueReminders(propertyId: string, limit = 50): Promise<DueReminder[]> {
  const today = todayInKolkata();
  const rows = await db.reminder.findMany({ where: { propertyId, status: "PENDING", remindOn: { lte: fromYMD(today) } }, orderBy: [{ dueDate: "asc" }, { remindOn: "asc" }], take: limit });
  // Collapse multiple offsets of the same event into the most imminent one.
  const seen = new Set<string>();
  const out: DueReminder[] = [];
  for (const r of [...rows].sort((a, b) => b.remindOn.getTime() - a.remindOn.getTime())) {
    const k = `${r.sourceType}:${r.sourceId}:${r.type}:${toYMD(r.dueDate)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ id: r.id, type: r.type, title: r.title, dueDate: toYMD(r.dueDate), remindOn: toYMD(r.remindOn), overdue: toYMD(r.dueDate) < today, sourceType: r.sourceType, sourceId: r.sourceId });
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export async function upcomingReminders(propertyId: string, days = 90) {
  const today = todayInKolkata();
  return db.reminder.findMany({ where: { propertyId, status: "PENDING", dueDate: { gte: fromYMD(today), lte: fromYMD(addDays(today, days)) } }, orderBy: { dueDate: "asc" }, take: 200 });
}

/** Resolves every pending reminder for the same event (all offsets), so "done" really means done. */
export async function resolveReminder(actor: { id: string }, propertyId: string, id: string, status: "DONE" | "DISMISSED", ip?: string | null) {
  const r = await db.reminder.findFirst({ where: { id, propertyId } });
  if (!r) throw new AppError("Reminder not found.");
  await db.$transaction(async (tx) => {
    await tx.reminder.updateMany({ where: { propertyId, sourceType: r.sourceType, sourceId: r.sourceId, type: r.type, dueDate: r.dueDate, status: "PENDING" }, data: { status, resolvedAt: new Date(), resolvedById: actor.id } });
    await audit(tx, { actorId: actor.id, propertyId, action: status, entityType: "Reminder", entityId: id, meta: { title: r.title }, ip });
  });
}
