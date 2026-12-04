"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import * as S from "./schema";
import * as svc from "./service";

const id = z.string().min(1);
const refresh = () => { revalidatePath("/investment", "layout"); revalidatePath("/"); };
const ctx = () => actionContext("investment.manage");

export async function createPartnerAction(v: S.PartnerInput) { return run(async () => { const { user, propertyId, ip, auth } = await ctx(); const p = S.partnerSchema.parse(v); await svc.createPartner(user, propertyId, auth.can("owner.personal") ? p : { ...p, agreementNote: "" }, ip); refresh(); }); }
export async function createFundingAction(v: S.FundingInput) {
  return run(async () => { const { user, propertyId, ip, auth } = await ctx(); const f = S.fundingSchema.parse(v); await svc.createFunding(user, propertyId, auth.can("owner.personal") ? f : { ...f, personalNote: "" }, ip); refresh(); });
}
export async function archiveFundingAction(fid: string) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.archiveFunding(user, propertyId, id.parse(fid), ip); refresh(); }); }
export async function createReceiptAction(v: S.ReceiptInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.createReceipt(user, propertyId, S.receiptSchema.parse(v), ip); refresh(); }); }
export async function voidReceiptAction(rid: string, v: S.VoidInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.voidReceipt(user, propertyId, id.parse(rid), S.voidSchema.parse(v), ip); refresh(); }); }
export async function saveBudgetAction(v: S.BudgetInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.saveBudget(user, propertyId, S.budgetSchema.parse(v), ip); refresh(); }); }
export async function createExpenseAction(v: S.ExpenseInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); const e = await svc.createExpense(user, propertyId, S.expenseSchema.parse(v), ip); refresh(); return { id: e.id }; }); }
export async function updateExpenseAction(eid: string, v: S.ExpenseInput & { reason: string }) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.updateExpense(user, propertyId, id.parse(eid), { ...S.expenseSchema.parse(v), reason: v.reason }, ip); refresh(); }); }
export async function voidExpenseAction(eid: string, v: S.VoidInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.voidExpense(user, propertyId, id.parse(eid), S.voidSchema.parse(v), ip); refresh(); }); }
export async function updateAssetAction(aid: string, v: S.AssetInput) { return run(async () => { const { user, propertyId, ip } = await ctx(); await svc.updateAsset(user, propertyId, id.parse(aid), S.assetSchema.parse(v), ip); refresh(); }); }
