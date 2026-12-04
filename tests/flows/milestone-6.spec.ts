import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { PrismaClient, type Role } from "@prisma/client";
import { generateToken, hashTokenWith } from "../../src/lib/auth/token-core";

/** Staff, maintenance, dashboard and reports, through the real UI on the production build. */
const db = new PrismaClient();
const PASSWORD = "e2e-Mountain-pass-42";
const run = Date.now().toString(36);
const BASE = "http://localhost:3100";
let propertyId = "", businessId = "", staffEmail = "";
let page: Page, context: BrowserContext;
const errors: string[] = [];
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const form = (button: string) => page.locator("form", { has: page.getByRole("button", { name: button, exact: true }) });
const toast = (t: string | RegExp, p: Page = page) => expect(p.locator("[data-sonner-toast]").filter({ hasText: t }).first()).toBeVisible();

async function login(browser: Browser, role: Role, label: string) {
  const ctx = await browser.newContext({ baseURL: BASE, timezoneId: "Asia/Kolkata", locale: "en-IN" });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  const email = `m6-${label}-${run}@example.test`;
  if (label === "staff") staffEmail = email;
  const user = await db.user.create({ data: { businessId, email, name: `M6 ${label}`, role } });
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
  const b = await db.business.create({ data: { name: `Staff flow ${run}` } });
  businessId = b.id;
  propertyId = (await db.property.create({ data: { businessId, name: `Staff flow property ${run}`, stage: "LIVE" } })).id;
  const o = await login(browser, "OWNER", "owner");
  context = o.ctx; page = o.p;
});
test.afterAll(async () => { await context?.close(); await db.$disconnect(); });

test("team: add employees; salary is visible to the owner", async () => {
  await page.goto("/staff");
  for (const [n, role, sal] of [["Dev Kumar", "Cook", "15000"], ["Mina Devi", "Housekeeper", "12000"]]) {
    const f = form("Add employee");
    await f.getByLabel("Name").fill(n); await f.getByLabel("Role").fill(role); await f.getByLabel("Monthly salary (₹)").fill(sal);
    await f.getByRole("button", { name: "Add employee" }).click();
    await expect(page.getByRole("row", { name: new RegExp(n) })).toContainText("₹");
  }
  await expect(page.getByRole("row", { name: /Dev Kumar/ })).toContainText("₹15,000");
});

test("attendance: mark the day and see the month summary", async () => {
  await page.goto("/staff/attendance");
  await page.getByLabel("Attendance for Dev Kumar").selectOption("PRESENT");
  await page.getByLabel("Attendance for Mina Devi").selectOption("HALF_DAY");
  await page.getByRole("button", { name: "Save attendance" }).click();
  await toast("Attendance saved");
  await expect(page.getByRole("row", { name: /Mina Devi/ })).toContainText("0.5");
  expect(await db.attendance.count({ where: { employee: { propertyId } } })).toBe(2);
});

test("leave: request then approve", async () => {
  await page.goto("/staff/leave");
  const f = form("Add leave request");
  await f.getByLabel("Employee").selectOption({ label: "Dev Kumar" });
  await f.getByRole("button", { name: "Add leave request" }).click();
  await toast("Leave request added");
  await page.getByRole("button", { name: "Approve" }).click();
  await toast("Approved");
  await expect(page.getByRole("row", { name: /Dev Kumar/ })).toContainText("approved");
});

test("salary: payment reaches the ledger as an expense and can be voided", async () => {
  await page.goto("/staff/salary");
  const f = form("Record salary payment");
  await f.getByLabel("Employee").selectOption({ label: "Dev Kumar" });
  await f.getByLabel("Amount paid (₹)").fill("15000");
  await f.getByRole("button", { name: "Record salary payment" }).click();
  await toast("Salary recorded");
  await expect(page.getByRole("row", { name: /Dev Kumar/ })).toContainText("₹15,000.00");
  const lines = await db.transactionLine.findMany({ where: { transaction: { propertyId, source: "SALARY" } }, include: { account: true } });
  expect(lines.map((l) => l.account.code).sort()).toEqual(["1000", "5600"]);
  await page.getByRole("row", { name: /Dev Kumar/ }).getByRole("button", { name: "Void" }).click();
  await page.getByRole("alertdialog").getByLabel(/reason/i).fill("Test");
  await page.getByRole("alertdialog").getByRole("button", { name: "Void" }).click();
  await expect(page.getByText("Voided")).toBeVisible();
});

test("tasks: assign to a staff login; they can tick only theirs", async ({ browser }) => {
  const s = await login(browser, "STAFF", "staff");
  const staff = await db.user.findUniqueOrThrow({ where: { email: staffEmail } });
  await page.goto("/staff/tasks");
  const f = form("Add task");
  await f.getByLabel("Task").fill("Turn down room 1");
  await f.getByLabel("Assign to").selectOption({ label: "M6 staff (staff)" });
  await f.getByRole("button", { name: "Add task" }).click();
  await toast("Task added");
  await s.p.goto("/staff/tasks");
  await expect(s.p.getByText("Turn down room 1")).toBeVisible();
  await s.p.getByLabel("Turn down room 1 done").click();
  await expect.poll(async () => (await db.task.findFirstOrThrow({ where: { propertyId, assigneeId: staff.id } })).status).toBe("DONE");
  // staff sees no team / salary pages
  for (const path of ["/staff", "/staff/attendance", "/staff/salary"]) { await s.p.goto(path); await expect(s.p, path).toHaveURL(/forbidden|\/staff\/tasks/); }
  await s.p.goto("/staff/salary"); await expect(s.p).toHaveURL(/forbidden/);
  await s.ctx.close();
});

test("maintenance: report an issue, assignee closes it; incident; safety checklist", async ({ browser }) => {
  await page.goto("/maintenance");
  const f = form("Report issue");
  await f.getByLabel("What needs fixing?").fill("Geyser not heating");
  await f.getByLabel("Priority").selectOption("HIGH");
  await f.getByLabel("Assign to").selectOption({ label: "M6 staff (staff)" });
  await f.getByRole("button", { name: "Report issue" }).click();
  await toast("Issue reported");
  const s = await login(browser, "STAFF", "staff2");
  await db.maintenanceTicket.updateMany({ where: { propertyId }, data: { assigneeId: (await db.user.findUniqueOrThrow({ where: { email: `m6-staff2-${run}@example.test` } })).id } });
  await s.p.goto("/maintenance");
  await s.p.getByLabel("Ticket status").selectOption("DONE");
  await s.p.getByLabel("What was done").fill("Element replaced");
  await s.p.getByRole("button", { name: "Save" }).click();
  await toast("Updated", s.p);
  await s.ctx.close();
  expect((await db.maintenanceTicket.findFirstOrThrow({ where: { propertyId } })).status).toBe("DONE");

  await page.goto("/maintenance/incidents");
  const i = form("Record incident");
  await i.getByLabel("What happened").fill("Guest slipped on wet stairs");
  await i.getByRole("button", { name: "Record incident" }).click();
  await toast("Incident recorded");
  await expect(page.getByRole("row", { name: /wet stairs/ })).toBeVisible();

  await page.goto("/maintenance/safety");
  await expect(page.getByText("Practical prompts, not legal advice")).toBeVisible();
  await page.getByLabel(/Fire extinguishers present/).click();
  await expect.poll(() => db.safetyCheck.count({ where: { propertyId, done: true } })).toBe(1);
});

test("dashboard and reports show real numbers; CSV exports work", async () => {
  const t = await db.unitType.create({ data: { propertyId, name: "Std", kind: "ROOM", baseRate: "1000", maxOccupancy: 2 } });
  await db.unit.create({ data: { propertyId, typeId: t.id, code: "S1" } });
  await page.goto("/");
  await expect(page.getByText("In house tonight")).toBeVisible();
  await expect(page.getByText("Open repairs")).toBeVisible();
  await expect(page.getByText("Cash, bank and UPI")).toBeVisible();
  await page.goto("/reports");
  await expect(page.getByRole("heading", { name: "By room type" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Std/ })).toBeVisible();
  await page.goto("/reports/financial");
  await expect(page.getByRole("heading", { name: /Profit & loss/ })).toBeVisible();
  for (const k of ["operations", "pnl", "attendance"]) {
    const res = await page.request.get(`/api/export/${k}?from=${today.slice(0, 8)}01&to=${today}`);
    expect(res.status(), k).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
  }
  expect((await (await page.request.get(`/api/export/attendance?from=${today.slice(0, 8)}01&to=${today}`)).text())).toContain("Dev Kumar");
});

test("a manager sees operations but not profit, cash or salaries", async ({ browser }) => {
  const m = await login(browser, "MANAGER", "manager");
  await expect(m.p.getByText("In house tonight")).toBeVisible();
  await expect(m.p.getByText("Cash, bank and UPI")).toHaveCount(0);
  await expect(m.p.getByText("Profit this month")).toHaveCount(0);
  await m.p.goto("/reports"); await expect(m.p.getByRole("heading", { name: "By room type" })).toBeVisible();
  await m.p.goto("/reports/financial"); await expect(m.p).toHaveURL(/forbidden/);
  await m.p.goto("/staff/salary"); await expect(m.p).toHaveURL(/forbidden/);
  await m.p.goto("/staff");
  await expect(m.p.getByRole("row", { name: /Dev Kumar/ })).not.toContainText("₹15,000");
  expect((await m.p.request.get("/api/export/pnl")).status()).toBe(404);
  await m.ctx.close();
});

test("no uncaught browser errors", () => { expect(errors).toEqual([]); });
