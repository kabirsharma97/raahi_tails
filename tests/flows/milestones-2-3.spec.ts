import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { generateToken, hashTokenWith } from "../../src/lib/auth/token-core";

/**
 * Drives the real UI like the owner would: funding, expenses (with GST), corrections, scouting, lease, compliance,
 * planning. Then checks the double-entry ledger in the database. Each run uses its own business/property.
 */
const db = new PrismaClient();
const PASSWORD = "e2e-Mountain-pass-42";
const run = Date.now().toString(36);
let propertyId = "";
const pageErrors: string[] = [];
let page: Page;
let context: BrowserContext;

test.describe.configure({ mode: "serial" });
test.afterAll(async () => { await context?.close(); await db.$disconnect(); });

const form = (_p: Page, button: string) => page.locator("form", { has: page.getByRole("button", { name: button, exact: true }) });
const toast = (_p: Page, text: string | RegExp) => expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible();

async function balances() {
  const lines = await db.transactionLine.findMany({ where: { transaction: { propertyId } }, include: { account: true } });
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.account.code, (m.get(l.account.code) ?? 0) + Number(l.debit) - Number(l.credit));
  return { of: (code: string) => m.get(code) ?? 0, debit: lines.reduce((s, l) => s + Number(l.debit), 0), credit: lines.reduce((s, l) => s + Number(l.credit), 0) };
}

test.beforeAll(async ({ browser }) => {
  context = await browser.newContext({ baseURL: "http://localhost:3100", timezoneId: "Asia/Kolkata", locale: "en-IN" });
  page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(e.message));
  const business = await db.business.create({ data: { name: `Flow ${run}` } });
  const property = await db.property.create({ data: { businessId: business.id, name: `Flow property ${run}`, stage: "SETUP" } });
  propertyId = property.id;
  const email = `flow-${run}@example.test`;
  const user = await db.user.create({ data: { businessId: business.id, email, name: "Flow Owner", role: "OWNER" } });
  const token = generateToken();
  await db.userToken.create({ data: { userId: user.id, kind: "INVITE", tokenHash: hashTokenWith(process.env.APP_SECRET!, token), expiresAt: new Date(Date.now() + 3_600_000) } });

  await page.goto(`/setup-password?token=${token}`);
  await page.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save password" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Welcome/ })).toBeVisible();
});

test("settings: add GST rates", async () => {
  await page.goto("/settings");
  const f = form(page, "Add tax rate");
  await f.getByLabel("Name").fill("GST 18%");
  await f.getByLabel("Rate (%)").fill("18");
  await f.getByRole("button", { name: "Add tax rate" }).click();
  await expect(page.getByText("GST 18%").first()).toBeVisible();
  await expect(page.getByText(/18% · /).first()).toBeVisible();
});

test("funding: owner capital, loan with EMI, receipts reach the ledger", async () => {
  await page.goto("/investment/funding");
  let f = form(page, "Add funding source");
  await f.getByLabel("Type").selectOption({ label: "Owner contribution" });
  await f.getByLabel("Label").fill("Owner capital");
  await f.getByLabel("Amount committed").fill("500000");
  await f.getByRole("button", { name: "Add funding source" }).click();
  await toast(page, "Funding source added");

  f = form(page, "Add funding source");
  await f.getByLabel("Type").selectOption({ label: "Loan" });
  await f.getByLabel("Label").fill("Bank loan");
  await f.getByLabel("Amount committed").fill("300000");
  await f.getByLabel("Lender").fill("SBI");
  await f.getByLabel("Interest rate (% a year)").fill("10");
  await f.getByLabel("Tenure (months)").fill("36");
  await f.getByRole("button", { name: "Add funding source" }).click();
  await toast(page, "Funding source added");
  await expect(page.getByText("9,680.16")).toBeVisible(); // EMI estimate

  for (const [source, amount] of [["Owner capital", "500000"], ["Bank loan", "300000"]]) {
    const r = form(page, "Record receipt");
    await r.getByLabel("Received against").selectOption({ label: source });
    await r.getByLabel("Amount received").fill(amount);
    await r.getByLabel("Into account").selectOption({ index: 1 });
    await r.getByRole("button", { name: "Record receipt" }).click();
    await toast(page, "Receipt recorded");
  }
  await expect.poll(async () => (await balances()).of("3000")).toBe(-500000);
  await expect.poll(async () => (await balances()).of("2000")).toBe(-300000); // loan principal is a liability
});

test("expenses: GST preview, posting, correction with reason, void", async () => {
  await page.goto("/investment/expenses/new");
  await page.getByLabel("Description").fill("Beds");
  await page.getByLabel("Amount as on the bill").fill("10000");
  await page.getByLabel("GST rate").selectOption({ label: "GST 18% — 18%" });
  await page.getByLabel("I can claim this GST as input credit").check();
  await page.getByLabel("Paid from").selectOption({ index: 1 });
  await expect(page.getByText(/11,800/).first()).toBeVisible(); // live preview: 10,000 + 1,800 GST
  await page.getByRole("button", { name: "Record expense" }).click();
  await expect(page).toHaveURL(/\/investment\/expenses/);
  await expect(page.getByText("Beds")).toBeVisible();
  let b = await balances();
  expect([b.of("1400"), b.of("1500")]).toEqual([10000, 1800]); // asset at net cost; input credit separate

  // A refundable deposit is an asset, never an expense.
  await page.goto("/investment/expenses/new");
  await page.getByLabel("Category").selectOption({ label: "Refundable security deposit" });
  await page.getByLabel("Description").fill("Security deposit");
  await page.getByLabel("Amount as on the bill").fill("150000");
  await page.getByLabel("Paid from").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Record expense" }).click();
  await expect(page.getByText("Security deposit").first()).toBeVisible();
  b = await balances();
  expect(b.of("1200")).toBe(150000);
  expect(b.of("5000")).toBe(0);

  // Correction needs a reason and keeps history.
  await page.getByRole("link", { name: "Edit" }).last().click();
  await page.getByLabel("Amount as on the bill").fill("20000");
  await page.getByRole("button", { name: "Save correction" }).click();
  await expect(page.getByText(/reason/i).first()).toBeVisible(); // blocked without a reason
  await page.getByLabel("Reason for the change").fill("Bill was for two beds");
  await page.getByRole("button", { name: "Save correction" }).click();
  await toast(page, "Correction recorded");
  await expect.poll(async () => (await balances()).of("1400")).toBe(20000);

  // Void with a reason: ledger nets to zero for that expense.
  await page.goto("/investment/expenses");
  await page.getByRole("row", { name: /Beds/ }).getByRole("button", { name: "Void" }).click();
  await page.getByRole("alertdialog").getByRole("textbox").fill("Returned to vendor");
  await page.getByRole("alertdialog").getByRole("button", { name: "Void" }).click();
  await expect.poll(async () => (await balances()).of("1400")).toBe(0);
  b = await balances();
  expect(b.debit).toBeCloseTo(b.credit, 2); // the whole ledger balances

  await page.goto("/investment");
  await expect(page.getByText("Actual money spent")).toBeVisible();
  await expect(page.getByText("Unallocated cash")).toBeVisible();
});

test("budget: save and see variance", async () => {
  await page.goto("/investment/budget");
  await page.getByLabel(/^Refundable security deposit/).fill("150000");
  await page.getByRole("button", { name: /Save/ }).first().click();
  await toast(page, /saved|updated/i);
  await page.goto("/investment");
  await expect(page.getByText("Refundable security deposit").first()).toBeVisible();
});

test("scouting: add a property and start a lease from it", async () => {
  await page.goto("/scouting/new");
  await page.getByLabel("Property name").fill("Riverside house");
  await page.getByLabel("Status").selectOption({ label: "Selected" });
  await page.getByLabel("Asking monthly rent").fill("65000");
  await page.getByRole("button", { name: "Add property" }).click();
  await expect(page.getByRole("heading", { name: /Riverside house/ })).toBeVisible();
  await page.getByRole("link", { name: /Start lease from this/ }).click();
  await expect(page).toHaveURL(/\/lease\?from=/);
  await expect(page.getByLabel("Monthly rent")).toHaveValue("65000.00");
});

test("lease: create, then key dates and clause checklist", async () => {
  await page.goto("/lease");
  await page.getByLabel("Landlord name").fill("Mr Sharma");
  await page.getByLabel("Monthly rent").fill("60000");
  await page.getByLabel("Lease status").selectOption({ label: "Active" });
  await page.getByRole("button", { name: "Create lease" }).click();
  await expect(page.getByText("Last day to give notice")).toBeVisible();
  await expect(page.getByText("A management checklist, not a legal opinion")).toBeVisible();
  await page.getByLabel("Security-deposit refund terms status").selectOption({ label: "Needs negotiation" });
  await page.getByRole("button", { name: "Save checklist" }).click();
  await toast(page, "Checklist saved");
  await page.reload();
  await expect(page.getByLabel("Security-deposit refund terms status")).toHaveValue("NEEDS_NEGOTIATION"); // persisted
});

test("compliance: starter checklist, add an item", async () => {
  await page.goto("/compliance");
  await page.getByRole("button", { name: "Add starter checklist" }).first().click();
  await toast(page, /Added \d+ items/);
  await expect(page.getByText("applicability to confirm").first()).toBeVisible();
  await page.goto("/compliance/new");
  await page.getByLabel("Document / registration name").fill("Fire NOC");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page).toHaveURL(/\/compliance\/[a-z0-9]+$/);
  await expect(page.getByRole("heading", { name: "Fire NOC" })).toBeVisible();
});

test("planning: create scenarios from recorded data and compare", async () => {
  await page.goto("/planning");
  const f = form(page, "Create scenario");
  await f.getByLabel("Name").fill("Base case");
  await f.getByLabel("Type").selectOption({ label: "Base case" });
  await f.getByRole("button", { name: "Create scenario" }).click();
  await expect(page).toHaveURL(/\/planning\/[a-z0-9]+$/);
  await expect(page.getByLabel(/^Monthly rent/)).toHaveValue("60000.00"); // from the lease
  await expect(page.getByLabel(/^Loan amount/)).toHaveValue("300000.00"); // from the loan

  await page.goto("/planning");
  const g = form(page, "Create scenario");
  await g.getByLabel("Name").fill("Conservative");
  await g.getByLabel("Type").selectOption({ label: "Conservative" });
  await g.getByLabel("Start from").selectOption({ label: "Copy of “Base case”" });
  await g.getByRole("button", { name: "Create scenario" }).click();
  await expect(page).toHaveURL(/\/planning\/[a-z0-9]+$/);

  await page.goto("/planning");
  await page.getByRole("button", { name: "Compare selected" }).click();
  await expect(page.getByText("Closing cash by scenario")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Conservative" })).toBeVisible();
});

test("no uncaught browser errors during the whole journey", () => { expect(pageErrors).toEqual([]); });
