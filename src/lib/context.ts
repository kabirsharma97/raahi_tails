import "server-only";
import { redirect } from "next/navigation";
import { authorize, getCurrentProperty, requireAnyPermission, requirePermission } from "@/lib/auth/dal";
import { AppError } from "@/lib/errors";
import { requestContext } from "@/lib/actions";
import type { Permission } from "@/lib/rbac/permissions";

/** For server actions: authorise, resolve the current property, capture client IP. */
export async function actionContext(permission: Permission) {
  const auth = await authorize(permission);
  const property = await getCurrentProperty(auth.user.businessId);
  if (!property) throw new AppError("No property is configured.");
  return { auth, user: auth.user, property, propertyId: property.id, ip: (await requestContext()).ip };
}

/** For pages: redirect when not signed in / not permitted. */
export async function pageContext(permission: Permission) {
  const auth = await requirePermission(permission);
  const property = await getCurrentProperty(auth.user.businessId);
  if (!property) redirect("/forbidden");
  return { auth, user: auth.user, property, propertyId: property.id };
}

/** Like pageContext, but any one of the permissions is enough. */
export async function pageContextAny(permissions: Permission[]) {
  const auth = await requireAnyPermission(permissions);
  const property = await getCurrentProperty(auth.user.businessId);
  if (!property) redirect("/forbidden");
  return { auth, user: auth.user, property, propertyId: property.id };
}
