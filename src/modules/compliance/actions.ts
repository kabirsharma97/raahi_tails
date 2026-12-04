"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import * as S from "./schema";
import * as svc from "./service";

const id = z.string().min(1);
const refresh = () => { revalidatePath("/compliance", "layout"); revalidatePath("/"); };
const ctx = () => actionContext("compliance.manage");

export async function createItemAction(v: S.ComplianceInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); const c = await svc.createItem(user, propertyId, S.complianceSchema.parse(v), ip); refresh(); return { id: c.id }; }); }
export async function updateItemAction(cid: string, v: S.ComplianceInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.updateItem(user, propertyId, id.parse(cid), S.complianceSchema.parse(v), ip); refresh(); }); }
export async function archiveItemAction(cid: string) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.archiveItem(user, propertyId, id.parse(cid), ip); refresh(); }); }
export async function addStarterItemsAction() { return run(async () => { const { user, propertyId, ip } = await ctx(); const n = await svc.addStarterItems(user, propertyId, ip); refresh(); return { added: n }; }); }
export async function inspectionDoneAction(cid: string, v: S.DoneInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.markInspectionDone(user, propertyId, id.parse(cid), S.doneSchema.parse(v), ip); refresh(); }); }
export async function createRecurringAction(v: S.RecurringInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.createRecurring(user, propertyId, S.recurringSchema.parse(v), ip); refresh(); }); }
export async function recurringDoneAction(tid: string, v: S.DoneInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.markRecurringDone(user, propertyId, id.parse(tid), S.doneSchema.parse(v), ip); refresh(); }); }
export async function deactivateRecurringAction(tid: string) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.deactivateRecurring(user, propertyId, id.parse(tid), ip); refresh(); }); }
