import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** Liveness/readiness for uptime monitors and container health checks. Reveals nothing but up/down. */
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
