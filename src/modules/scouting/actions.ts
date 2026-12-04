"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import { DOC_TYPES } from "@/domain/scouting/documents";
import { candidateSchema, criteriaSchema, flagSchema, newCriterionSchema, scoresSchema, type CandidateInput, type CriteriaInput, type FlagInput, type NewCriterionInput, type ScoresInput } from "./schema";
import * as svc from "./service";

const id = z.string().min(1);
const refresh = () => revalidatePath("/scouting", "layout");

export async function createCandidateAction(values: CandidateInput) {
  return run(async () => {
    const { user, propertyId, ip } = await actionContext("scouting.manage");
    const c = await svc.createCandidate(user, propertyId, candidateSchema.parse(values), ip);
    refresh();
    return { id: c.id };
  });
}
export async function updateCandidateAction(candidateId: string, values: CandidateInput) {
  return run(async () => { const { user, propertyId, ip } = await actionContext("scouting.manage"); await svc.updateCandidate(user, propertyId, id.parse(candidateId), candidateSchema.parse(values), ip); refresh(); });
}
export async function archiveCandidateAction(candidateId: string) {
  return run(async () => { const { user, propertyId, ip } = await actionContext("scouting.manage"); await svc.archiveCandidate(user, propertyId, id.parse(candidateId), ip); refresh(); });
}
export async function saveScoresAction(candidateId: string, values: ScoresInput) {
  return run(async () => { const { user, propertyId, ip } = await actionContext("scouting.manage"); await svc.saveScores(user, propertyId, id.parse(candidateId), scoresSchema.parse(values), ip); refresh(); });
}
export async function saveCriteriaAction(values: CriteriaInput) {
  return run(async () => { const { user, propertyId, ip } = await actionContext("scouting.manage"); await svc.saveCriteria(user, propertyId, criteriaSchema.parse(values), ip); refresh(); });
}
export async function addCriterionAction(values: NewCriterionInput) {
  return run(async () => { const { user, propertyId, ip } = await actionContext("scouting.manage"); await svc.addCriterion(user, propertyId, newCriterionSchema.parse(values), ip); refresh(); });
}
export async function addFlagAction(candidateId: string, values: FlagInput) {
  return run(async () => { const { user, propertyId, ip } = await actionContext("scouting.manage"); await svc.addFlag(user, propertyId, id.parse(candidateId), flagSchema.parse(values), ip); refresh(); });
}
export async function setFlagResolvedAction(flagId: string, resolved: boolean) {
  return run(async () => { const { user, propertyId, ip } = await actionContext("scouting.manage"); await svc.setFlagResolved(user, propertyId, id.parse(flagId), z.boolean().parse(resolved), ip); refresh(); });
}
export async function setDocNotApplicableAction(candidateId: string, docType: string, na: boolean) {
  return run(async () => {
    const { user, propertyId, ip } = await actionContext("scouting.manage");
    await svc.setDocNotApplicable(user, propertyId, id.parse(candidateId), z.enum(DOC_TYPES as [string, ...string[]]).parse(docType), z.boolean().parse(na), ip);
    refresh();
  });
}
