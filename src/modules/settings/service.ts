import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { toDb } from "@/domain/money";
import { propertySettingsSchema, type PropertySettingsInput } from "./schema";


async function propertyFor(businessId: string, propertyId: string) {
  const p = await db.property.findFirst({ where: { id: propertyId, businessId } });
  if (!p) throw new AppError("Property not found.");
  return p;
}

export async function updateProperty(actor: { id: string; businessId: string }, propertyId: string, raw: PropertySettingsInput, ip?: string | null) {
  const input = propertySettingsSchema.parse(raw);
  const before = await propertyFor(actor.businessId, propertyId);
  const after = await db.property.update({
    where: { id: propertyId },
    data: { name: input.name, district: input.district || null, address: input.address || null, minCashReserve: toDb(input.minCashReserve) },
  });
  await audit(db, {
    actorId: actor.id, businessId: actor.businessId, propertyId, action: "UPDATE", entityType: "Property", entityId: propertyId,
    before: { name: before.name, district: before.district, minCashReserve: before.minCashReserve.toString() },
    after: { name: after.name, district: after.district, minCashReserve: after.minCashReserve.toString() }, ip,
  });
}

/** Switch between Phase 1 (SETUP) and Phase 2 (LIVE). Data is never copied or deleted — only the stage changes. */
export async function setStage(actor: { id: string; businessId: string }, propertyId: string, stage: "SETUP" | "LIVE", ip?: string | null) {
  const before = await propertyFor(actor.businessId, propertyId);
  if (before.stage === stage) return;
  await db.$transaction(async (tx) => {
    await tx.property.update({ where: { id: propertyId }, data: { stage, liveSince: stage === "LIVE" ? (before.liveSince ?? new Date()) : before.liveSince } });
    await audit(tx, { actorId: actor.id, businessId: actor.businessId, propertyId, action: "STAGE_CHANGE", entityType: "Property", entityId: propertyId, before: { stage: before.stage }, after: { stage }, ip });
    await tx.domainEvent.create({ data: { propertyId, actorId: actor.id, type: "property.stage_changed", payload: { from: before.stage, to: stage } } });
  });
}
