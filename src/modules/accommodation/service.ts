import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { dateOf, int, opt } from "@/lib/parse";
import { toDb } from "@/domain/money";
import { blockSchema, unitSchema, unitStatusSchema, unitTypeSchema, type BlockInput, type UnitInput, type UnitTypeInput } from "./schema";

type Actor = { id: string };

/** Maps the overlap exclusion constraint to a readable message. Any other error is rethrown. */
export function mapOverlap(e: unknown, what = "That unit"): never {
  const msg = e instanceof Error ? e.message : String(e);
  if (/Stay_no_overlap|exclusion constraint/i.test(msg)) throw new AppError(`${what} is already booked or blocked for some of those nights.`);
  throw e;
}

async function checkTaxRate(propertyId: string, id: string) {
  if (id && !(await db.taxRate.findFirst({ where: { id, propertyId } }))) throw new AppError("Tax rate not found.");
}

export async function createUnitType(actor: Actor, propertyId: string, raw: UnitTypeInput, ip?: string | null) {
  const i = unitTypeSchema.parse(raw);
  await checkTaxRate(propertyId, i.taxRateId);
  try {
    const t = await db.unitType.create({ data: { propertyId, name: i.name, kind: i.kind, baseRate: toDb(i.baseRate), maxOccupancy: int(i.maxOccupancy), taxRateId: opt(i.taxRateId), description: opt(i.description) } });
    await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "UnitType", entityId: t.id, after: i, ip });
    return t;
  } catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new AppError("A unit type with that name already exists."); throw e; }
}

export async function updateUnitType(actor: Actor, propertyId: string, id: string, raw: UnitTypeInput, ip?: string | null) {
  const i = unitTypeSchema.parse(raw);
  const before = await db.unitType.findFirst({ where: { id, propertyId } });
  if (!before) throw new AppError("Unit type not found.");
  await checkTaxRate(propertyId, i.taxRateId);
  await db.unitType.update({ where: { id }, data: { name: i.name, kind: i.kind, baseRate: toDb(i.baseRate), maxOccupancy: int(i.maxOccupancy), taxRateId: opt(i.taxRateId), description: opt(i.description) } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "UnitType", entityId: id, before: { name: before.name, baseRate: before.baseRate.toFixed(2) }, after: i, ip });
}

export async function createUnit(actor: Actor, propertyId: string, raw: UnitInput, ip?: string | null) {
  const i = unitSchema.parse(raw);
  if (!(await db.unitType.findFirst({ where: { id: i.typeId, propertyId, active: true } }))) throw new AppError("Choose a unit type first.");
  try {
    const u = await db.unit.create({ data: { propertyId, typeId: i.typeId, code: i.code, floor: opt(i.floor), notes: opt(i.notes) } });
    await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "Unit", entityId: u.id, after: i, ip });
    return u;
  } catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new AppError("A unit with that code already exists."); throw e; }
}

/** Housekeeping / operational status. Occupancy is derived from stays; this is the operational flag staff maintain. */
export async function setUnitStatus(actor: Actor, propertyId: string, id: string, raw: unknown, ip?: string | null) {
  const { status } = unitStatusSchema.parse(raw);
  const u = await db.unit.findFirst({ where: { id, propertyId, active: true } });
  if (!u) throw new AppError("Unit not found.");
  if (u.status === status) return;
  await db.unit.update({ where: { id }, data: { status } });
  await audit(db, { actorId: actor.id, propertyId, action: "STATUS", entityType: "Unit", entityId: id, before: { status: u.status }, after: { status }, ip });
}

export async function deactivateUnit(actor: Actor, propertyId: string, id: string, ip?: string | null) {
  const u = await db.unit.findFirst({ where: { id, propertyId, active: true } });
  if (!u) throw new AppError("Unit not found.");
  const future = await db.stay.count({ where: { unitId: id, active: true, endDate: { gt: new Date() } } });
  if (future) throw new AppError("This unit has current or future bookings or blocks. Move or cancel them first.");
  await db.unit.update({ where: { id }, data: { active: false } });
  await audit(db, { actorId: actor.id, propertyId, action: "ARCHIVE", entityType: "Unit", entityId: id, before: { code: u.code }, ip });
}

/** Out-of-service periods (maintenance, owner use). They occupy the same overlap-proof table as bookings. */
export async function createBlock(actor: Actor, propertyId: string, raw: BlockInput, ip?: string | null) {
  const i = blockSchema.parse(raw);
  if (!(await db.unit.findFirst({ where: { id: i.unitId, propertyId, active: true } }))) throw new AppError("Unit not found.");
  try {
    const s = await db.stay.create({ data: { propertyId, kind: "BLOCK", unitId: i.unitId, startDate: dateOf(i.startDate), endDate: dateOf(i.endDate), blockReason: i.reason, createdById: actor.id } });
    await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "UnitBlock", entityId: s.id, after: i, ip });
    return s;
  } catch (e) { return mapOverlap(e); }
}

export async function removeBlock(actor: Actor, propertyId: string, id: string, ip?: string | null) {
  const s = await db.stay.findFirst({ where: { id, propertyId, kind: "BLOCK", active: true } });
  if (!s) throw new AppError("Block not found.");
  await db.stay.update({ where: { id }, data: { active: false } });
  await audit(db, { actorId: actor.id, propertyId, action: "DELETE", entityType: "UnitBlock", entityId: id, before: { reason: s.blockReason }, ip });
}

export async function listUnitTypes(propertyId: string) {
  return db.unitType.findMany({ where: { propertyId, active: true }, orderBy: { name: "asc" }, include: { taxRate: true, _count: { select: { units: { where: { active: true } } } } } });
}

export async function listUnits(propertyId: string) {
  return db.unit.findMany({ where: { propertyId, active: true }, orderBy: [{ code: "asc" }], include: { type: true } });
}

export async function listBlocks(propertyId: string, fromYmd: string) {
  return db.stay.findMany({ where: { propertyId, kind: "BLOCK", active: true, endDate: { gt: dateOf(fromYmd) } }, orderBy: { startDate: "asc" }, include: { unit: true } });
}
