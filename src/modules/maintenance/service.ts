import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { opt, dateOf } from "@/lib/parse";
import { todayInKolkata } from "@/lib/time/format";
import { assertNotFuture } from "@/modules/ledger/service";
import { incidentSchema, safetySchema, ticketSchema, ticketUpdateSchema, type IncidentInput, type SafetyInput, type TicketInput, type TicketUpdateInput } from "./schema";

export async function createTicket(actor: { id: string }, propertyId: string, raw: TicketInput, canAssign: boolean, ip?: string | null) {
  const i = ticketSchema.parse(raw);
  if (i.unitId && !(await db.unit.findFirst({ where: { id: i.unitId, propertyId } }))) throw new AppError("Unit not found.");
  if (canAssign && i.assigneeId && !(await db.user.findFirst({ where: { id: i.assigneeId, business: { properties: { some: { id: propertyId } } }, status: { not: "DISABLED" } } }))) throw new AppError("Assignee not found.");
  const t = await db.maintenanceTicket.create({ data: { propertyId, title: i.title, details: opt(i.details), unitId: opt(i.unitId), priority: i.priority, assigneeId: canAssign ? opt(i.assigneeId) : null, reportedById: actor.id } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "MaintenanceTicket", entityId: t.id, after: { title: i.title, priority: i.priority }, ip });
}

/** The assignee may move their own ticket along; a manager may update any. */
export async function updateTicket(actor: { id: string }, propertyId: string, id: string, raw: TicketUpdateInput, canManage: boolean, ip?: string | null) {
  const i = ticketUpdateSchema.parse(raw);
  const t = await db.maintenanceTicket.findFirst({ where: { id, propertyId } });
  if (!t || (!canManage && t.assigneeId !== actor.id)) throw new AppError("Ticket not found.");
  const done = i.status === "DONE";
  await db.maintenanceTicket.update({ where: { id }, data: { status: i.status, resolution: done ? opt(i.resolution) : t.resolution, completedAt: done ? t.completedAt ?? new Date() : null } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "MaintenanceTicket", entityId: id, before: { status: t.status }, after: { status: i.status }, ip });
}

export async function listTickets(propertyId: string, forUserId: string | null) {
  const rows = await db.maintenanceTicket.findMany({ where: { propertyId, ...(forUserId ? { assigneeId: forUserId } : {}) }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 200 });
  const units = await db.unit.findMany({ where: { propertyId, id: { in: rows.map((r) => r.unitId).filter((x): x is string => !!x) } }, select: { id: true, code: true } });
  const code = new Map(units.map((u) => [u.id, u.code]));
  return rows.map((r) => ({ ...r, unitCode: r.unitId ? code.get(r.unitId) ?? null : null }));
}

export async function recordIncident(actor: { id: string }, propertyId: string, raw: IncidentInput, ip?: string | null) {
  const i = incidentSchema.parse(raw);
  assertNotFuture(i.date, todayInKolkata(), "An incident");
  const r = await db.incident.create({ data: { propertyId, date: dateOf(i.date), kind: i.kind, severity: i.severity, description: i.description, actionTaken: opt(i.actionTaken), reportedById: actor.id } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "Incident", entityId: r.id, after: { kind: i.kind, severity: i.severity }, ip });
}
export function listIncidents(propertyId: string) { return db.incident.findMany({ where: { propertyId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 100 }); }

export async function setSafetyItem(actor: { id: string }, propertyId: string, raw: SafetyInput, ip?: string | null) {
  const i = safetySchema.parse(raw);
  const key = { propertyId_season_year_itemKey: { propertyId, season: i.season, year: i.year, itemKey: i.itemKey } };
  await db.safetyCheck.upsert({ where: key, create: { propertyId, season: i.season, year: i.year, itemKey: i.itemKey, done: i.done, note: opt(i.note), doneAt: i.done ? new Date() : null, doneById: i.done ? actor.id : null }, update: { done: i.done, note: opt(i.note), doneAt: i.done ? new Date() : null, doneById: i.done ? actor.id : null } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "SafetyCheck", entityId: `${i.season}-${i.year}-${i.itemKey}`, after: { done: i.done }, ip });
}
export function safetyFor(propertyId: string, year: number) { return db.safetyCheck.findMany({ where: { propertyId, year } }); }
