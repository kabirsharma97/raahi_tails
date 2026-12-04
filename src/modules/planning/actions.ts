"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import { createScenarioSchema, saveScenarioSchema, type CreateScenarioInput, type SaveScenarioInput } from "./schema";
import * as svc from "./service";

const refresh = () => revalidatePath("/planning", "layout");
const id = z.string().min(1);

export async function createScenarioAction(v: CreateScenarioInput) {
  return run(async () => {
    const { auth, user, property, ip } = await actionContext("planning.manage");
    const s = await svc.createScenario(user, { propertyId: property.id, minCashReserve: property.minCashReserve.toFixed(2), canSeeLease: auth.can("lease.view"), canSeeInvestment: auth.can("investment.view") }, createScenarioSchema.parse(v), ip);
    refresh();
    return { id: s.id };
  });
}
export async function saveScenarioAction(sid: string, v: SaveScenarioInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("planning.manage"); await svc.saveScenario(user, propertyId, id.parse(sid), saveScenarioSchema.parse(v), ip); refresh(); }); }
export async function archiveScenarioAction(sid: string) { return run(async () => { const { user, propertyId, ip } = await actionContext("planning.manage"); await svc.archiveScenario(user, propertyId, id.parse(sid), ip); refresh(); }); }
