import "dotenv/config";
import { expect, test } from "@playwright/test";
import { PrismaClient, type Role } from "@prisma/client";
import { generateToken, hashTokenWith } from "../../src/lib/auth/token-core";

const db = new PrismaClient();
const secret = process.env.APP_SECRET!;
const PASSWORD = "e2e-Mountain-pass-42";
const run = Date.now().toString(36);

/** Creates an invited user + one-time token directly (what the owner's "Invite user" does). */
async function invite(role: Role, label: string) {
  const business = await db.business.findFirstOrThrow();
  const email = `e2e-${label}-${run}@example.test`;
  const user = await db.user.create({ data: { businessId: business.id, email, name: `E2E ${label}`, role } });
  const token = generateToken();
  await db.userToken.create({ data: { userId: user.id, kind: "INVITE", tokenHash: hashTokenWith(secret, token), expiresAt: new Date(Date.now() + 3_600_000) } });
  return { email, token };
}

test.afterAll(async () => { await db.$disconnect(); });

test("invite link sets a password once, then the user can sign in", async ({ page }) => {
  const { email, token } = await invite("MANAGER", "manager");

  await page.goto(`/setup-password?token=${token}`);
  await expect(page.getByText(email)).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill("short1");
  await page.getByLabel("Confirm password").fill("short1");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("Use at least 12 characters")).toBeVisible();

  await page.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(/\/login/);

  // Token is single-use.
  await page.goto(`/setup-password?token=${token}`);
  await expect(page.getByText("Link not valid")).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" })).toBeVisible();

  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Welcome/ })).toBeVisible();
});

test("unauthenticated visitors are redirected to login", async ({ page }) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login/);
});

test("staff cannot reach owner-only or financial sections", async ({ page }) => {
  const { email, token } = await invite("STAFF", "staff");
  await page.goto(`/setup-password?token=${token}`);
  await page.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save password" }).click();
  await page.waitForURL(/\/login/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Welcome/ })).toBeVisible();

  // Not in navigation…
  await expect(page.getByRole("link", { name: "Investment & Setup" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
  // …and blocked server-side even by direct URL.
  for (const path of ["/settings", "/investment", "/ledger"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/forbidden/);
  }
});
