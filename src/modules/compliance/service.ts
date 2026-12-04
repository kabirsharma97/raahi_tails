import "server-only";
import type { ComplianceItem } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { dateOf, opt, optDate, optInt, int } from "@/lib/parse";
import { addMonths, toYMD } from "@/domain/dates";
import { STARTER_ITEMS } from "@/domain/compliance/status";
import { syncReminders } from "@/modules/reminders/service";
import { complianceSchema, doneSchema, recurringSchema, type ComplianceInput, type DoneInput, type RecurringInput } from "./schema";

function toData(i: ComplianceInput) {
  return {
    name: i.name, category: i.category, authority: opt(i.authority), registrationNumber: opt(i.registrationNumber), issueDate: optDate(i.issueDate), expiryDate: optDate(i.expiryDate),
    nextInspectionDate: optDate(i.nextInspectionDate), inspectionEveryMonths: optInt(i.inspectionEveryMonths), responsiblePerson: opt(i.responsiblePerson),
    status: i.status, applicability: i.applicability, renewalInstructions: opt(i.renewalInstructions), notes: opt(i.notes),
  };
}

export async function createItem(actor: { id: string }, propertyId: string, raw: ComplianceInput, ip?: string | null) {
  const i = complianceSchema.parse(raw);
  const c = await db.complianceItem.create({ data: { ...toData(i), propertyId, createdById: actor.id } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "ComplianceItem", entityId: c.id, after: { name: i.name, status: i.status }, ip });
  await syncReminders(propertyId);
  return c;
}

export async function updateItem(actor: { id: string }, propertyId: string, id: string, raw: ComplianceInput, ip?: string | null) {
  const i = complianceSchema.parse(raw);
  const before = await db.complianceItem.findFirst({ where: { id, propertyId, archivedAt: null } });
  if (!before) throw new AppError("Item not found.");
  const after = await db.complianceItem.update({ where: { id }, data: toData(i) });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "ComplianceItem", entityId: id, before, after, ip });
  await syncReminders(propertyId);
}

export async function archiveItem(actor: { id: string }, propertyId: string, id: string, ip?: string | null) {
  const c = await db.complianceItem.findFirst({ where: { id, propertyId, archivedAt: null } });
  if (!c) throw new AppError("Item not found.");
  await db.complianceItem.update({ where: { id }, data: { archivedAt: new Date() } });
  await audit(db, { actorId: actor.id, propertyId, action: "ARCHIVE", entityType: "ComplianceItem", entityId: id, before: { name: c.name }, ip });
  await syncReminders(propertyId);
}

/** One "To confirm" item per category that has none yet. Nothing is presumed mandatory. */
export async function addStarterItems(actor: { id: string }, propertyId: string, ip?: string | null) {
  const existing = new Set((await db.complianceItem.findMany({ where: { propertyId, archivedAt: null }, select: { category: true } })).map((e) => e.category));
  const toAdd = STARTER_ITEMS.filter((s) => !existing.has(s.category));
  if (!toAdd.length) throw new AppError("Every category already has an item.");
  await db.complianceItem.createMany({ data: toAdd.map((s) => ({ propertyId, name: s.name, category: s.category, status: "NOT_STARTED" as const, applicability: "TO_CONFIRM" as const, createdById: actor.id })) });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "ComplianceItem", meta: { starter: toAdd.map((s) => s.category) }, ip });
  await syncReminders(propertyId);
  return toAdd.length;
}

/** Marks an inspection done; schedules the next one if a recurrence is set. */
export async function markInspectionDone(actor: { id: string }, propertyId: string, id: string, raw: DoneInput, ip?: string | null) {
  const { doneOn } = doneSchema.parse(raw);
  const c = await db.complianceItem.findFirst({ where: { id, propertyId, archivedAt: null } });
  if (!c) throw new AppError("Item not found.");
  const next = c.inspectionEveryMonths ? dateOf(addMonths(doneOn, c.inspectionEveryMonths)) : null;
  await db.complianceItem.update({ where: { id }, data: { nextInspectionDate: next } });
  await audit(db, { actorId: actor.id, propertyId, action: "INSPECTION_DONE", entityType: "ComplianceItem", entityId: id, before: { nextInspectionDate: c.nextInspectionDate && toYMD(c.nextInspectionDate) }, after: { doneOn, nextInspectionDate: next && toYMD(next) }, ip });
  await syncReminders(propertyId);
}

export function complianceFormDefaults(c: ComplianceItem): ComplianceInput {
  const d = (x: Date | null) => (x ? toYMD(x) : "");
  return {
    name: c.name, category: c.category, authority: c.authority ?? "", registrationNumber: c.registrationNumber ?? "", issueDate: d(c.issueDate), expiryDate: d(c.expiryDate), nextInspectionDate: d(c.nextInspectionDate),
    inspectionEveryMonths: c.inspectionEveryMonths ? String(c.inspectionEveryMonths) : "", responsiblePerson: c.responsiblePerson ?? "", status: c.status, applicability: c.applicability,
    renewalInstructions: c.renewalInstructions ?? "", notes: c.notes ?? "",
  };
}

// ---- recurring maintenance / inspection schedules
export async function createRecurring(actor: { id: string }, propertyId: string, raw: RecurringInput, ip?: string | null) {
  const i = recurringSchema.parse(raw);
  const t = await db.recurringTask.create({ data: { propertyId, title: i.title, area: opt(i.area), everyMonths: int(i.everyMonths), nextDueDate: dateOf(i.nextDueDate), responsible: opt(i.responsible), notes: opt(i.notes) } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "RecurringTask", entityId: t.id, after: i, ip });
  await syncReminders(propertyId);
}

export async function markRecurringDone(actor: { id: string }, propertyId: string, id: string, raw: DoneInput, ip?: string | null) {
  const { doneOn } = doneSchema.parse(raw);
  const t = await db.recurringTask.findFirst({ where: { id, propertyId, active: true } });
  if (!t) throw new AppError("Task not found.");
  const next = addMonths(doneOn, t.everyMonths);
  await db.recurringTask.update({ where: { id }, data: { lastDoneDate: dateOf(doneOn), nextDueDate: dateOf(next) } });
  await audit(db, { actorId: actor.id, propertyId, action: "TASK_DONE", entityType: "RecurringTask", entityId: id, before: { nextDueDate: toYMD(t.nextDueDate) }, after: { doneOn, nextDueDate: next }, ip });
  await syncReminders(propertyId);
}

export async function deactivateRecurring(actor: { id: string }, propertyId: string, id: string, ip?: string | null) {
  const t = await db.recurringTask.findFirst({ where: { id, propertyId, active: true } });
  if (!t) throw new AppError("Task not found.");
  await db.recurringTask.update({ where: { id }, data: { active: false } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "RecurringTask", entityId: id, before: { active: true }, after: { active: false }, ip });
  await syncReminders(propertyId);
}
