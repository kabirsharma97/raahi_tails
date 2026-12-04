"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { authorize, getCurrentProperty } from "@/lib/auth/dal";
import { AppError } from "@/lib/errors";
import { requestContext } from "@/lib/actions";
import { resolveReminder } from "./service";

export async function resolveReminderAction(id: string, status: "DONE" | "DISMISSED") {
  return run(async () => {
    // Reminders concern compliance/lease/tasks; any user who can see the overview may clear their own reminders only if they can manage one of those areas.
    const auth = await authorize("overview.view");
    if (!auth.can("lease.manage") && !auth.can("compliance.manage") && !auth.can("maintenance.manage")) throw new AppError("You don't have permission to resolve reminders.");
    const property = await getCurrentProperty(auth.user.businessId);
    if (!property) throw new AppError("No property is configured.");
    await resolveReminder(auth.user, property.id, z.string().min(1).parse(id), z.enum(["DONE", "DISMISSED"]).parse(status), (await requestContext()).ip);
    revalidatePath("/", "layout");
  });
}
