import "server-only";
import type { Lease } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { dateOf, int, opt } from "@/lib/parse";
import { toYMD } from "@/domain/dates";
import { toDb } from "@/domain/money";
import { syncReminders } from "@/modules/reminders/service";
import { clausesSchema, leaseSchema, type ClausesInput, type LeaseInput } from "./schema";

function toData(i: LeaseInput) {
  return {
    status: i.status, landlordName: i.landlordName, landlordPhone: opt(i.landlordPhone), landlordEmail: opt(i.landlordEmail), landlordAddress: opt(i.landlordAddress), premises: opt(i.premises),
    monthlyRent: toDb(i.monthlyRent), securityDeposit: toDb(opt(i.securityDeposit) ?? 0), rentFrequency: i.rentFrequency, rentDueDay: int(i.rentDueDay),
    commencementDate: dateOf(i.commencementDate), expiryDate: dateOf(i.expiryDate), lockInMonths: int(i.lockInMonths), noticePeriodMonths: int(i.noticePeriodMonths),
    escalationPct: opt(i.escalationPct) ?? "0", escalationEveryMonths: int(i.escalationEveryMonths),
    escalationClause: opt(i.escalationClause), renewalOptions: opt(i.renewalOptions), permittedActivities: opt(i.permittedActivities), terminationClauses: opt(i.terminationClauses),
    disasterClauses: opt(i.disasterClauses), depositRefundConditions: opt(i.depositRefundConditions), notes: opt(i.notes),
  };
}

export async function createLease(actor: { id: string }, propertyId: string, raw: LeaseInput, ip?: string | null) {
  const i = leaseSchema.parse(raw);
  if (i.candidateId && !(await db.candidateProperty.findFirst({ where: { id: i.candidateId, propertyId } }))) throw new AppError("Candidate property not found.");
  const l = await db.lease.create({ data: { ...toData(i), propertyId, candidateId: opt(i.candidateId), createdById: actor.id } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "Lease", entityId: l.id, after: { landlord: i.landlordName, rent: i.monthlyRent, status: i.status }, ip });
  await syncReminders(propertyId);
  return l;
}

export async function updateLease(actor: { id: string }, propertyId: string, id: string, raw: LeaseInput, ip?: string | null) {
  const i = leaseSchema.parse(raw);
  const before = await db.lease.findFirst({ where: { id, propertyId } });
  if (!before) throw new AppError("Lease not found.");
  const after = await db.lease.update({ where: { id }, data: toData(i) });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "Lease", entityId: id, before, after, ip });
  await syncReminders(propertyId);
}

export async function saveClauses(actor: { id: string }, propertyId: string, leaseId: string, raw: ClausesInput, ip?: string | null) {
  const { entries } = clausesSchema.parse(raw);
  if (!(await db.lease.findFirst({ where: { id: leaseId, propertyId } }))) throw new AppError("Lease not found.");
  await db.$transaction(async (tx) => {
    for (const e of entries) {
      await tx.leaseClauseCheck.upsert({
        where: { leaseId_clauseKey: { leaseId, clauseKey: e.clauseKey } },
        create: { leaseId, clauseKey: e.clauseKey, status: e.status, reference: opt(e.reference), notes: opt(e.notes) },
        update: { status: e.status, reference: opt(e.reference), notes: opt(e.notes) },
      });
    }
    await audit(tx, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "LeaseClauses", entityId: leaseId, after: Object.fromEntries(entries.map((e) => [e.clauseKey, e.status])), ip });
  });
}

export async function currentLease(propertyId: string) {
  return db.lease.findFirst({ where: { propertyId, status: { not: "TERMINATED" } }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], include: { clauses: true } });
}

export function leaseFormDefaults(l: Lease): LeaseInput {
  return {
    status: l.status, candidateId: l.candidateId ?? "", landlordName: l.landlordName, landlordPhone: l.landlordPhone ?? "", landlordEmail: l.landlordEmail ?? "", landlordAddress: l.landlordAddress ?? "", premises: l.premises ?? "",
    monthlyRent: l.monthlyRent.toFixed(2), securityDeposit: l.securityDeposit.toFixed(2), rentFrequency: l.rentFrequency, rentDueDay: String(l.rentDueDay),
    commencementDate: toYMD(l.commencementDate), expiryDate: toYMD(l.expiryDate), lockInMonths: String(l.lockInMonths), noticePeriodMonths: String(l.noticePeriodMonths),
    escalationPct: l.escalationPct.toFixed(), escalationEveryMonths: String(l.escalationEveryMonths),
    escalationClause: l.escalationClause ?? "", renewalOptions: l.renewalOptions ?? "", permittedActivities: l.permittedActivities ?? "", terminationClauses: l.terminationClauses ?? "",
    disasterClauses: l.disasterClauses ?? "", depositRefundConditions: l.depositRefundConditions ?? "", notes: l.notes ?? "",
  };
}
