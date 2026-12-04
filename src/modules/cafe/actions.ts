"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import * as S from "./schema";
import * as svc from "./service";

const id = z.string().min(1);
const refresh = () => { revalidatePath("/cafe", "layout"); revalidatePath("/inventory", "layout"); revalidatePath("/ledger", "layout"); revalidatePath("/"); };
const manage = () => actionContext("cafe.manage");

export async function createMenuItemAction(v: S.MenuItemInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.createMenuItem(user, propertyId, S.menuItemSchema.parse(v), ip); refresh(); }); }
export async function updateMenuItemAction(mid: string, v: S.MenuItemInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.updateMenuItem(user, propertyId, id.parse(mid), S.menuItemSchema.parse(v), ip); refresh(); }); }
export async function setMenuItemActiveAction(mid: string, active: boolean) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.setMenuItemActive(user, propertyId, id.parse(mid), active, ip); refresh(); }); }
export async function saveRecipeAction(mid: string, v: S.RecipeInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.saveRecipe(user, propertyId, id.parse(mid), S.recipeSchema.parse(v), ip); refresh(); }); }
export async function recordSaleAction(v: S.SaleInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("cafe.record_sales"); const r = await svc.recordSale(user, propertyId, S.saleSchema.parse(v), ip); refresh(); return r; }); }
export async function voidSaleAction(sid: string, v: S.VoidInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.voidSale(user, propertyId, id.parse(sid), S.voidSchema.parse(v), ip); refresh(); }); }
