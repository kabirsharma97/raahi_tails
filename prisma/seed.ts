/**
 * Idempotent seed: creates the business, the first property and ONE owner account.
 * No password is read from or written to the environment. The owner receives a one-time
 * setup link (printed once to this console) and chooses their own password.
 *
 * Run: pnpm db:seed
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { generateToken, hashTokenWith } from "../src/lib/auth/token-core";
import { DEFAULT_CHART } from "../src/domain/ledger/chart";

const db = new PrismaClient();

function required(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing ${name} in .env (see .env.example)`);
  return v;
}

async function main() {
  const email = required("SEED_OWNER_EMAIL").toLowerCase();
  const secret = required("APP_SECRET");
  if (secret.length < 32) throw new Error("APP_SECRET must be at least 32 characters");
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const ownerName = process.env.SEED_OWNER_NAME?.trim() || "Owner";
  const propertyName = process.env.SEED_PROPERTY_NAME?.trim() || "Raahi Tails";

  let business = await db.business.findFirst({ orderBy: { createdAt: "asc" } });
  if (!business) business = await db.business.create({ data: { name: propertyName } });

  const property = await db.property.findFirst({ where: { businessId: business.id } });
  if (!property) {
    await db.property.create({ data: { businessId: business.id, name: propertyName, district: process.env.SEED_PROPERTY_DISTRICT?.trim() || null } });
    console.log(`✔ Created property "${propertyName}" (stage: SETUP)`);
  }

  // Default chart of accounts (idempotent). Cash, bank and UPI accounts are what expenses are paid from.
  const prop = (await db.property.findFirst({ where: { businessId: business.id } }))!;
  await db.account.createMany({
    data: DEFAULT_CHART.map((a) => ({ propertyId: prop.id, code: a.code, name: a.name, type: a.type, paymentKind: a.paymentKind ?? null, isSystem: true })),
    skipDuplicates: true,
  });

  let user = await db.user.findUnique({ where: { email } });
  if (user?.passwordHash) {
    console.log(`✔ Owner ${email} already has a password. Nothing to do.`);
    return;
  }
  if (!user) {
    user = await db.user.create({ data: { businessId: business.id, email, name: ownerName, role: "OWNER", status: "INVITED" } });
    console.log(`✔ Created owner account ${email}`);
  }

  const token = generateToken();
  await db.$transaction([
    db.userToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
    db.userToken.create({
      data: { userId: user.id, kind: "INVITE", tokenHash: hashTokenWith(secret, token), expiresAt: new Date(Date.now() + 72 * 3_600_000) },
    }),
  ]);
  await db.auditLog.create({ data: { businessId: business.id, actorId: user.id, action: "SEED_INVITE", entityType: "User", entityId: user.id } });

  console.log("\nOpen this one-time link (valid 72 hours) to set the owner password:\n");
  console.log(`  ${appUrl}/setup-password?token=${encodeURIComponent(token)}\n`);
  console.log("It will not be shown again. Re-run `pnpm db:seed` to issue a new one.");
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
