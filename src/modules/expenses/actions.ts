"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import { journalSchema, opexSchema, reasonSchema, type JournalInput, type OpexInput, type ReasonInput } from "./schema";
import * as svc from "./service";
import * as ledger from "@/modules/ledger/queries";

const id = z.string().min(1);
const refresh = () => { revalidatePath("/ledger", "layout"); revalidatePath("/"); };

export async function recordExpenseAction(v: OpexInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("ledger.record"); await svc.recordExpense(user, propertyId, opexSchema.parse(v), ip); refresh(); }); }
export async function voidExpenseAction(eid: string, v: ReasonInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("ledger.manage"); await svc.voidExpense(user, propertyId, id.parse(eid), reasonSchema.parse(v), ip); refresh(); }); }
export async function postJournalAction(v: JournalInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("ledger.manage"); await ledger.postJournal(user, propertyId, journalSchema.parse(v), ip); refresh(); }); }
export async function reverseJournalAction(tid: string, v: ReasonInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("ledger.manage"); await ledger.reverseJournal(user, propertyId, id.parse(tid), reasonSchema.parse(v), ip); refresh(); }); }
