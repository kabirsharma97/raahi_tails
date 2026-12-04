"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import * as S from "./schema";
import * as svc from "./service";

const id = z.string().min(1);
const refresh = () => { revalidatePath("/inventory", "layout"); revalidatePath("/cafe", "layout"); revalidatePath("/ledger", "layout"); };
const ctx = () => actionContext("inventory.manage");

export async function createItemAction(v: S.ItemInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.createItem(user, propertyId, S.itemSchema.parse(v), ip); refresh(); }); }
export async function updateItemAction(iid: string, v: S.ItemInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.updateItem(user, propertyId, id.parse(iid), S.itemSchema.parse(v), ip); refresh(); }); }
export async function archiveItemAction(iid: string) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.archiveItem(user, propertyId, id.parse(iid), ip); refresh(); }); }
export async function recordPurchaseAction(v: S.PurchaseInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.recordPurchase(user, propertyId, S.purchaseSchema.parse(v), ip); refresh(); }); }
export async function voidPurchaseAction(pid: string, v: S.VoidInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.voidPurchase(user, propertyId, id.parse(pid), S.voidSchema.parse(v), ip); refresh(); }); }
export async function recordWastageAction(v: S.WastageInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.recordWastage(user, propertyId, S.wastageSchema.parse(v), ip); refresh(); }); }
export async function recordCountAction(v: S.CountInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); const r = await svc.recordCount(user, propertyId, S.countSchema.parse(v), ip); refresh(); return r; }); }
