import "server-only";
import { headers } from "next/headers";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { ForbiddenError } from "@/lib/rbac/permissions";

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; message: string; fieldErrors?: Record<string, string[] | undefined> };

/** Wrap a server action body: maps validation/permission/known errors to safe results. */
export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof ZodError) {
      return { ok: false, message: "Please correct the highlighted fields.", fieldErrors: e.flatten().fieldErrors };
    }
    if (e instanceof ForbiddenError) return { ok: false, message: "You don't have permission to do that." };
    if (e instanceof AppError) return { ok: false, message: e.message };
    // Next.js redirect()/notFound() signal via thrown errors — let them propagate.
    if (e instanceof Error && (e as { digest?: string }).digest?.startsWith("NEXT_")) throw e;
    console.error("[action error]", e);
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}

export async function requestContext() {
  const h = await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null,
    userAgent: h.get("user-agent"),
  };
}
