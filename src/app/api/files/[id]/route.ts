import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuth, getCurrentProperty } from "@/lib/auth/dal";
import { can } from "@/lib/rbac/permissions";
import { storage } from "@/lib/storage";
import { ENTITY_PERMISSIONS } from "@/modules/files/service";
import { audit } from "@/lib/audit/log";

/** Authenticated, permission-checked, property-scoped file download. Files are never served from /public. */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/[id]">) {
  const { id } = await ctx.params;
  const auth = await getAuth();
  if (!auth) return new NextResponse("Unauthorized", { status: 401 });
  const property = await getCurrentProperty(auth.user.businessId);
  const att = await db.attachment.findFirst({ where: { id, deletedAt: null, propertyId: property?.id ?? "-" } });
  const perm = att && ENTITY_PERMISSIONS[att.entityType];
  // Same response for "missing" and "not allowed": don't reveal which files exist.
  if (!att || !perm || !can(auth.principal, perm.view)) return new NextResponse("Not found", { status: 404 });
  const data = await storage().get(att.storageKey);
  await audit(db, { actorId: auth.user.id, propertyId: att.propertyId, action: "DOWNLOAD", entityType: "Attachment", entityId: att.id });
  const inline = att.mimeType === "application/pdf" || att.mimeType.startsWith("image/");
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": att.mimeType,
      "Content-Length": String(data.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${att.fileName.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
      "Cache-Control": "private, no-store",
    },
  });
}
