"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { ENTITY_PERMISSIONS, deleteAttachment, uploadAttachment } from "./service";

export async function uploadAttachmentAction(formData: FormData) {
  return run(async () => {
    const entityType = z.string().min(1).parse(formData.get("entityType"));
    const entityId = z.string().min(1).parse(formData.get("entityId"));
    const docTypeRaw = formData.get("docType");
    const docType = typeof docTypeRaw === "string" && docTypeRaw ? docTypeRaw.slice(0, 60) : null;
    const file = formData.get("file");
    if (!(file instanceof File)) throw new AppError("Choose a file to upload.");
    const perm = ENTITY_PERMISSIONS[entityType];
    if (!perm) throw new AppError("Files cannot be attached to this kind of record.");
    const { user, propertyId, ip } = await actionContext(perm.manage);
    await uploadAttachment(user, propertyId, { entityType, entityId, docType, file }, ip);
    revalidatePath("/", "layout");
  });
}

export async function deleteAttachmentAction(id: string) {
  return run(async () => {
    const att = await db.attachment.findUnique({ where: { id: z.string().min(1).parse(id) } });
    const perm = att && ENTITY_PERMISSIONS[att.entityType];
    if (!att || !perm) throw new AppError("File not found.");
    const { user, propertyId, ip } = await actionContext(perm.manage);
    await deleteAttachment(user, propertyId, id, ip);
    revalidatePath("/", "layout");
  });
}
