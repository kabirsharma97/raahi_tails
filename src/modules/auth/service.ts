import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { dummyHash, hashPassword, verifyPassword } from "@/lib/auth/password";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { createSession } from "@/lib/auth/session";

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
export const INVITE_TTL_HOURS = 72;

export type LoginResult = { ok: true } | { ok: false; message: string };
const GENERIC = "Invalid email or password, or the account is temporarily locked.";

export async function login(email: string, password: string, ctx: { ip?: string | null; userAgent?: string | null }): Promise<LoginResult> {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || !user.passwordHash) {
    await verifyPassword(await dummyHash(), password); // equalise timing
    await audit(db, { action: "LOGIN_FAILED", entityType: "User", meta: { reason: "unknown_or_unset" }, ip: ctx.ip });
    return { ok: false, message: GENERIC };
  }
  if (user.status !== "ACTIVE" || (user.lockedUntil && user.lockedUntil > new Date())) {
    await audit(db, { actorId: user.id, action: "LOGIN_FAILED", entityType: "User", entityId: user.id, meta: { reason: "inactive_or_locked" }, ip: ctx.ip });
    return { ok: false, message: GENERIC };
  }
  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    const failed = user.failedLogins + 1;
    const lock = failed >= MAX_FAILED;
    await db.user.update({
      where: { id: user.id },
      data: { failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null },
    });
    await audit(db, { actorId: user.id, action: lock ? "ACCOUNT_LOCKED" : "LOGIN_FAILED", entityType: "User", entityId: user.id, ip: ctx.ip });
    return { ok: false, message: GENERIC };
  }
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await createSession(user.id, ctx);
  await audit(db, { actorId: user.id, businessId: user.businessId, action: "LOGIN", entityType: "User", entityId: user.id, ip: ctx.ip });
  return { ok: true };
}

/** Issue a one-time token (invite or reset). Previous unused tokens of the same user are voided. */
export async function issueUserToken(userId: string, kind: "INVITE" | "PASSWORD_RESET", createdById: string | null) {
  const token = generateToken();
  await db.$transaction([
    db.userToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
    db.userToken.create({
      data: { userId, kind, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + INVITE_TTL_HOURS * 3_600_000), createdById },
    }),
  ]);
  return token;
}

export async function describeToken(token: string) {
  const t = await db.userToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!t || t.usedAt || t.expiresAt < new Date()) return null;
  return { kind: t.kind, name: t.user.name, email: t.user.email };
}

/** Set the password using a one-time token. Single use; revokes all existing sessions. */
export async function completePasswordSetup(token: string, password: string, ip?: string | null): Promise<LoginResult> {
  const passwordHash = await hashPassword(password);
  return db.$transaction(async (tx) => {
    const t = await tx.userToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
    if (!t || t.usedAt || t.expiresAt < new Date() || t.user.status === "DISABLED") {
      return { ok: false as const, message: "This link is invalid or has expired. Ask the owner for a new one." };
    }
    // Atomic claim: only one concurrent request can flip usedAt from null.
    const claimed = await tx.userToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) return { ok: false as const, message: "This link has already been used." };
    await tx.user.update({
      where: { id: t.userId },
      data: { passwordHash, status: "ACTIVE", passwordChangedAt: new Date(), failedLogins: 0, lockedUntil: null },
    });
    await tx.session.deleteMany({ where: { userId: t.userId } });
    await audit(tx, { actorId: t.userId, businessId: t.user.businessId, action: t.kind === "INVITE" ? "PASSWORD_SET" : "PASSWORD_RESET", entityType: "User", entityId: t.userId, ip });
    return { ok: true as const };
  });
}
