"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import { blockSchema, unitSchema, unitTypeSchema, type BlockInput, type UnitInput, type UnitTypeInput } from "./schema";
import * as svc from "./service";

const id = z.string().min(1);
const refresh = () => { revalidatePath("/accommodation"); revalidatePath("/bookings", "layout"); };
const manage = () => actionContext("accommodation.manage");

export async function createUnitTypeAction(v: UnitTypeInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.createUnitType(user, propertyId, unitTypeSchema.parse(v), ip); refresh(); }); }
export async function updateUnitTypeAction(tid: string, v: UnitTypeInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.updateUnitType(user, propertyId, id.parse(tid), unitTypeSchema.parse(v), ip); refresh(); }); }
export async function createUnitAction(v: UnitInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.createUnit(user, propertyId, unitSchema.parse(v), ip); refresh(); }); }
export async function deactivateUnitAction(uid: string) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.deactivateUnit(user, propertyId, id.parse(uid), ip); refresh(); }); }
export async function setUnitStatusAction(uid: string, status: string) { return run(async () => { const { user, propertyId, ip } = await actionContext("accommodation.update_status"); await svc.setUnitStatus(user, propertyId, id.parse(uid), { status }, ip); refresh(); }); }
export async function createBlockAction(v: BlockInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.createBlock(user, propertyId, blockSchema.parse(v), ip); refresh(); }); }
export async function removeBlockAction(bid: string) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.removeBlock(user, propertyId, id.parse(bid), ip); refresh(); }); }
