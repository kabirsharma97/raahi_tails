"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import { taxRateSchema, type TaxRateInput } from "./schema";
import { createTaxRate, setTaxRateActive } from "./service";

export async function createTaxRateAction(values: TaxRateInput) {
  return run(async () => { const { user, propertyId, ip } = await actionContext("settings.manage"); await createTaxRate(user, propertyId, taxRateSchema.parse(values), ip); revalidatePath("/settings"); });
}
export async function setTaxRateActiveAction(id: string, active: boolean) {
  return run(async () => { const { user, propertyId, ip } = await actionContext("settings.manage"); await setTaxRateActive(user, propertyId, z.string().min(1).parse(id), z.boolean().parse(active), ip); revalidatePath("/settings"); });
}
