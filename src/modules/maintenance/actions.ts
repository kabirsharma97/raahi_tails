"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import * as S from "./schema";
import * as svc from "./service";

const id = z.string().min(1);
const refresh = () => { revalidatePath("/maintenance", "layout"); revalidatePath("/"); };

export async function createTicketAction(v: S.TicketInput) { return run(async () => { const { user, propertyId, ip, auth } = await actionContext("maintenance.view"); await svc.createTicket(user, propertyId, S.ticketSchema.parse(v), auth.can("maintenance.manage"), ip); refresh(); }); }
export async function updateTicketAction(tid: string, v: S.TicketUpdateInput) { return run(async () => { const { user, propertyId, ip, auth } = await actionContext("maintenance.update_assigned"); await svc.updateTicket(user, propertyId, id.parse(tid), S.ticketUpdateSchema.parse(v), auth.can("maintenance.manage"), ip); refresh(); }); }
export async function recordIncidentAction(v: S.IncidentInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("maintenance.view"); await svc.recordIncident(user, propertyId, S.incidentSchema.parse(v), ip); refresh(); }); }
export async function setSafetyItemAction(v: S.SafetyInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("maintenance.manage"); await svc.setSafetyItem(user, propertyId, S.safetySchema.parse(v), ip); refresh(); }); }
