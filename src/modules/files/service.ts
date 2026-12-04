import "server-only";
import { createId } from "@paralleldrive/cuid2";
import path from "node:path";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { storage } from "@/lib/storage";
import type { Permission } from "@/lib/rbac/permissions";

export const MAX_BYTES = 10 * 1024 * 1024;

/** Which permissions guard files attached to each kind of record. */
export const ENTITY_PERMISSIONS: Record<string, { view: Permission; manage: Permission }> = {
  CandidateProperty: { view: "scouting.view", manage: "scouting.manage" },
  Lease: { view: "lease.view", manage: "lease.manage" },
  ComplianceItem: { view: "compliance.view", manage: "compliance.manage" },
  SetupExpense: { view: "investment.view", manage: "investment.manage" },
};

const TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  "application/pdf": { ext: "pdf", magic: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/webp": { ext: "webp", magic: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
};
export const ACCEPT = Object.keys(TYPES).join(",");

async function assertEntityInProperty(entityType: string, entityId: string, propertyId: string) {
  const where = { id: entityId, propertyId };
  const found =
    entityType === "CandidateProperty" ? await db.candidateProperty.findFirst({ where, select: { id: true } })
    : entityType === "Lease" ? await db.lease.findFirst({ where, select: { id: true } })
    : entityType === "ComplianceItem" ? await db.complianceItem.findFirst({ where, select: { id: true } })
    : entityType === "SetupExpense" ? await db.setupExpense.findFirst({ where, select: { id: true } })
    : null;
  if (!found) throw new AppError("The record this file belongs to was not found.");
}

export async function uploadAttachment(actor: { id: string }, propertyId: string, input: { entityType: string; entityId: string; docType: string | null; file: File }, ip?: string | null) {
  if (!ENTITY_PERMISSIONS[input.entityType]) throw new AppError("Files cannot be attached to this kind of record.");
  await assertEntityInProperty(input.entityType, input.entityId, propertyId);
  const { file } = input;
  if (file.size === 0) throw new AppError("The file is empty.");
  if (file.size > MAX_BYTES) throw new AppError("File is too large (maximum 10 MB).");
  const spec = TYPES[file.type];
  if (!spec) throw new AppError("Only PDF, JPEG, PNG or WebP files are allowed.");
  const data = Buffer.from(await file.arrayBuffer());
  if (!spec.magic(data)) throw new AppError("The file content does not match its type.");
  const fileName = path.basename(file.name).replace(/[^\w.\- ()]/g, "_").slice(0, 120) || `file.${spec.ext}`;
  const storageKey = `${propertyId}/${input.entityType}/${createId()}.${spec.ext}`;
  await storage().put(storageKey, data);
  const row = await db.attachment.create({
    data: { propertyId, entityType: input.entityType, entityId: input.entityId, docType: input.docType, fileName, mimeType: file.type, sizeBytes: file.size, storageKey, uploadedById: actor.id },
  });
  await audit(db, { actorId: actor.id, propertyId, action: "UPLOAD", entityType: "Attachment", entityId: row.id, meta: { entityType: input.entityType, entityId: input.entityId, docType: input.docType, fileName, size: file.size }, ip });
  return row;
}

export async function listAttachments(propertyId: string, entityType: string, entityId: string) {
  return db.attachment.findMany({ where: { propertyId, entityType, entityId, deletedAt: null }, orderBy: { createdAt: "desc" } });
}

/** Soft delete: the row and the bytes are kept for audit; the file just stops being listed/served. */
export async function deleteAttachment(actor: { id: string }, propertyId: string, id: string, ip?: string | null) {
  const a = await db.attachment.findFirst({ where: { id, propertyId, deletedAt: null } });
  if (!a) throw new AppError("File not found.");
  await db.attachment.update({ where: { id }, data: { deletedAt: new Date() } });
  await audit(db, { actorId: actor.id, propertyId, action: "DELETE", entityType: "Attachment", entityId: id, before: { fileName: a.fileName, entityType: a.entityType, entityId: a.entityId }, ip });
  return a;
}
