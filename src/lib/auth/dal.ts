import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { readSession } from "./session";
import { assertCan, can, type Permission, type Principal } from "@/lib/rbac/permissions";

/**
 * Data Access Layer: every server component / action / route handler gets identity from here.
 * Proxy (proxy.ts) is only an optimistic redirect; THIS is the real gate.
 */
export const getAuth = cache(async () => {
  const session = await readSession();
  if (!session) return null;
  const u = session.user;
  const principal: Principal = { id: u.id, role: u.role, grants: u.grants.map((g) => g.permission) };
  return {
    user: { id: u.id, name: u.name, email: u.email, role: u.role, businessId: u.businessId },
    principal,
    can: (p: Permission) => can(principal, p),
  };
});

export async function requireAuth() {
  const auth = await getAuth();
  if (!auth) redirect("/login");
  return auth;
}

/** Page-level guard: unauthenticated → /login, unauthorised → /forbidden. */
export async function requirePermission(permission: Permission) {
  const auth = await requireAuth();
  if (!can(auth.principal, permission)) redirect("/forbidden");
  return auth;
}

/** Page guard that accepts any one of several permissions (e.g. view, or record-only). */
export async function requireAnyPermission(permissions: Permission[]) {
  const auth = await requireAuth();
  if (!permissions.some((p) => can(auth.principal, p))) redirect("/forbidden");
  return auth;
}

/** Action-level guard: throws ForbiddenError (mapped to a safe message by safeAction). */
export async function authorize(permission: Permission) {
  const auth = await getAuth();
  if (!auth) throw new Error("Not signed in");
  assertCan(auth.principal, permission);
  return auth;
}

/** Single-property today; the lookup is isolated so multi-property switching is a local change later. */
export const getCurrentProperty = cache(async (businessId: string) => {
  return db.property.findFirst({ where: { businessId }, orderBy: { createdAt: "asc" } });
});
