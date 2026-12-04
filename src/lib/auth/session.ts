import "server-only";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { generateToken, hashToken } from "./tokens";

const SESSION_DAYS = 7;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

function cookieName() {
  // __Host- prefix pins the cookie to this origin over HTTPS (requires Secure + Path=/).
  return env().NODE_ENV === "production" ? "__Host-raahi_session" : "raahi_session";
}

export async function createSession(userId: string, ctx: { ip?: string | null; userAgent?: string | null }) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt, ip: ctx.ip ?? null, userAgent: ctx.userAgent?.slice(0, 255) ?? null },
  });
  (await cookies()).set(cookieName(), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env().NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

/** Resolve the current session → user. Returns null if absent/expired/disabled. */
export async function readSession() {
  const token = (await cookies()).get(cookieName())?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { grants: true } } },
  });
  if (!session || session.expiresAt < new Date() || session.user.status !== "ACTIVE") return null;
  if (Date.now() - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  return session;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(cookieName())?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(cookieName());
}

export function sessionCookieName() {
  return cookieName();
}
