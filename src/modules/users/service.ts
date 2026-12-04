import "server-only";
import type { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { issueUserToken } from "@/modules/auth/service";
import { inviteUserSchema, type InviteUserInput } from "./schema";

export function setupLink(token: string) {
  return `${env().APP_URL}/setup-password?token=${encodeURIComponent(token)}`;
}

export async function listUsers(businessId: string) {
  return db.user.findMany({
    where: { businessId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, role: true, status: true, lastLoginAt: true, createdAt: true },
  });
}

/** Creates an INVITED user and a one-time setup link (no email service yet — owner shares the link). */
export async function inviteUser(actor: { id: string; businessId: string }, raw: InviteUserInput, ip?: string | null) {
  const input = inviteUserSchema.parse(raw);
  const existing = await db.user.findUnique({ where: { email: input.email } });
  if (existing) throw new AppError("A user with this email already exists.");
  const user = await db.user.create({ data: { ...input, businessId: actor.businessId } });
  const token = await issueUserToken(user.id, "INVITE", actor.id);
  await audit(db, { actorId: actor.id, businessId: actor.businessId, action: "CREATE", entityType: "User", entityId: user.id, after: { email: user.email, role: user.role }, ip });
  return { userId: user.id, link: setupLink(token) };
}

export async function reissueLink(actor: { id: string; businessId: string }, userId: string, ip?: string | null) {
  const user = await db.user.findFirst({ where: { id: userId, businessId: actor.businessId } });
  if (!user) throw new AppError("User not found.");
  const token = await issueUserToken(user.id, user.passwordHash ? "PASSWORD_RESET" : "INVITE", actor.id);
  await audit(db, { actorId: actor.id, businessId: actor.businessId, action: "ISSUE_LINK", entityType: "User", entityId: user.id, ip });
  return { link: setupLink(token) };
}

async function activeOwnerCount(tx: Pick<typeof db, "user">, businessId: string) {
  return tx.user.count({ where: { businessId, role: "OWNER", status: { not: "DISABLED" } } });
}

export async function changeRole(actor: { id: string; businessId: string }, userId: string, role: Role, ip?: string | null) {
  await db.$transaction(async (tx) => {
    const user = await tx.user.findFirst({ where: { id: userId, businessId: actor.businessId } });
    if (!user) throw new AppError("User not found.");
    if (user.role === "OWNER" && role !== "OWNER" && (await activeOwnerCount(tx, actor.businessId)) <= 1) {
      throw new AppError("There must always be at least one active owner.");
    }
    await tx.user.update({ where: { id: userId }, data: { role } });
    await tx.session.deleteMany({ where: { userId } }); // force re-evaluation of access
    await audit(tx, { actorId: actor.id, businessId: actor.businessId, action: "UPDATE", entityType: "User", entityId: userId, before: { role: user.role }, after: { role }, ip });
  });
}

export async function setStatus(actor: { id: string; businessId: string }, userId: string, disabled: boolean, ip?: string | null) {
  await db.$transaction(async (tx) => {
    const user = await tx.user.findFirst({ where: { id: userId, businessId: actor.businessId } });
    if (!user) throw new AppError("User not found.");
    if (disabled) {
      if (user.id === actor.id) throw new AppError("You can't disable your own account.");
      if (user.role === "OWNER" && (await activeOwnerCount(tx, actor.businessId)) <= 1) throw new AppError("There must always be at least one active owner.");
    }
    const status = disabled ? "DISABLED" : user.passwordHash ? "ACTIVE" : "INVITED";
    await tx.user.update({ where: { id: userId }, data: { status } });
    if (disabled) await tx.session.deleteMany({ where: { userId } });
    await audit(tx, { actorId: actor.id, businessId: actor.businessId, action: "UPDATE", entityType: "User", entityId: userId, before: { status: user.status }, after: { status }, ip });
  });
}
