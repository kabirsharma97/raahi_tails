import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { dateOf } from "@/lib/parse";
import { todayInKolkata } from "@/lib/time/format";
import { ZERO, dec, round2, toDb } from "@/domain/money";
import { calculateGst } from "@/domain/tax/gst";
import { contribution, foodCostPct, menuEngineering, recipeCost } from "@/domain/cafe/menu";
import { postCafeSale } from "@/domain/ledger/posting";
import { stockOf, unitCost } from "@/domain/inventory/costing";
import { assertNotFuture, postTransaction, requirePaymentAccount, reverseTransaction } from "@/modules/ledger/service";
import { applyStock } from "@/modules/inventory/stock";
import { menuItemSchema, recipeSchema, saleSchema, voidSchema, type MenuItemInput, type RecipeInput, type SaleInput, type VoidInput } from "./schema";

const unique = (e: unknown) => (e as { code?: string }).code === "P2002";

/** Menu with live costing: recipe cost at current stock unit costs, price before GST, food-cost % and contribution. */
export async function listMenu(propertyId: string, includeInactive = false) {
  const rows = await db.menuItem.findMany({
    where: { propertyId, ...(includeInactive ? {} : { active: true }) }, orderBy: [{ category: "asc" }, { name: "asc" }],
    include: { taxRate: true, recipe: { include: { item: true } } },
  });
  return rows.map((m) => {
    const g = calculateGst({ amount: m.price, ratePercent: m.taxRate?.ratePercent ?? 0, basis: m.priceBasis, supply: "INTRA_STATE", treatment: m.taxRate?.treatment ?? "NON_GST" });
    const cost = recipeCost(m.recipe.map((r) => ({ quantity: r.quantity, unitCost: unitCost(stockOf({ onHand: r.item.onHand, value: r.item.stockValue, lastCost: r.item.lastCost })) })));
    return { ...m, net: g.taxable, tax: g.totalTax, cost, hasRecipe: m.recipe.length > 0, foodCostPct: m.recipe.length ? foodCostPct(cost, g.taxable) : null, contribution: m.recipe.length ? contribution(g.taxable, cost) : null };
  });
}

export async function createMenuItem(actor: { id: string }, propertyId: string, raw: MenuItemInput, ip?: string | null) {
  const i = menuItemSchema.parse(raw);
  if (i.taxRateId && !(await db.taxRate.findFirst({ where: { id: i.taxRateId, propertyId } }))) throw new AppError("Tax rate not found.");
  try {
    const m = await db.menuItem.create({ data: { propertyId, name: i.name, category: i.category, price: i.price, priceBasis: i.priceBasis, taxRateId: i.taxRateId || null } });
    await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "MenuItem", entityId: m.id, after: { name: i.name, price: i.price }, ip });
  } catch (e) { if (unique(e)) throw new AppError("A menu item with this name already exists."); throw e; }
}

export async function updateMenuItem(actor: { id: string }, propertyId: string, id: string, raw: MenuItemInput, ip?: string | null) {
  const i = menuItemSchema.parse(raw);
  const m = await db.menuItem.findFirst({ where: { id, propertyId } });
  if (!m) throw new AppError("Menu item not found.");
  if (i.taxRateId && !(await db.taxRate.findFirst({ where: { id: i.taxRateId, propertyId } }))) throw new AppError("Tax rate not found.");
  try { await db.menuItem.update({ where: { id }, data: { name: i.name, category: i.category, price: i.price, priceBasis: i.priceBasis, taxRateId: i.taxRateId || null } }); }
  catch (e) { if (unique(e)) throw new AppError("A menu item with this name already exists."); throw e; }
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "MenuItem", entityId: id, before: { name: m.name, price: m.price.toFixed() }, after: { name: i.name, price: i.price }, ip });
}

export async function setMenuItemActive(actor: { id: string }, propertyId: string, id: string, active: boolean, ip?: string | null) {
  const r = await db.menuItem.updateMany({ where: { id, propertyId }, data: { active } });
  if (r.count === 0) throw new AppError("Menu item not found.");
  await audit(db, { actorId: actor.id, propertyId, action: active ? "RESTORE" : "ARCHIVE", entityType: "MenuItem", entityId: id, ip });
}

export async function saveRecipe(actor: { id: string }, propertyId: string, id: string, raw: RecipeInput, ip?: string | null) {
  const { lines } = recipeSchema.parse(raw);
  const m = await db.menuItem.findFirst({ where: { id, propertyId } });
  if (!m) throw new AppError("Menu item not found.");
  if (new Set(lines.map((l) => l.itemId)).size !== lines.length) throw new AppError("An ingredient appears twice. Combine the quantities.");
  const items = await db.inventoryItem.findMany({ where: { propertyId, active: true, id: { in: lines.map((l) => l.itemId) } } });
  if (items.length !== lines.length) throw new AppError("An ingredient is missing or archived.");
  await db.$transaction(async (tx) => {
    await tx.recipeLine.deleteMany({ where: { menuItemId: id } });
    await tx.recipeLine.createMany({ data: lines.map((l) => ({ menuItemId: id, itemId: l.itemId, quantity: l.quantity })) });
    await audit(tx, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "Recipe", entityId: id, after: { ingredients: lines.length }, ip });
  });
}

export async function recordSale(actor: { id: string }, propertyId: string, raw: SaleInput, ip?: string | null) {
  const i = saleSchema.parse(raw);
  assertNotFuture(i.date, todayInKolkata(), "A sale");
  const { account, method } = await requirePaymentAccount(propertyId, i.paymentAccountId);
  const ids = [...new Set(i.lines.map((l) => l.menuItemId))];
  const menu = await db.menuItem.findMany({ where: { id: { in: ids }, propertyId, active: true }, include: { taxRate: true, recipe: true } });
  if (menu.length !== ids.length) throw new AppError("A menu item is unavailable. Refresh and try again.");
  const by = new Map(menu.map((m) => [m.id, m]));

  return db.$transaction(async (tx) => {
    const prop = await tx.property.update({ where: { id: propertyId }, data: { cafeSeq: { increment: 1 } }, select: { cafeSeq: true } });
    const code = `CS-${String(prop.cafeSeq).padStart(6, "0")}`;
    // Price each line (GST rounded per line), then take the ingredients out of stock.
    const priced = i.lines.map((l, idx) => {
      const m = by.get(l.menuItemId)!, qty = Number(l.quantity);
      const g = calculateGst({ amount: dec(m.price).times(qty), ratePercent: m.taxRate?.ratePercent ?? 0, basis: m.priceBasis, supply: "INTRA_STATE", treatment: m.taxRate?.treatment ?? "NON_GST" });
      return { idx, m, qty, g };
    });
    const ops = priced.flatMap((p) => p.m.recipe.map((r) => ({ itemId: r.itemId, kind: "ISSUE" as const, quantity: dec(r.quantity).times(p.qty), tag: String(p.idx) })));
    const sale = await tx.cafeSale.create({ data: { propertyId, code, date: dateOf(i.date), paymentAccountId: account.id, paymentMethod: method, note: i.note.trim() || null, taxable: "0", totalTax: "0", gross: "0", createdById: actor.id } });
    const res = await applyStock(tx, { propertyId, actorId: actor.id, date: i.date, movementKind: "SALE", sourceType: "CafeSale", sourceId: sale.id, notes: code }, ops);
    const costOf = (idx: number) => res.filter((r) => r.tag === String(idx)).reduce((s, r) => s.plus(r.value.negated()), ZERO);
    const taxable = priced.reduce((s, p) => s.plus(p.g.taxable), ZERO), totalTax = priced.reduce((s, p) => s.plus(p.g.totalTax), ZERO), cost = priced.reduce((s, p) => s.plus(costOf(p.idx)), ZERO);
    await tx.cafeSaleLine.createMany({
      data: priced.map((p) => ({ saleId: sale.id, menuItemId: p.m.id, name: p.m.name, quantity: p.qty, unitPrice: toDb(p.m.price), priceBasis: p.m.priceBasis, taxRateId: p.m.taxRateId, ratePercent: p.g.ratePercent.toFixed(3), treatment: p.g.treatment, taxable: toDb(p.g.taxable), cgst: toDb(p.g.cgst), sgst: toDb(p.g.sgst), igst: toDb(p.g.igst), totalTax: toDb(p.g.totalTax), gross: toDb(p.g.gross), costOfGoods: toDb(costOf(p.idx)) })),
    });
    const t = await postTransaction(tx, { propertyId, date: dateOf(i.date), description: `Café sale ${code}`, paymentMethod: method, source: "CAFE_SALE", sourceId: sale.id, createdById: actor.id, lines: postCafeSale({ taxable, totalTax, paymentAccountCode: account.code, costOfGoods: cost, memo: code }) });
    await tx.cafeSale.update({ where: { id: sale.id }, data: { taxable: toDb(taxable), totalTax: toDb(totalTax), gross: toDb(taxable.plus(totalTax)), costOfGoods: toDb(cost), transactionId: t.id } });
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "CafeSale", entityId: sale.id, after: { code, gross: taxable.plus(totalTax).toFixed(2), lines: i.lines.length }, ip });
    return { id: sale.id, code, gross: taxable.plus(totalTax).toFixed(2), negativeStock: res.some((r) => r.wentNegative), untracked: priced.filter((p) => p.m.recipe.length === 0).map((p) => p.m.name) };
  });
}

export async function voidSale(actor: { id: string }, propertyId: string, id: string, raw: VoidInput, ip?: string | null) {
  const { reason } = voidSchema.parse(raw);
  await db.$transaction(async (tx) => {
    const claimed = await tx.cafeSale.updateMany({ where: { id, propertyId, voidedAt: null }, data: { voidedAt: new Date(), voidedById: actor.id } });
    if (claimed.count === 0) throw new AppError("Sale not found or already voided.");
    const s = await tx.cafeSale.findUniqueOrThrow({ where: { id } });
    const moves = await tx.stockMovement.findMany({ where: { sourceType: "CafeSale", sourceId: id, kind: "SALE" } });
    await applyStock(tx, { propertyId, actorId: actor.id, date: todayInKolkata(), movementKind: "VOID", sourceType: "CafeSale", sourceId: id, notes: reason },
      moves.map((m) => ({ itemId: m.itemId, kind: "UNDO" as const, quantity: dec(m.quantity), value: dec(m.value) })));
    if (s.transactionId) await reverseTransaction(tx, { transactionId: s.transactionId, propertyId, actorId: actor.id, reason, ip });
    await audit(tx, { actorId: actor.id, propertyId, action: "VOID", entityType: "CafeSale", entityId: id, before: { code: s.code, gross: s.gross.toFixed() }, meta: { reason }, ip });
  });
}

export function listSales(propertyId: string, f: { from?: string; to?: string } = {}) {
  return db.cafeSale.findMany({
    where: { propertyId, date: { ...(f.from ? { gte: dateOf(f.from) } : {}), ...(f.to ? { lte: dateOf(f.to) } : {}) } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 300, include: { lines: true },
  });
}

/** Sales performance and menu-engineering classes for a period (voided sales excluded). */
export async function menuPerformance(propertyId: string, from: string, to: string) {
  const lines = await db.cafeSaleLine.findMany({ where: { sale: { propertyId, voidedAt: null, date: { gte: dateOf(from), lte: dateOf(to) } } } });
  const m = new Map<string, { id: string; name: string; units: number; revenue: ReturnType<typeof dec>; cost: ReturnType<typeof dec> }>();
  for (const l of lines) {
    const r = m.get(l.menuItemId) ?? { id: l.menuItemId, name: l.name, units: 0, revenue: ZERO, cost: ZERO };
    r.units += l.quantity; r.revenue = r.revenue.plus(l.taxable); r.cost = r.cost.plus(l.costOfGoods);
    m.set(l.menuItemId, r);
  }
  const rows = [...m.values()].map((r) => ({ ...r, contribution: round2(r.revenue.minus(r.cost)), foodCostPct: foodCostPct(r.cost, r.revenue) }));
  const eng = menuEngineering(rows.map((r) => ({ id: r.id, name: r.name, unitsSold: r.units, contribution: r.units ? round2(r.revenue.minus(r.cost).dividedBy(r.units)) : ZERO })));
  const klass = new Map(eng?.items.map((x) => [x.id, x.klass]));
  return { rows: rows.map((r) => ({ ...r, klass: klass.get(r.id) ?? null })).sort((a, b) => b.units - a.units), engineering: eng, totals: { units: rows.reduce((s, r) => s + r.units, 0), revenue: rows.reduce((s, r) => s.plus(r.revenue), ZERO), cost: rows.reduce((s, r) => s.plus(r.cost), ZERO) } };
}
