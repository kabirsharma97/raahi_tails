"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import { clausesSchema, leaseSchema, type ClausesInput, type LeaseInput } from "./schema";
import * as svc from "./service";

const refresh = () => { revalidatePath("/lease", "layout"); revalidatePath("/"); };

export async function createLeaseAction(v: LeaseInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("lease.manage"); const l = await svc.createLease(user, propertyId, leaseSchema.parse(v), ip); refresh(); return { id: l.id }; }); }
export async function updateLeaseAction(id: string, v: LeaseInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("lease.manage"); await svc.updateLease(user, propertyId, z.string().min(1).parse(id), leaseSchema.parse(v), ip); refresh(); }); }
export async function saveClausesAction(id: string, v: ClausesInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("lease.manage"); await svc.saveClauses(user, propertyId, z.string().min(1).parse(id), clausesSchema.parse(v), ip); refresh(); }); }
