import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { taxRateSchema, type TaxRateInput } from "./schema";

export const listTaxRates = (propertyId: string, activeOnly = false) =>
  db.taxRate.findMany({ where: { propertyId, ...(activeOnly ? { active: true } : {}) }, orderBy: [{ active: "desc" }, { ratePercent: "asc" }, { name: "asc" }] });

/** Rates are immutable once created (expenses snapshot them anyway): to change a rate, add a new one and deactivate the old. */
export async function createTaxRate(actor: { id: string }, propertyId: string, raw: TaxRateInput, ip?: string | null) {
  const i = taxRateSchema.parse(raw);
  if (i.treatment !== "TAXABLE" && Number(i.ratePercent) !== 0) throw new AppError("Exempt, nil-rated, zero-rated and non-GST treatments must have a 0% rate.");
  if (await db.taxRate.findFirst({ where: { propertyId, name: i.name } })) throw new AppError("A tax rate with this name already exists.");
  const t = await db.taxRate.create({ data: { propertyId, name: i.name, ratePercent: i.ratePercent, treatment: i.treatment } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "TaxRate", entityId: t.id, after: i, ip });
}

export async function setTaxRateActive(actor: { id: string }, propertyId: string, id: string, active: boolean, ip?: string | null) {
  const t = await db.taxRate.findFirst({ where: { id, propertyId } });
  if (!t) throw new AppError("Tax rate not found.");
  await db.taxRate.update({ where: { id }, data: { active } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "TaxRate", entityId: id, before: { active: t.active }, after: { active }, ip });
}
