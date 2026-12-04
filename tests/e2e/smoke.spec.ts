import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { generateToken, hashTokenWith } from "../../src/lib/auth/token-core";
import { defaultAssumptions } from "../../src/domain/forecast/scenarios";

/**
 * Renders every Milestone 2 and 3 page with real rows present. Catches what typecheck can't: server pages passing
 * functions to client components, runtime exceptions, and broken routes. Test data is removed afterwards.
 */
const db = new PrismaClient();
const PASSWORD = "e2e-Mountain-pass-42";
const run = Date.now().toString(36);
const ids: Record<string, string> = {};
let userId = "";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const business = await db.business.findFirstOrThrow();
  const property = await db.property.findFirstOrThrow({ where: { businessId: business.id } });
  const user = await db.user.create({ data: { businessId: business.id, email: `e2e-owner-${run}@example.test`, name: "E2E Owner", role: "OWNER" } });
  userId = user.id; ids.email = user.email;
  const token = generateToken(); ids.token = token;
  await db.userToken.create({ data: { userId: user.id, kind: "INVITE", tokenHash: hashTokenWith(process.env.APP_SECRET!, token), expiresAt: new Date(Date.now() + 3_600_000) } });

  const p = property.id, by = user.id, tag = `E2E ${run}`;
  ids.property = p;
  ids.stage = property.stage;
  ids.candidate = (await db.candidateProperty.create({ data: { propertyId: p, name: tag, createdById: by } })).id;
  ids.candidate2 = (await db.candidateProperty.create({ data: { propertyId: p, name: `${tag} B`, createdById: by } })).id;
  ids.funding = (await db.fundingSource.create({ data: { propertyId: p, kind: "OWNER_CONTRIBUTION", label: tag, committedAmount: "100000" } })).id;
  const acct = (await db.account.findFirst({ where: { propertyId: p, paymentKind: { not: null } } })) ?? (await db.account.create({ data: { propertyId: p, code: `E${run}`.slice(0, 8), name: `${tag} bank`, type: "ASSET", paymentKind: "BANK" } }));
  ids.expense = (await db.setupExpense.create({ data: { propertyId: p, date: new Date("2026-12-01"), category: "FURNITURE", description: tag, enteredAmount: "1000", taxable: "1000", gross: "1000", accountingClass: "EXPENSE", paymentAccountId: acct.id, paymentMethod: "BANK_TRANSFER", createdById: by } })).id;
  ids.lease = (await db.lease.create({ data: { propertyId: p, status: "DRAFT", landlordName: tag, monthlyRent: "50000", securityDeposit: "150000", rentFrequency: "MONTHLY", rentDueDay: 5, commencementDate: new Date("2027-01-01"), expiryDate: new Date("2029-12-31"), lockInMonths: 12, noticePeriodMonths: 3, escalationPct: "5", escalationEveryMonths: 12, createdById: by } })).id;
  ids.compliance = (await db.complianceItem.create({ data: { propertyId: p, name: tag, category: "FIRE_SAFETY", nextInspectionDate: new Date("2027-03-01"), inspectionEveryMonths: 6, createdById: by } })).id;
  ids.task = (await db.recurringTask.create({ data: { propertyId: p, title: tag, everyMonths: 6, nextDueDate: new Date("2027-02-01") } })).id;
  ids.s1 = (await db.scenario.create({ data: { propertyId: p, name: `${tag} base`, kind: "BASE", assumptions: defaultAssumptions("2027-01-01") as object, createdById: by } })).id;
  ids.s2 = (await db.scenario.create({ data: { propertyId: p, name: `${tag} low`, kind: "CONSERVATIVE", assumptions: { ...defaultAssumptions("2027-01-01"), steadyOccupancyPct: "30" } as object, createdById: by } })).id;
});

test.afterAll(async () => {
  const p = ids.property;
  await db.scenario.deleteMany({ where: { propertyId: p, name: { startsWith: `E2E ${run}` } } });
  await db.recurringTask.deleteMany({ where: { id: ids.task } });
  await db.complianceItem.deleteMany({ where: { id: ids.compliance } });
  await db.lease.deleteMany({ where: { id: ids.lease } });
  await db.setupExpense.deleteMany({ where: { id: ids.expense } });
  await db.fundingSource.deleteMany({ where: { id: ids.funding } });
  await db.candidateProperty.deleteMany({ where: { id: { in: [ids.candidate, ids.candidate2] } } });
  await db.$disconnect();
});

async function signIn(page: Page) {
  await page.goto(`/setup-password?token=${ids.token}`);
  await page.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Email").fill(ids.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Welcome/ })).toBeVisible();
}

test("every Milestone 2 and 3 page renders with data present", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`); });
  await signIn(page);

  const urls = [
    "/", "/settings",
    ...(ids.stage === "SETUP" ? ["/scouting", "/scouting/new", "/scouting/criteria", `/scouting/${ids.candidate}`, `/scouting/compare?ids=${ids.candidate}&ids=${ids.candidate2}`] : []),
    "/investment", "/investment/funding", "/investment/budget", "/investment/expenses", "/investment/expenses/new", `/investment/expenses/${ids.expense}`, "/investment/assets",
    "/lease", "/compliance", "/compliance/new", `/compliance/${ids.compliance}`, "/compliance/schedules",
    "/planning", `/planning/${ids.s1}`, `/planning/compare?ids=${ids.s1}&ids=${ids.s2}`,
  ];
  for (const url of urls) {
    errors.length = 0;
    const resp = await page.goto(url);
    expect(resp?.status(), `${url}\n${resp && resp.status() >= 400 ? (await resp.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 900) : ""}`).toBeLessThan(400);
    await expect(page.getByRole("heading").first(), url).toBeVisible();
    // The dev-mode portal is always mounted (it hosts the dev indicator); only an open error dialog means a crash.
    await expect(page.locator("nextjs-portal").getByRole("dialog"), `${url} shows the Next.js error overlay`).toHaveCount(0);
    await expect(page.getByText(/Application error|Functions cannot be passed|Unhandled Runtime Error/), url).toHaveCount(0);
    expect(errors, url).toEqual([]);
  }

  // Row actions that previously received server-page closures now open their dialogs.
  await page.goto("/investment/funding");
  await page.getByRole("button", { name: "Archive" }).first().click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.keyboard.press("Escape");

  // The simulator recalculates live in the browser.
  await page.goto(`/planning/${ids.s1}`);
  await expect(page.getByText("Estimates, not actuals")).toBeVisible();
  const kpi = page.getByText("Lowest cash balance").locator("xpath=following-sibling::p[1]");
  const before = await kpi.textContent();
  await page.getByLabel("Steady occupancy", { exact: true }).fill("90");
  await expect.poll(async () => kpi.textContent()).not.toBe(before);
  await expect(page.getByText("Fix the highlighted inputs")).toHaveCount(0);
  await page.getByLabel(/^Steady-state occupancy/).fill("150");
  await expect(page.getByText("Fix the highlighted inputs to see results.")).toBeVisible();
});
