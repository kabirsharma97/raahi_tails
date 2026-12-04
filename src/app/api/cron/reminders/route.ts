import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { syncReminders } from "@/modules/reminders/service";

/** Idempotent reminder refresh for schedulers. Disabled unless CRON_SECRET is configured. */
export async function GET(req: Request) {
  const secret = env().CRON_SECRET;
  if (!secret) return new NextResponse("Not found", { status: 404 });
  const given = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(secret);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return new NextResponse("Unauthorized", { status: 401 });
  const properties = await db.property.findMany({ select: { id: true } });
  for (const p of properties) await syncReminders(p.id);
  return NextResponse.json({ ok: true, properties: properties.length });
}
