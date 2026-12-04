import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { opt, optInt } from "@/lib/parse";
import { DEFAULT_CRITERIA, weightedScore } from "@/domain/scouting/scorecard";
import { autoRedFlags } from "@/domain/scouting/redflags";
import { missingDocuments } from "@/domain/scouting/documents";
import { upfrontLeaseCash } from "@/domain/scouting/compare";
import { candidateSchema, criteriaSchema, flagSchema, newCriterionSchema, scoresSchema, type CandidateInput, type CriteriaInput, type FlagInput, type NewCriterionInput, type ScoresInput } from "./schema";

export async function ensureCriteria(propertyId: string) {
  if ((await db.scoreCriterion.count({ where: { propertyId } })) > 0) return;
  await db.scoreCriterion.createMany({
    data: DEFAULT_CRITERIA.map((c, i) => ({ propertyId, key: c.key, label: c.label, description: c.description, weight: c.weight, sortOrder: i })),
    skipDuplicates: true,
  });
}

export const listCriteria = async (propertyId: string) => { await ensureCriteria(propertyId); return db.scoreCriterion.findMany({ where: { propertyId }, orderBy: { sortOrder: "asc" } }); };

function toData(i: CandidateInput) {
  return {
    name: i.name, status: i.status, location: opt(i.location), district: opt(i.district), mapsUrl: opt(i.mapsUrl), latitude: opt(i.latitude), longitude: opt(i.longitude),
    contactName: opt(i.contactName), contactRole: opt(i.contactRole), contactPhone: opt(i.contactPhone), contactEmail: opt(i.contactEmail),
    askingMonthlyRent: opt(i.askingMonthlyRent), securityDeposit: opt(i.securityDeposit), brokerage: opt(i.brokerage), advanceRentMonths: opt(i.advanceRentMonths),
    leaseDurationMonths: optInt(i.leaseDurationMonths), lockInMonths: optInt(i.lockInMonths), noticePeriodMonths: optInt(i.noticePeriodMonths),
    annualEscalationPct: opt(i.annualEscalationPct), estimatedSetupCost: opt(i.estimatedSetupCost),
    privateRooms: optInt(i.privateRooms), apartments: optInt(i.apartments), dormitories: optInt(i.dormitories), dormBeds: optInt(i.dormBeds), bathrooms: optInt(i.bathrooms),
    restaurantAreaSqft: optInt(i.restaurantAreaSqft), restaurantSeats: optInt(i.restaurantSeats), parkingCapacity: optInt(i.parkingCapacity), generatorKva: opt(i.generatorKva),
    terrace: i.terrace, water: i.water, internet: i.internet, existingFurniture: opt(i.existingFurniture), existingKitchenEquipment: opt(i.existingKitchenEquipment), condition: i.condition,
    tourismRegistrationClaim: i.tourismRegistrationClaim, tourismRegistrationNotes: opt(i.tourismRegistrationNotes),
    buildingApprovalsClaim: i.buildingApprovalsClaim, buildingApprovalsNotes: opt(i.buildingApprovalsNotes), ownerReasonForLeasing: opt(i.ownerReasonForLeasing), notes: opt(i.notes),
  };
}

export async function createCandidate(actor: { id: string }, propertyId: string, raw: CandidateInput, ip?: string | null) {
  const input = candidateSchema.parse(raw);
  const c = await db.candidateProperty.create({ data: { ...toData(input), name: input.name, propertyId, createdById: actor.id } as Prisma.CandidatePropertyUncheckedCreateInput });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "CandidateProperty", entityId: c.id, after: { name: c.name }, ip });
  return c;
}

export async function updateCandidate(actor: { id: string }, propertyId: string, id: string, raw: CandidateInput, ip?: string | null) {
  const input = candidateSchema.parse(raw);
  const before = await db.candidateProperty.findFirst({ where: { id, propertyId, archivedAt: null } });
  if (!before) throw new AppError("Property not found.");
  const after = await db.candidateProperty.update({ where: { id }, data: toData(input) as Prisma.CandidatePropertyUncheckedUpdateInput });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "CandidateProperty", entityId: id, before, after, ip });
}

export async function archiveCandidate(actor: { id: string }, propertyId: string, id: string, ip?: string | null) {
  const c = await db.candidateProperty.findFirst({ where: { id, propertyId, archivedAt: null } });
  if (!c) throw new AppError("Property not found.");
  await db.candidateProperty.update({ where: { id }, data: { archivedAt: new Date() } });
  await audit(db, { actorId: actor.id, propertyId, action: "ARCHIVE", entityType: "CandidateProperty", entityId: id, before: { name: c.name }, ip });
}

export async function setDocNotApplicable(actor: { id: string }, propertyId: string, id: string, docType: string, na: boolean, ip?: string | null) {
  const c = await db.candidateProperty.findFirst({ where: { id, propertyId, archivedAt: null } });
  if (!c) throw new AppError("Property not found.");
  const set = new Set(c.docsNotApplicable);
  if (na) set.add(docType); else set.delete(docType);
  await db.candidateProperty.update({ where: { id }, data: { docsNotApplicable: [...set] } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "CandidateProperty", entityId: id, before: { docsNotApplicable: c.docsNotApplicable }, after: { docsNotApplicable: [...set] }, ip });
}

export async function saveScores(actor: { id: string }, propertyId: string, candidateId: string, raw: ScoresInput, ip?: string | null) {
  const { entries } = scoresSchema.parse(raw);
  const [cand, criteria] = await Promise.all([db.candidateProperty.findFirst({ where: { id: candidateId, propertyId, archivedAt: null } }), db.scoreCriterion.findMany({ where: { propertyId } })]);
  if (!cand) throw new AppError("Property not found.");
  const valid = new Set(criteria.map((c) => c.id));
  await db.$transaction(async (tx) => {
    for (const e of entries) {
      if (!valid.has(e.criterionId)) throw new AppError("Unknown scoring criterion.");
      if (e.score === "") await tx.candidateScore.deleteMany({ where: { candidateId, criterionId: e.criterionId } });
      else await tx.candidateScore.upsert({
        where: { candidateId_criterionId: { candidateId, criterionId: e.criterionId } },
        create: { candidateId, criterionId: e.criterionId, score: Number(e.score), rationale: opt(e.rationale) },
        update: { score: Number(e.score), rationale: opt(e.rationale) },
      });
    }
    await audit(tx, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "CandidateScores", entityId: candidateId, after: Object.fromEntries(entries.map((e) => [e.criterionId, e.score])), ip });
  });
}

export async function saveCriteria(actor: { id: string }, propertyId: string, raw: CriteriaInput, ip?: string | null) {
  const { entries } = criteriaSchema.parse(raw);
  const own = new Set((await db.scoreCriterion.findMany({ where: { propertyId }, select: { id: true } })).map((c) => c.id));
  if (!entries.some((e) => e.active && Number(e.weight) > 0)) throw new AppError("At least one criterion must be active with a weight above zero.");
  await db.$transaction(async (tx) => {
    for (const e of entries) {
      if (!own.has(e.id)) throw new AppError("Unknown criterion.");
      await tx.scoreCriterion.update({ where: { id: e.id }, data: { label: e.label, weight: e.weight, active: e.active } });
    }
    await audit(tx, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "ScoreCriteria", after: entries, ip });
  });
}

export async function addCriterion(actor: { id: string }, propertyId: string, raw: NewCriterionInput, ip?: string | null) {
  const i = newCriterionSchema.parse(raw);
  const last = await db.scoreCriterion.findFirst({ where: { propertyId }, orderBy: { sortOrder: "desc" } });
  const key = `custom_${Date.now().toString(36)}`;
  const c = await db.scoreCriterion.create({ data: { propertyId, key, label: i.label, weight: i.weight, description: opt(i.description), sortOrder: (last?.sortOrder ?? 0) + 1 } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "ScoreCriterion", entityId: c.id, after: { label: i.label, weight: i.weight }, ip });
}

export async function addFlag(actor: { id: string }, propertyId: string, candidateId: string, raw: FlagInput, ip?: string | null) {
  const i = flagSchema.parse(raw);
  if (!(await db.candidateProperty.findFirst({ where: { id: candidateId, propertyId } }))) throw new AppError("Property not found.");
  const f = await db.redFlag.create({ data: { candidateId, severity: i.severity, title: i.title, detail: opt(i.detail), createdById: actor.id } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "RedFlag", entityId: f.id, after: i, ip });
}

export async function setFlagResolved(actor: { id: string }, propertyId: string, flagId: string, resolved: boolean, ip?: string | null) {
  const f = await db.redFlag.findFirst({ where: { id: flagId, candidate: { propertyId } } });
  if (!f) throw new AppError("Flag not found.");
  await db.redFlag.update({ where: { id: flagId }, data: { resolved } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "RedFlag", entityId: flagId, before: { resolved: f.resolved }, after: { resolved }, ip });
}

// ------------------------------------------------------------------ read models

const candidateInclude = { scores: true, flags: { orderBy: { createdAt: "asc" } } } satisfies Prisma.CandidatePropertyInclude;
type CandidateRow = Prisma.CandidatePropertyGetPayload<{ include: typeof candidateInclude }>;

export async function loadCandidates(propertyId: string, ids?: string[]) {
  const [rows, criteria, atts] = await Promise.all([
    db.candidateProperty.findMany({ where: { propertyId, archivedAt: null, ...(ids ? { id: { in: ids } } : {}) }, include: candidateInclude, orderBy: { createdAt: "desc" } }),
    listCriteria(propertyId),
    db.attachment.findMany({ where: { propertyId, entityType: "CandidateProperty", deletedAt: null }, select: { entityId: true, docType: true } }),
  ]);
  return rows.map((c) => analyse(c, criteria, atts.filter((a) => a.entityId === c.id)));
}

export type CandidateAnalysis = ReturnType<typeof analyse>;

function analyse(c: CandidateRow, criteria: Awaited<ReturnType<typeof listCriteria>>, atts: { docType: string | null }[]) {
  const ratings: Record<string, number> = Object.fromEntries(c.scores.map((s) => [s.criterionId, s.score]));
  const ws = weightedScore(criteria.map((k) => ({ id: k.id, weight: k.weight, active: k.active })), ratings);
  const disasterId = criteria.find((k) => k.key === "disaster_risk")?.id;
  const uploaded = atts.map((a) => a.docType);
  const auto = autoRedFlags({
    askingMonthlyRent: c.askingMonthlyRent, securityDeposit: c.securityDeposit, annualEscalationPct: c.annualEscalationPct, leaseDurationMonths: c.leaseDurationMonths, lockInMonths: c.lockInMonths,
    generatorKva: c.generatorKva, water: c.water, internet: c.internet, condition: c.condition, tourismRegistrationClaim: c.tourismRegistrationClaim, buildingApprovalsClaim: c.buildingApprovalsClaim,
    uploadedDocTypes: uploaded, docsNotApplicable: c.docsNotApplicable, disasterRiskScore: disasterId !== undefined ? ratings[disasterId] : undefined,
  });
  return { c, ws, auto, ratings, missing: missingDocuments(uploaded, c.docsNotApplicable), upfront: upfrontLeaseCash(c) };
}
