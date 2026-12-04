/** Creates (if needed) and migrates a separate test database next to the dev one. Never touches dev data. */
import "dotenv/config";
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

export function testDatabaseUrl(): string {
  const url = new URL(process.env.DATABASE_URL ?? "");
  const name = url.pathname.replace(/^\//, "");
  if (!name) throw new Error("DATABASE_URL has no database name");
  if (!name.endsWith("_test")) url.pathname = `/${name}_test`; // already pointing at the test DB: idempotent
  return url.toString();
}

async function main() {
  const test = new URL(testDatabaseUrl());
  const dbName = test.pathname.slice(1);
  const admin = new PrismaClient();
  const exists = await admin.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*)::bigint AS n FROM pg_database WHERE datname = '${dbName.replace(/'/g, "''")}'`);
  if (Number(exists[0].n) === 0) await admin.$executeRawUnsafe(`CREATE DATABASE "${dbName.replace(/"/g, "")}"`);
  await admin.$disconnect();
  execSync("pnpm exec prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: test.toString() } });
}

if (process.argv[1]?.endsWith("prepare-test-db.ts")) main().catch((e) => { console.error(e); process.exit(1); });
