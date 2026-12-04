"use server";

import { revalidatePath } from "next/cache";
import { run, requestContext } from "@/lib/actions";
import { authorize } from "@/lib/auth/dal";
import { roleSchema, inviteUserSchema, type InviteUserInput } from "./schema";
import { changeRole, inviteUser, reissueLink, setStatus } from "./service";
import { z } from "zod";

const id = z.string().min(1);

export async function inviteUserAction(values: InviteUserInput) {
  return run(async () => {
    const { user } = await authorize("users.manage");
    const r = await inviteUser(user, inviteUserSchema.parse(values), (await requestContext()).ip);
    revalidatePath("/settings");
    return { link: r.link };
  });
}

export async function reissueLinkAction(userId: string) {
  return run(async () => {
    const { user } = await authorize("users.manage");
    return reissueLink(user, id.parse(userId), (await requestContext()).ip);
  });
}

export async function changeRoleAction(userId: string, role: string) {
  return run(async () => {
    const { user } = await authorize("users.manage");
    await changeRole(user, id.parse(userId), roleSchema.parse(role), (await requestContext()).ip);
    revalidatePath("/settings");
  });
}

export async function setUserDisabledAction(userId: string, disabled: boolean) {
  return run(async () => {
    const { user } = await authorize("users.manage");
    await setStatus(user, id.parse(userId), z.boolean().parse(disabled), (await requestContext()).ip);
    revalidatePath("/settings");
  });
}
