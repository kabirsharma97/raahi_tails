import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";

type Tx = Prisma.TransactionClient | PrismaClient;

export interface AuditEntry {
  actorId?: string | null;
  businessId?: string | null;
  propertyId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  meta?: Record<string, unknown>;
  ip?: string | null;
}

const SENSITIVE_KEYS = new Set(["passwordHash", "tokenHash", "password", "token"]);
function redact(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(redact);
  if (v && typeof v === "object" && !(v instanceof Date)) {
    return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, SENSITIVE_KEYS.has(k) ? "[redacted]" : redact(x)]));
  }
  return v;
}

/** Pass the surrounding transaction client so the audit row commits atomically with the change. */
export async function audit(tx: Tx, e: AuditEntry) {
  await tx.auditLog.create({
    data: {
      actorId: e.actorId ?? null,
      businessId: e.businessId ?? null,
      propertyId: e.propertyId ?? null,
      action: e.action,
      entityType: e.entityType,
      entityId: e.entityId ?? null,
      before: e.before === undefined ? undefined : (redact(e.before) as Prisma.InputJsonValue),
      after: e.after === undefined ? undefined : (redact(e.after) as Prisma.InputJsonValue),
      meta: e.meta ? (redact(e.meta) as Prisma.InputJsonValue) : undefined,
      ip: e.ip ?? null,
    },
  });
}
