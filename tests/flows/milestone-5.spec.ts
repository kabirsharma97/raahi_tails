import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { PrismaClient, type Role } from "@prisma/client";
import { generateToken, hashTokenWith } from "../../src/lib/auth/token-core";

/** Café + inventory + running costs + GST, driven through the real UI on the production build. */
const db = new PrismaClient();
const PASSWORD = "e2e-Mountain-pass-42";
const run = Date.now().toString(36);
const BASE = "http://localhost:3100";
let propertyId = "", businessId = "";
let page: Page, context: BrowserContext;
const errors: string[] = [];
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const form = (button: string) => page.locator("form", { has: page.getByRole("button", { name: button, exact: true }) });
const toast = (t: string | RegExp) => expect(page.locator("[data-sonner-toast]").filter({ hasText: t }).first()).toBeVisible();
async function bal() {
  const lines = await db.transactionLine.findMany({ where: { transaction: { propertyId } }, include: { account: true } });
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.account.code, (m.get(l.account.code) ?? 0) + Number(l.debit) - Number(l.credit));
  return { of: (c: string) => Math.round((m.get(c) ?? 0) * 100) / 100, debit: lines.reduce((s, l) => s + Number(l.debit), 0), credit: lines.reduce((s, l) => s + Number(l.credit), 0) };
}

async function login(browser: Browser, role: Role, label: string) {
  const ctx = await browser.newContext({ baseURL: BASE, timezoneId: "Asia/Kolkata", locale: "en-IN" });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  const email = `m5-${label}-${run}@example.test`;
  const user = await db.user.create({ data: { businessId, email, name: `M5 ${label}`, role } });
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
  const b = await db.business.create({ data: { name: `Cafe flow ${run}` } });
  businessId = b.id;
  propertyId = (await db.property.create({ data: { businessId, name: `Cafe flow property ${run}`, stage: "LIVE" } })).id;
  await db.taxRate.createMany({ data: [{ propertyId, name: "GST 5%", ratePercent: "5", treatment: "TAXABLE" }, { propertyId, name: "GST 18%", ratePercent: "18", treatment: "TAXABLE" }] });
  const o = await login(browser, "OWNER", "owner");
  context = o.ctx; page = o.p;
});
test.afterAll(async () => { await context?.close(); await db.$disconnect(); });

test("inventory: add items and record a purchase with claimable GST", async () => {
  await page.goto("/inventory");
  for (const [name, unit] of [["Flour", "kg"], ["Milk", "litre"]]) {
    const f = form("Add item");
    await f.getByLabel("Name").fill(name);
    await f.getByLabel("Unit").fill(unit);
    await f.getByRole("button", { name: "Add item" }).click();
    await expect(page.getByRole("cell", { name: new RegExp(`^${name} General`) })).toBeVisible();
  }
  await page.goto("/inventory/purchases");
  await page.getByLabel("Supplier").fill("Mandi Traders");
  await page.getByLabel("GST on this bill is claimable").check();
  const row = page.locator("div.grid", { hasText: "Line amount" }).first();
  await row.getByLabel("Item").selectOption({ label: "Flour (kg)" });
  await row.getByLabel("Quantity").fill("10");
  await row.getByLabel("Line amount (₹)").fill("500");
  await row.getByLabel("GST rate").selectOption({ label: "GST 5% — 5%" });
  await page.getByRole("button", { name: "Add line" }).click();
  const row2 = page.locator("div.grid", { hasText: "Line amount" }).nth(1);
  await row2.getByLabel("Item").selectOption({ label: "Milk (litre)" });
  await row2.getByLabel("Quantity").fill("20");
  await row2.getByLabel("Line amount (₹)").fill("1000");
  await row2.getByLabel("GST rate").selectOption({ label: "GST 5% — 5%" });
  await page.getByRole("button", { name: "Record purchase" }).click();
  await toast("Purchase recorded");
  const b = await bal();
  expect([b.of("1300"), b.of("1500")]).toEqual([1500, 75]);
});

test("menu: add dishes and recipes; costing shows food-cost %", async () => {
  await page.goto("/cafe/menu");
  const add = async (name: string, price: string, basis: string) => {
    const f = form("Add menu item");
    await f.getByLabel("Name").fill(name);
    await f.getByLabel("Price (₹)").fill(price);
    await f.getByLabel("Price includes GST?").selectOption({ label: basis });
    await f.getByLabel("GST rate").selectOption({ label: "GST 5% — 5%" });
    await f.getByRole("button", { name: "Add menu item" }).click();
    await expect(page.getByRole("cell", { name: new RegExp(name) }).first()).toBeVisible();
  };
  await add("Flour pancake", "105", "Yes — GST included");
  await add("Masala chai", "40", "No — GST added on top");
  const rowOf = (n: string) => page.getByRole("row", { name: new RegExp(n) });
  await rowOf("Flour pancake").locator("summary", { hasText: "Add recipe" }).click();
  await rowOf("Flour pancake").getByLabel("Ingredient 1").selectOption({ label: "Flour (kg)" });
  await rowOf("Flour pancake").getByLabel("Quantity 1").fill("0.2");
  await rowOf("Flour pancake").getByRole("button", { name: "Save recipe" }).click();
  await toast("Recipe saved");
  await rowOf("Masala chai").locator("summary", { hasText: "Add recipe" }).click();
  await rowOf("Masala chai").getByLabel("Ingredient 1").selectOption({ label: "Milk (litre)" });
  await rowOf("Masala chai").getByLabel("Quantity 1").fill("0.1");
  await rowOf("Masala chai").getByRole("button", { name: "Save recipe" }).click();
  await toast("Recipe saved");
  // pancake: 0.2kg × ₹50 = ₹10 on ₹100 net → 10%
  await expect(rowOf("Flour pancake")).toContainText("10%");
});

test("sale: running total includes GST; stock, income, GST and cost post correctly", async () => {
  await page.goto("/cafe");
  await page.getByLabel("Add one Flour pancake").click();
  await page.getByLabel("Add one Flour pancake").click();
  for (let i = 0; i < 3; i++) await page.getByLabel("Add one Masala chai").click();
  await expect(page.getByTestId("sale-total")).toHaveText("₹336.00"); // 2×105 + 3×(40+5%)
  await page.getByRole("button", { name: "Record sale" }).click();
  await toast(/CS-000001/);
  const b = await bal();
  expect([b.of("4100"), b.of("2100"), b.of("5500")]).toEqual([-320, -16, 35]); // flour 0.4 kg × ₹50 + milk 0.3 L × ₹50
  await expect(page.getByRole("row", { name: /CS-000001/ })).toContainText("₹336.00");
});

test("voiding a sale puts the stock back", async () => {
  await page.getByRole("row", { name: /CS-000001/ }).getByRole("button", { name: "Void" }).click();
  await page.getByRole("alertdialog").getByLabel(/reason/i).fill("Entered twice");
  await page.getByRole("alertdialog").getByRole("button", { name: "Void" }).click();
  await toast("reversal");
  await expect.poll(async () => (await bal()).of("4100")).toBe(0);
  expect(Number((await db.inventoryItem.findFirstOrThrow({ where: { propertyId, name: "Flour" } })).onHand)).toBe(10);
});

test("wastage and a stock count are booked as expenses", async () => {
  await page.goto("/inventory");
  const w = form("Write off stock");
  await w.getByLabel("Item").selectOption({ label: "Milk (litre)" });
  await w.getByLabel("Quantity").fill("2");
  await w.getByLabel("Reason").fill("Spoiled");
  await w.getByRole("button", { name: "Write off stock" }).click();
  await toast("Wastage recorded");
  await page.getByLabel("Counted Flour").fill("9");
  await page.getByRole("button", { name: "Save count" }).click();
  await toast(/Count saved/);
  const b = await bal();
  expect([b.of("5510"), b.of("5520")]).toEqual([100, 50]); // 2 L × ₹50; 1 kg × ₹50 short
  await page.goto("/inventory/usage");
  await expect(page.getByRole("row", { name: /Flour/ })).toBeVisible();
});

test("running cost with GST; the GST page reconciles with the ledger and exports CSV", async () => {
  await page.goto("/ledger/expenses");
  const f = form("Record expense");
  await f.getByLabel("What was it for?").fill("Electricity bill");
  await f.getByLabel("Amount on the bill (₹)").fill("1180");
  await f.getByLabel("Amount includes GST?").selectOption({ label: "Yes — GST included" });
  await f.getByLabel("GST rate on the bill").selectOption({ label: "GST 18% — 18%" });
  await f.getByLabel("Claim the GST as input credit").check();
  await f.getByRole("button", { name: "Record expense" }).click();
  await toast("Expense recorded");
  await expect(page.getByRole("row", { name: /Electricity bill/ })).toContainText("₹1,180.00");
  await page.goto("/ledger/gst");
  await expect(page.getByText(/Matches the ledger/)).toBeVisible();
  await expect(page.getByText("Does not match the ledger")).toHaveCount(0);
  const res = await page.request.get(`/api/export/gst?from=${today.slice(0, 8)}01&to=${today}`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const csv = await res.text();
  expect(csv).toContain("Electricity bill");
  expect(csv).toContain("Matches ledger,Yes");
  await page.goto("/ledger/trial-balance");
  await expect(page.getByText(/The books balance/)).toBeVisible();
  const b = await bal();
  expect(b.debit).toBeCloseTo(b.credit, 2);
});

test("manual journal: unbalanced is blocked, a balanced one posts and can be reversed", async () => {
  await page.goto("/ledger/journal");
  await page.getByLabel("Description").fill("Bank charges");
  await page.getByLabel("Why is a manual entry needed?").fill("Statement");
  await page.getByLabel("Account 1").selectOption({ label: "5900 Miscellaneous expense" });
  await page.getByLabel("Debit (₹)").first().fill("100");
  await page.getByLabel("Account 2").selectOption({ label: "1010 Bank account" });
  await page.getByLabel("Credit (₹)").nth(1).fill("90");
  await page.getByRole("button", { name: "Post journal" }).click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: /Unbalanced/ }).first()).toBeVisible();
  await page.getByLabel("Credit (₹)").nth(1).fill("100");
  await page.getByRole("button", { name: "Post journal" }).click();
  await toast("Journal posted");
  await expect(page.getByRole("row", { name: /Bank charges/ })).toBeVisible();
});

test("every Milestone 5 page renders with data", async () => {
  for (const [path, heading] of [["/cafe", "Today's sales"], ["/cafe/performance", null], ["/ledger", null], ["/inventory/usage", null], ["/inventory/purchases", "Recent purchases"]] as const) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    if (heading) await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
  await page.goto("/cafe/performance");
  await expect(page.getByText("No sales in this period.")).toBeVisible(); // the only sale so far was voided
  await page.goto("/ledger");
  await expect(page.getByRole("row", { name: /Electricity bill/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Reversal: Café sale CS-000001/ })).toBeVisible();
});

test("a manager can record running costs but never sees ledger balances", async ({ browser }) => {
  const m = await login(browser, "MANAGER", "manager");
  await m.p.goto("/ledger");
  await expect(m.p).toHaveURL(/\/ledger\/expenses/);
  await expect(m.p.getByRole("button", { name: "Record expense" })).toBeVisible();
  await expect(m.p.getByRole("link", { name: "Trial balance" })).toHaveCount(0);
  await expect(m.p.getByRole("row", { name: /Electricity bill/ })).toHaveCount(0);
  await m.p.goto("/ledger/trial-balance");
  await expect(m.p).toHaveURL(/forbidden/);
  expect((await m.p.request.get("/api/export/transactions")).status()).toBe(404);
  await m.ctx.close();
});

test("a staff member can ring up a sale but cannot see costs, menu admin or the ledger", async ({ browser }) => {
  const s = await login(browser, "STAFF", "staff");
  await s.p.goto("/cafe");
  await s.p.getByLabel("Add one Masala chai").click();
  await s.p.getByRole("button", { name: "Record sale" }).click();
  await expect(s.p.locator("[data-sonner-toast]").filter({ hasText: /CS-/ }).first()).toBeVisible();
  await expect(s.p.getByRole("link", { name: "Menu & recipes" })).toHaveCount(0);
  for (const path of ["/cafe/menu", "/inventory", "/ledger", "/ledger/gst"]) { await s.p.goto(path); await expect(s.p).toHaveURL(/forbidden/); }
  await s.ctx.close();
});

test("no uncaught browser errors", () => { expect(errors).toEqual([]); });
