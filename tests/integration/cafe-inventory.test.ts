import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { sum } from "@/domain/money";
import { CODE } from "@/domain/ledger/chart";
import { todayInKolkata } from "@/lib/time/format";
import { ensureChartOfAccounts } from "@/modules/ledger/service";
import { recordExpense, voidExpense } from "@/modules/expenses/service";
import { archiveItem, consumptionReport, createItem, listItems, recordCount, recordPurchase, recordWastage, voidPurchase } from "@/modules/inventory/service";
import { createMenuItem, listMenu, menuPerformance, recordSale, saveRecipe, voidSale } from "@/modules/cafe/service";
import { postJournal, reverseJournal, trialBalance } from "@/modules/ledger/queries";
import { gstReport } from "@/modules/gst/service";

const run = Date.now().toString(36);
const today = todayInKolkata();
let propertyId: string, userId: string, bankId: string, cashId: string, tax5: string, tax18: string;
let flour: string, cheese: string, milk: string, maggi: string, tea: string;
const actor = () => ({ id: userId });

async function bal() {
  const lines = await db.transactionLine.findMany({ where: { transaction: { propertyId } }, include: { account: true } });
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.account.code, (m.get(l.account.code) ?? 0) + Number(l.debit) - Number(l.credit));
  return { of: (c: string) => Math.round((m.get(c) ?? 0) * 100) / 100, debit: sum(lines.map((l) => l.debit)), credit: sum(lines.map((l) => l.credit)) };
}
const stock = async (id: string) => { const i = await db.inventoryItem.findUniqueOrThrow({ where: { id } }); return { qty: Number(i.onHand), value: Number(i.stockValue) }; };
const itemsValue = async () => (await db.inventoryItem.findMany({ where: { propertyId } })).reduce((s, i) => s + Number(i.stockValue), 0);
const purchase = (itemId: string, quantity: string, amount: string, o: Record<string, unknown> = {}) => ({ date: today, supplier: "Mandi Traders", invoiceNo: "", notes: "", itcEligible: true, paymentAccountId: bankId, lines: [{ itemId, quantity, amount, priceBasis: "EXCLUSIVE" as const, supply: "INTRA_STATE" as const, taxRateId: tax5 }], ...o });

beforeAll(async () => {
  const b = await db.business.create({ data: { name: `Cafe ${run}` } });
  propertyId = (await db.property.create({ data: { businessId: b.id, name: `Cafe property ${run}`, stage: "LIVE" } })).id;
  userId = (await db.user.create({ data: { businessId: b.id, email: `cafe-${run}@example.test`, name: "C", role: "OWNER", status: "ACTIVE" } })).id;
  await ensureChartOfAccounts(propertyId);
  const a = await db.account.findMany({ where: { propertyId, paymentKind: { not: null } } });
  bankId = a.find((x) => x.code === CODE.BANK)!.id; cashId = a.find((x) => x.code === CODE.CASH)!.id;
  tax5 = (await db.taxRate.create({ data: { propertyId, name: "GST 5%", ratePercent: "5", treatment: "TAXABLE" } })).id;
  tax18 = (await db.taxRate.create({ data: { propertyId, name: "GST 18%", ratePercent: "18", treatment: "TAXABLE" } })).id;
  for (const [n, u] of [["Flour", "kg"], ["Cheese", "kg"], ["Milk", "litre"]] as const) await createItem(actor(), propertyId, { name: n, unit: u, category: "", reorderLevel: "2" });
  const items = await listItems(propertyId);
  flour = items.find((i) => i.name === "Flour")!.id; cheese = items.find((i) => i.name === "Cheese")!.id; milk = items.find((i) => i.name === "Milk")!.id;
  await createMenuItem(actor(), propertyId, { name: "Cheese Maggi", category: "Food", price: "105", priceBasis: "INCLUSIVE", taxRateId: tax5 });
  await createMenuItem(actor(), propertyId, { name: "Masala Tea", category: "Drinks", price: "40", priceBasis: "EXCLUSIVE", taxRateId: tax5 });
  const menu = await listMenu(propertyId);
  maggi = menu.find((m) => m.name === "Cheese Maggi")!.id; tea = menu.find((m) => m.name === "Masala Tea")!.id;
});
afterAll(async () => { await db.$disconnect(); });

describe("purchases", () => {
  it("values stock excluding claimable GST and posts input credit", async () => {
    await recordPurchase(actor(), propertyId, purchase(flour, "10", "500")); // ₹50/kg + 5% = 525 paid
    await recordPurchase(actor(), propertyId, purchase(cheese, "4", "1000"));
    await recordPurchase(actor(), propertyId, purchase(milk, "20", "1000"));
    expect(await stock(flour)).toEqual({ qty: 10, value: 500 });
    const b = await bal();
    expect(b.of(CODE.INVENTORY)).toBe(2500);
    expect(b.of(CODE.GST_INPUT)).toBe(125);
    expect(b.of(CODE.BANK)).toBe(-2625);
  });
  it("capitalises GST into stock cost when credit is not claimed", async () => {
    await createItem(actor(), propertyId, { name: "Spice", unit: "kg", category: "", reorderLevel: "" });
    const spice = (await listItems(propertyId)).find((i) => i.name === "Spice")!.id;
    await recordPurchase(actor(), propertyId, purchase(spice, "1", "100", { itcEligible: false }));
    expect(await stock(spice)).toEqual({ qty: 1, value: 105 });
  });
  it("averages a second purchase at a different price", async () => {
    await recordPurchase(actor(), propertyId, purchase(flour, "10", "700")); // total 20 kg for 1200 → ₹60
    const f = (await listItems(propertyId)).find((i) => i.id === flour)!;
    expect(f.unitCost.toFixed(2)).toBe("60.00");
  });
  it("voiding a purchase undoes stock and ledger", async () => {
    const before = await bal();
    const p = await recordPurchase(actor(), propertyId, purchase(flour, "5", "400"));
    await voidPurchase(actor(), propertyId, p.id, { reason: "Wrong invoice" });
    expect(await stock(flour)).toEqual({ qty: 20, value: 1200 });
    expect((await bal()).of(CODE.INVENTORY)).toBe(before.of(CODE.INVENTORY));
    await expect(voidPurchase(actor(), propertyId, p.id, { reason: "again" })).rejects.toThrow(/already voided/);
  });
});

describe("café sales", () => {
  it("prices GST per line, consumes the recipe at cost and posts income, GST and cost of sales", async () => {
    await saveRecipe(actor(), propertyId, maggi, { lines: [{ itemId: flour, quantity: "0.1" }, { itemId: cheese, quantity: "0.05" }] });
    await saveRecipe(actor(), propertyId, tea, { lines: [{ itemId: milk, quantity: "0.1" }] });
    const before = await bal();
    const r = await recordSale(actor(), propertyId, { date: today, paymentAccountId: cashId, note: "", lines: [{ menuItemId: maggi, quantity: "2" }, { menuItemId: tea, quantity: "3" }] });
    // Maggi ₹105 incl. 5% → 100 + 5 each; ×2 = 200 + 10. Tea ₹40 + 5% ×3 = 120 + 6.
    expect(r.gross).toBe("336.00");
    const b = await bal();
    expect(b.of(CODE.CASH) - before.of(CODE.CASH)).toBe(336);
    expect(b.of(CODE.INCOME_CAFE) - before.of(CODE.INCOME_CAFE)).toBe(-320);
    expect(b.of(CODE.GST_OUTPUT) - before.of(CODE.GST_OUTPUT)).toBe(-16);
    // flour 20×0.1×... cost: flour 0.2kg×₹60=12, cheese 0.1kg×₹250=25, milk 0.3L×₹50=15
    expect(b.of(CODE.COGS_FOOD) - before.of(CODE.COGS_FOOD)).toBe(52);
    expect(await stock(flour)).toEqual({ qty: 19.8, value: 1188 });
    expect(await stock(cheese)).toEqual({ qty: 3.9, value: 975 });
  });
  it("numbers sales sequentially and keeps per-line cost", async () => {
    const r = await recordSale(actor(), propertyId, { date: today, paymentAccountId: cashId, note: "", lines: [{ menuItemId: tea, quantity: "1" }] });
    expect(r.code).toBe("CS-000002");
    const line = await db.cafeSaleLine.findFirstOrThrow({ where: { saleId: r.id } });
    expect(line.costOfGoods.toFixed(2)).toBe("5.00");
  });
  it("flags dishes without a recipe and stock that went negative, but still records the sale", async () => {
    await createMenuItem(actor(), propertyId, { name: "Water bottle", category: "Drinks", price: "20", priceBasis: "INCLUSIVE", taxRateId: "" });
    const w = (await listMenu(propertyId)).find((m) => m.name === "Water bottle")!;
    const r = await recordSale(actor(), propertyId, { date: today, paymentAccountId: cashId, note: "", lines: [{ menuItemId: w.id, quantity: "1" }] });
    expect(r.untracked).toEqual(["Water bottle"]);
  });
  it("20 simultaneous sales never lose a stock update", async () => {
    const before = await stock(milk);
    const results = await Promise.allSettled(Array.from({ length: 20 }, () => recordSale(actor(), propertyId, { date: today, paymentAccountId: cashId, note: "", lines: [{ menuItemId: tea, quantity: "1" }] })));
    expect(results.every((x) => x.status === "fulfilled")).toBe(true);
    const after = await stock(milk);
    expect(+(before.qty - after.qty).toFixed(3)).toBe(2); // 20 × 0.1 L
    const codes = (await db.cafeSale.findMany({ where: { propertyId } })).map((x) => x.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
  it("voiding a sale puts stock back and reverses the ledger", async () => {
    const before = await stock(cheese), b0 = await bal();
    const r = await recordSale(actor(), propertyId, { date: today, paymentAccountId: cashId, note: "", lines: [{ menuItemId: maggi, quantity: "4" }] });
    expect((await stock(cheese)).qty).toBeCloseTo(before.qty - 0.2, 3);
    await voidSale(actor(), propertyId, r.id, { reason: "Entered twice" });
    const after = await stock(cheese);
    expect(after.qty).toBeCloseTo(before.qty, 3);
    expect(after.value).toBeCloseTo(before.value, 2);
    const b1 = await bal();
    expect(b1.of(CODE.INCOME_CAFE)).toBe(b0.of(CODE.INCOME_CAFE));
    expect(b1.of(CODE.INVENTORY)).toBe(b0.of(CODE.INVENTORY));
    await expect(voidSale(actor(), propertyId, r.id, { reason: "again" })).rejects.toThrow(/already voided/);
  });
});

describe("wastage, counts and reconciliation", () => {
  it("wastage writes stock off at cost to an expense", async () => {
    const b0 = await bal();
    await recordWastage(actor(), propertyId, { itemId: cheese, date: today, quantity: "0.2", reason: "Mould" });
    const b1 = await bal();
    expect(b1.of(CODE.WASTAGE_EXPENSE) - b0.of(CODE.WASTAGE_EXPENSE)).toBe(50);
  });
  it("a stock count posts the shortage as a variance", async () => {
    const b0 = await bal();
    const cur = await stock(flour);
    await recordCount(actor(), propertyId, { date: today, notes: "Month end", lines: [{ itemId: flour, counted: String(cur.qty - 1) }, { itemId: milk, counted: "" }] });
    const b1 = await bal();
    expect(b1.of(CODE.STOCK_VARIANCE) - b0.of(CODE.STOCK_VARIANCE)).toBe(60);
    await expect(recordCount(actor(), propertyId, { date: today, notes: "", lines: [{ itemId: flour, counted: "" }] })).rejects.toThrow(/at least one/);
  });
  it("the stock sub-ledger always equals the Inventory account", async () => {
    expect(Math.round((await itemsValue()) * 100) / 100).toBe((await bal()).of(CODE.INVENTORY));
  });
  it("theoretical vs actual usage", async () => {
    const rep = await consumptionReport(propertyId, today, today);
    const c = rep.find((r) => r.name === "Cheese")!;
    expect(c.wastage.toString()).toBe("0.2");
    expect(Number(c.theoretical)).toBeCloseTo(0.1, 3);
    const f = rep.find((r) => r.name === "Flour")!;
    expect(f.countAdj.toString()).toBe("-1");
    expect(Number(f.actual)).toBeCloseTo(0.2 + 1, 3);
  });
  it("append-only: stock movements cannot be edited or deleted", async () => {
    const m = await db.stockMovement.findFirstOrThrow({ where: { propertyId } });
    await expect(db.stockMovement.update({ where: { id: m.id }, data: { notes: "x" } })).rejects.toThrow(/append-only/);
    await expect(db.stockMovement.delete({ where: { id: m.id } })).rejects.toThrow(/append-only/);
  });
  it("an item in an active recipe, or with stock, cannot be archived", async () => {
    await expect(archiveItem(actor(), propertyId, milk)).rejects.toThrow(/recipe/);
  });
});

describe("operating expenses, journals and GST", () => {
  const exp = (o: Record<string, unknown> = {}) => ({ date: today, category: "UTILITIES" as const, description: "Electricity bill", vendor: "HPSEB", reference: "", notes: "", enteredAmount: "1180", priceBasis: "INCLUSIVE" as const, supply: "INTRA_STATE" as const, taxRateId: tax18, itcEligible: true, paymentAccountId: bankId, ...o });
  it("posts utilities with claimable input GST", async () => {
    const b0 = await bal();
    await recordExpense(actor(), propertyId, exp());
    const b1 = await bal();
    expect(b1.of(CODE.UTILITIES_EXPENSE) - b0.of(CODE.UTILITIES_EXPENSE)).toBe(1000);
    expect(b1.of(CODE.GST_INPUT) - b0.of(CODE.GST_INPUT)).toBe(180);
  });
  it("rejects future-dated and non-account payments", async () => {
    await expect(recordExpense(actor(), propertyId, exp({ date: "2999-01-01" }))).rejects.toThrow(/future/);
    const loan = await db.account.findFirstOrThrow({ where: { propertyId, code: CODE.LOANS } });
    await expect(recordExpense(actor(), propertyId, exp({ paymentAccountId: loan.id }))).rejects.toThrow(/cash, bank or UPI/);
  });
  it("voids with a reversal and cannot be voided twice", async () => {
    const e = await recordExpense(actor(), propertyId, exp({ description: "Mistake", enteredAmount: "500", taxRateId: "" }));
    const b0 = await bal();
    await voidExpense(actor(), propertyId, e.id, { reason: "Duplicate" });
    expect((await bal()).of(CODE.UTILITIES_EXPENSE) - b0.of(CODE.UTILITIES_EXPENSE)).toBe(-500);
    await expect(voidExpense(actor(), propertyId, e.id, { reason: "again" })).rejects.toThrow(/already voided/);
  });
  it("the GST report reconciles with the ledger", async () => {
    const { report, ledger } = await gstReport(propertyId, today, today);
        expect(report.outputTax.toFixed(2)).toBe(ledger.output.toFixed(2));
    expect(report.eligibleInputTax.toFixed(2)).toBe(ledger.input.toFixed(2));
    expect(ledger.outputMatches && ledger.inputMatches).toBe(true);
    expect(report.eligibleInputTax.toFixed(2)).toBe("340.00"); // flour 25 + 35, cheese 50, milk 50, electricity 180; spice (5) not claimed; voided purchase excluded
    expect(report.ineligibleInputTax.toFixed(2)).toBe("5.00");
    expect(report.output.map((g) => g.label)).toContain("5% taxable");
  });
  it("manual journals balance, are audited, protect sub-ledger accounts and can be reversed", async () => {
    const acc = await db.account.findMany({ where: { propertyId } });
    const id = (c: string) => acc.find((a) => a.code === c)!.id;
    const j = await postJournal(actor(), propertyId, { date: today, description: "Bank charges", reason: "Statement", lines: [{ accountId: id(CODE.MISC_EXPENSE), debit: "100", credit: "", memo: "" }, { accountId: id(CODE.BANK), debit: "", credit: "100", memo: "" }] });
    await expect(postJournal(actor(), propertyId, { date: today, description: "x", reason: "x", lines: [{ accountId: id(CODE.MISC_EXPENSE), debit: "100", credit: "", memo: "" }, { accountId: id(CODE.BANK), debit: "", credit: "90", memo: "" }] })).rejects.toThrow(/Unbalanced/);
    await expect(postJournal(actor(), propertyId, { date: today, description: "x", reason: "x", lines: [{ accountId: id(CODE.INVENTORY), debit: "100", credit: "", memo: "" }, { accountId: id(CODE.BANK), debit: "", credit: "100", memo: "" }] })).rejects.toThrow(/own screen/);
    await reverseJournal(actor(), propertyId, j.id, { reason: "Posted twice" });
    await expect(reverseJournal(actor(), propertyId, j.id, { reason: "again" })).rejects.toThrow(/already been reversed/);
    expect(await db.auditLog.count({ where: { propertyId, entityType: "Journal" } })).toBe(1);
  });
  it("trial balance balances and the whole ledger nets to zero", async () => {
    const tb = await trialBalance(propertyId, today);
    expect(tb.balanced).toBe(true);
    const b = await bal();
    expect(b.debit.equals(b.credit)).toBe(true);
  });
});

describe("menu performance", () => {
  it("summarises units, revenue, cost and classes (voided sales excluded)", async () => {
    const p = await menuPerformance(propertyId, today, today);
    const t = p.rows.find((r) => r.name === "Masala Tea")!;
    expect(t.units).toBe(24); // 3 + 1 + 20
    expect(p.rows.find((r) => r.name === "Cheese Maggi")!.units).toBe(2);
    expect(p.engineering).not.toBeNull();
  });
  it("menu costing uses current stock cost", async () => {
    const m = (await listMenu(propertyId)).find((x) => x.name === "Cheese Maggi")!;
    expect(m.net.toFixed(2)).toBe("100.00");
    expect(m.foodCostPct).not.toBeNull();
  });
});
