"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run, requestContext } from "@/lib/actions";
import { authorize, getCurrentProperty } from "@/lib/auth/dal";
import { AppError } from "@/lib/errors";
import { setStage, updateProperty } from "./service";
import { propertySettingsSchema, type PropertySettingsInput } from "./schema";

async function ctx() {
  const auth = await authorize("settings.manage");
  const property = await getCurrentProperty(auth.user.businessId);
  if (!property) throw new AppError("No property configured.");
  return { auth, property, ip: (await requestContext()).ip };
}

export async function updatePropertyAction(values: PropertySettingsInput) {
  return run(async () => {
    const { auth, property, ip } = await ctx();
    await updateProperty(auth.user, property.id, propertySettingsSchema.parse(values), ip);
    revalidatePath("/", "layout");
  });
}

export async function setStageAction(stage: "SETUP" | "LIVE") {
  return run(async () => {
    const parsed = z.enum(["SETUP", "LIVE"]).parse(stage);
    const { auth, property, ip } = await ctx();
    await setStage(auth.user, property.id, parsed, ip);
    revalidatePath("/", "layout");
  });
}
