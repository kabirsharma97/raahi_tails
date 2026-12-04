import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { PrismaClient, type Role } from "@prisma/client";
import { generateToken, hashTokenWith } from "../../src/lib/auth/token-core";

/** Front-desk journey through the real UI: rooms → booking with advance → check-in → early check-out → settle → cancel + refund. */
const db = new PrismaClient();
const PASSWORD = "e2e-Mountain-pass-42";
const run = Date.now().toString(36);
const BASE = "http://localhost:3100";
let propertyId = "", businessId = "";
let page: Page, context: BrowserContext;
const errors: string[] = [];

const ymd = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const form = (button: string) => page.locator("form", { has: page.getByRole("button", { name: button, exact: true }) });
const toast = (text: string | RegExp) => expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible();

async function account() {
  const lines = await db.transactionLine.findMany({ where: { transaction: { propertyId } }, include: { account: true } });
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.account.code, (m.get(l.account.code) ?? 0) + Number(l.debit) - Number(l.credit));
  return { of: (c: string) => Math.round((m.get(c) ?? 0) * 100) / 100, debit: lines.reduce((s, l) => s + Number(l.debit), 0), credit: lines.reduce((s, l) => s + Number(l.credit), 0) };
}

async function login(browser: Browser, role: Role, label: string) {
  const ctx = await browser.newContext({ baseURL: BASE, timezoneId: "Asia/Kolkata", locale: "en-IN" });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  const email = `fd-${label}-${run}@example.test`;
  const user = await db.user.create({ data: { businessId, email, name: `FD ${label}`, role } });
  const token = generateToken();
  await db.userToken.create({ data: { userId: user.id, kind: "INVITE", tokenHash: hashTokenWith(process.env.APP_SECRET!, token), expiresAt: new Date(Date.now() + 3_600_000) } });
  await p.goto(`/setup-password?token=${token}`);
  await p.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await p.getByLabel("Confirm password").fill(PASSWORD);
  await p.getByRole("button", { name: "Save password" }).click();
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(PASSWORD);
  await p.getByRole("button", { name: "Sign in" }).click();
  await expect(p.getByRole("heading", { name: /Welcome/ })).toBeVisible();
  return { ctx, p };
}

test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }) => {
  const b = await db.business.create({ data: { name: `FrontDesk ${run}` } });
  businessId = b.id;
  const prop = await db.property.create({ data: { businessId, name: `FD property ${run}`, stage: "LIVE" } });
  propertyId = prop.id;
  await db.taxRate.create({ data: { propertyId, name: "GST 12%", ratePercent: "12", treatment: "TAXABLE" } });
  const o = await login(browser, "OWNER", "owner");
  context = o.ctx; page = o.p;
});
test.afterAll(async () => { await context?.close(); await db.$disconnect(); });

test("accommodation: add a unit type and two rooms", async () => {
  await page.goto("/accommodation");
  await expect(page.getByRole("link", { name: "Bookings" })).toBeVisible(); // sidebar shows Phase 2 modules once Live
  let f = form("Add unit type");
  await f.getByLabel("Name").fill("Deluxe room");
  await f.getByLabel("Standard rate per night").fill("2000");
  await f.getByLabel("Default GST rate").selectOption({ label: "GST 12% — 12%" });
  await f.getByRole("button", { name: "Add unit type" }).click();
  await toast("Unit type added");
  for (const code of ["R1", "R2"]) {
    f = form("Add unit");
    await f.getByLabel("Type").selectOption({ label: "Deluxe room" });
    await f.getByLabel("Room / bed code").fill(code);
    await f.getByRole("button", { name: "Add unit" }).click();
    await expect(page.getByRole("cell", { name: new RegExp(`^${code}`) }).first()).toBeVisible();
  }
});

test("booking: availability, live GST total, advance held as a liability", async () => {
  await page.goto("/bookings/new");
  await page.getByLabel("Check-in").fill(ymd(-2));
  await page.getByLabel("Check-out").fill(ymd(1));
  await page.getByRole("button", { name: "Check availability" }).click();
  await page.getByLabel("Select R1").check();
  await expect(page.getByTestId("stay-total")).toHaveText("₹6,720.00"); // 3 nights × 2,000 + 12% GST
  await page.getByLabel("Guest name").fill("Asha Verma");
  await page.getByLabel("Phone").fill("9800000001");
  await page.getByLabel("Advance received (₹)").fill("2000");
  await page.getByLabel("Received into").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Create booking" }).click();
  await expect(page.getByRole("heading", { name: /BK-000001 · Asha Verma/ })).toBeVisible();
  await expect(page.getByText("₹4,720.00").first()).toBeVisible(); // balance due
  expect((await account()).of("2200")).toBe(-2000); // guest advances: liability, not income
  expect((await account()).of("4000")).toBe(0);
});

test("double booking is impossible from the UI", async () => {
  await page.goto("/bookings/new");
  await page.getByLabel("Check-in").fill(ymd(-1));
  await page.getByLabel("Check-out").fill(ymd(0));
  await page.getByRole("button", { name: "Check availability" }).click();
  await expect(page.getByLabel("Select R2")).toBeVisible();
  await expect(page.getByLabel("Select R1")).toHaveCount(0); // R1 is taken for those nights
});

test("check-in, early check-out re-prices the stay, revenue and GST recognised", async () => {
  await page.goto("/bookings");
  await page.getByRole("link", { name: "BK-000001" }).click();
  await page.getByRole("button", { name: "Check in" }).click();
  await toast("Checked in");
  await expect(page.getByText("Checked in").first()).toBeVisible();
  await page.locator("summary", { hasText: "Check out" }).click();
  await form("Check out and finalise").getByRole("button", { name: "Check out and finalise" }).click(); // default date = today (planned: tomorrow)
  await toast("Checked out");
  await expect(page.getByText("Final invoice")).toBeVisible();
  await expect(page.getByText("₹4,480.00").first()).toBeVisible(); // 2 nights × 2,000 + 12%
  await expect(page.getByText("₹2,480.00").first()).toBeVisible(); // balance after the 2,000 advance
  const a = await account();
  expect([a.of("4000"), a.of("2100"), a.of("1100"), a.of("2200")]).toEqual([-4000, -480, 2480, 0]);
});

test("settle the balance", async () => {
  const f = form("Record payment");
  await f.getByLabel("Amount received (₹)").fill("2480");
  await f.getByLabel("Received into").selectOption({ index: 1 });
  await f.getByRole("button", { name: "Record payment" }).click();
  await toast("Payment recorded");
  await expect.poll(async () => (await account()).of("1100")).toBe(0);
  await expect(page.getByText("Balance due").locator("xpath=following-sibling::p[1]")).toHaveText("₹0.00");
});

test("calendar shows the stay; list shows the booking as paid", async () => {
  await page.goto(`/bookings/calendar?from=${ymd(-3)}`); // the stay ran from 2 days ago until today
  await expect(page.getByRole("link", { name: /BK-000001/ }).first()).toBeAttached();
  await expect(page.getByText("Asha Verma").first()).toBeVisible();
  await page.goto("/bookings");
  await expect(page.getByRole("row", { name: /BK-000001/ })).toContainText("Paid");
});

test("guest ID: stored encrypted; the owner can reveal it; every reveal is logged", async () => {
  await page.goto("/bookings");
  await page.getByRole("link", { name: "BK-000001" }).click();
  await page.locator("summary", { hasText: "Record ID" }).click();
  const f = form("Save ID");
  await f.getByLabel("ID type").fill("Aadhaar");
  await f.getByLabel("ID number").fill("1234 5678 9012");
  await f.getByRole("button", { name: "Save ID" }).click();
  await toast("ID saved");
  const g = await db.guest.findFirstOrThrow({ where: { propertyId, name: "Asha Verma" } });
  expect(g.idNumberEnc).toMatch(/^v1\./);
  expect(g.idNumberEnc).not.toContain("123456789012");
  await page.getByRole("button", { name: /Reveal full number/ }).click();
  await expect(page.getByTestId("revealed-id")).toHaveText("123456789012");
  expect(await db.auditLog.count({ where: { entityType: "GuestIdentity", entityId: g.id, action: "REVEAL" } })).toBe(1);
});

test("cancel with a retained fee, then refund the rest", async () => {
  await page.goto("/bookings/new");
  await page.getByLabel("Check-in").fill(ymd(10));
  await page.getByLabel("Check-out").fill(ymd(12));
  await page.getByRole("button", { name: "Check availability" }).click();
  await page.getByLabel("Select R2").check();
  await page.getByLabel("Guest name").fill("Ravi Kumar");
  await page.getByLabel("Advance received (₹)").fill("3000");
  await page.getByLabel("Received into").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Create booking" }).click();
  await expect(page.getByRole("heading", { name: /BK-000002/ })).toBeVisible();

  await page.locator("summary", { hasText: "Cancel booking" }).click();
  const c = form("Cancel booking");
  await c.getByLabel("Reason").fill("Plans changed");
  await c.getByLabel("Fee to keep (₹)").fill("3500"); // more than the advance
  await c.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText(/can't exceed the advance/i).first()).toBeVisible();
  await c.getByLabel("Fee to keep (₹)").fill("1000");
  await c.getByRole("button", { name: "Cancel booking" }).click();
  await toast("Booking cancelled");
  await expect(page.getByText("Fee retained")).toBeVisible();

  const r = form("Record refund");
  await r.getByLabel("Amount refunded (₹)").fill("2000");
  await r.getByLabel("Paid from").selectOption({ index: 1 });
  await r.getByRole("button", { name: "Record refund" }).click();
  await toast("Refund recorded");
  await expect(form("Record refund")).toHaveCount(0); // nothing left to refund

  const a = await account();
  expect([a.of("4900"), a.of("2200"), a.of("1000")]).toEqual([-1000, 0, 5480]); // fee income; cash (first account in the list): +2000 +2480 +3000 −2000
  expect(a.debit).toBeCloseTo(a.credit, 2);
});

test("a manager runs the front desk but cannot see guest ID numbers", async ({ browser }) => {
  const m = await login(browser, "MANAGER", "manager");
  await m.p.goto("/bookings");
  await m.p.getByRole("link", { name: "BK-000001" }).click();
  await expect(m.p.getByText("An ID is on file.")).toBeVisible();
  await expect(m.p.getByRole("button", { name: /Reveal/ })).toHaveCount(0);
  await expect(m.p.getByText("••••9012")).toHaveCount(0);
  await m.p.goto("/accommodation");
  await expect(m.p.getByRole("heading", { name: "Accommodation" })).toBeVisible();
  await m.ctx.close();
});

test("a staff member can view bookings but not create them or see money controls", async ({ browser }) => {
  const s = await login(browser, "STAFF", "staff");
  await s.p.goto("/bookings");
  await expect(s.p.getByRole("heading", { name: "Bookings" })).toBeVisible();
  await expect(s.p.getByRole("link", { name: "New booking" })).toHaveCount(0);
  await s.p.goto("/bookings/new");
  await expect(s.p).toHaveURL(/forbidden/);
  await s.ctx.close();
});

test("no uncaught browser errors", () => { expect(errors).toEqual([]); });
