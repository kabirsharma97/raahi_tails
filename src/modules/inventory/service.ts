import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { opt, dateOf } from "@/lib/parse";
import { todayInKolkata } from "@/lib/time/format";
import { ZERO, dec, toDb } from "@/domain/money";
import { CODE } from "@/domain/ledger/chart";
import { stockOf, unitCost, isLow } from "@/domain/inventory/costing";
import { postPaidPurchase, postStockCountAdjustment, postStockWriteOff } from "@/domain/ledger/posting";
import { assertNotFuture, postTransaction, requirePaymentAccount, reverseTransaction } from "@/modules/ledger/service";
import { gstForLine } from "@/modules/expenses/service";
import { applyStock } from "./stock";
import { countSchema, itemSchema, purchaseSchema, voidSchema, wastageSchema, type CountInput, type ItemInput, type PurchaseInput, type VoidInput, type WastageInput } from "./schema";

export async function listItems(propertyId: string, includeInactive = false) {
  const rows = await db.inventoryItem.findMany({ where: { propertyId, ...(includeInactive ? {} : { active: true }) }, orderBy: [{ category: "asc" }, { name: "asc" }] });
  return rows.map((r) => {
    const s = stockOf({ onHand: r.onHand, value: r.stockValue, lastCost: r.lastCost });
    return { ...r, unitCost: unitCost(s), low: isLow(r.onHand, r.reorderLevel), negative: r.onHand.isNegative() };
  });
}

export async function createItem(actor: { id: string }, propertyId: string, raw: ItemInput, ip?: string | null) {
  const i = itemSchema.parse(raw);
  try {
    const it = await db.inventoryItem.create({ data: { propertyId, name: i.name, unit: i.unit, category: opt(i.category) ?? "General", reorderLevel: opt(i.reorderLevel) ?? "0" } });
    await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "InventoryItem", entityId: it.id, after: { name: i.name, unit: i.unit }, ip });
  } catch (e) { if ((e as { code?: string }).code === "P2002") throw new AppError("An item with this name already exists."); throw e; }
}

export async function updateItem(actor: { id: string }, propertyId: string, id: string, raw: ItemInput, ip?: string | null) {
  const i = itemSchema.parse(raw);
  const it = await db.inventoryItem.findFirst({ where: { id, propertyId } });
  if (!it) throw new AppError("Item not found.");
  if (it.unit !== i.unit && !it.onHand.isZero()) throw new AppError("The unit can't be changed while stock is on hand.");
  try { await db.inventoryItem.update({ where: { id }, data: { name: i.name, unit: i.unit, category: opt(i.category) ?? "General", reorderLevel: opt(i.reorderLevel) ?? "0" } }); }
  catch (e) { if ((e as { code?: string }).code === "P2002") throw new AppError("An item with this name already exists."); throw e; }
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "InventoryItem", entityId: id, before: { name: it.name, unit: it.unit }, after: { name: i.name, unit: i.unit }, ip });
}

export async function archiveItem(actor: { id: string }, propertyId: string, id: string, ip?: string | null) {
  const it = await db.inventoryItem.findFirst({ where: { id, propertyId, active: true }, include: { recipeLines: { where: { menuItem: { active: true } } } } });
  if (!it) throw new AppError("Item not found.");
  if (it.recipeLines.length) throw new AppError("This item is used in a menu recipe. Remove it from the recipe first.");
  if (!it.onHand.isZero()) throw new AppError("Stock is still on hand. Record wastage or a stock count to bring it to zero first.");
  await db.inventoryItem.update({ where: { id }, data: { active: false } });
  await audit(db, { actorId: actor.id, propertyId, action: "ARCHIVE", entityType: "InventoryItem", entityId: id, before: { name: it.name }, ip });
}

/** Stock bought and paid for. Input GST is credited only if the user marks it eligible; otherwise it joins the stock cost. */
export async function recordPurchase(actor: { id: string }, propertyId: string, raw: PurchaseInput, ip?: string | null) {
  const i = purchaseSchema.parse(raw);
  assertNotFuture(i.date, todayInKolkata(), "A purchase");
  const { account, method } = await requirePaymentAccount(propertyId, i.paymentAccountId);
  const lines: { l: PurchaseInput["lines"][number]; g: Awaited<ReturnType<typeof gstForLine>>["g"]; rateId: string | null }[] = [];
  for (const l of i.lines) {
    const { g, rateId } = await gstForLine(propertyId, { amount: l.amount, priceBasis: l.priceBasis, supply: l.supply, taxRateId: l.taxRateId });
    lines.push({ l, g, rateId });
  }
  const taxable = lines.reduce((s, x) => s.plus(x.g.taxable), ZERO), totalTax = lines.reduce((s, x) => s.plus(x.g.totalTax), ZERO), gross = taxable.plus(totalTax);
  const itc = i.itcEligible && !totalTax.isZero();
  return db.$transaction(async (tx) => {
    const items = await tx.inventoryItem.findMany({ where: { id: { in: i.lines.map((l) => l.itemId) }, propertyId, active: true } });
    if (new Set(i.lines.map((l) => l.itemId)).size !== items.length) throw new AppError("An inventory item is missing or archived.");
    const p = await tx.purchase.create({
      data: {
        propertyId, date: dateOf(i.date), supplier: i.supplier, invoiceNo: opt(i.invoiceNo), notes: opt(i.notes), taxable: toDb(taxable), totalTax: toDb(totalTax), gross: toDb(gross), itcEligible: itc,
        paymentAccountId: account.id, paymentMethod: method, createdById: actor.id,
        lines: { create: lines.map(({ l, g, rateId }) => ({ itemId: l.itemId, quantity: l.quantity, enteredAmount: toDb(l.amount), priceBasis: l.priceBasis, supply: l.supply, taxRateId: rateId, ratePercent: g.ratePercent.toFixed(3), treatment: g.treatment, taxable: toDb(g.taxable), cgst: toDb(g.cgst), sgst: toDb(g.sgst), igst: toDb(g.igst), totalTax: toDb(g.totalTax), gross: toDb(g.gross) })) },
      },
    });
    // Stock is valued at cost excluding recoverable GST.
    await applyStock(tx, { propertyId, actorId: actor.id, date: i.date, movementKind: "PURCHASE", sourceType: "Purchase", sourceId: p.id, notes: i.supplier },
      lines.map(({ l, g }) => ({ itemId: l.itemId, kind: "RECEIVE" as const, quantity: dec(l.quantity), cost: itc ? g.taxable : g.gross })));
    const t = await postTransaction(tx, {
      propertyId, date: dateOf(i.date), description: `Stock purchase — ${i.supplier}`, reference: opt(i.invoiceNo), paymentMethod: method, source: "STOCK_PURCHASE", sourceId: p.id, createdById: actor.id,
      lines: postPaidPurchase({ debitAccountCode: CODE.INVENTORY, taxable, totalTax, gross, itcEligible: itc, paymentAccountCode: account.code, memo: i.supplier }),
    });
    await tx.purchase.update({ where: { id: p.id }, data: { transactionId: t.id } });
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "Purchase", entityId: p.id, after: { supplier: i.supplier, gross: gross.toFixed(2), lines: i.lines.length }, ip });
    return p;
  });
}

export async function voidPurchase(actor: { id: string }, propertyId: string, id: string, raw: VoidInput, ip?: string | null) {
  const { reason } = voidSchema.parse(raw);
  await db.$transaction(async (tx) => {
    const claimed = await tx.purchase.updateMany({ where: { id, propertyId, voidedAt: null }, data: { voidedAt: new Date(), voidedById: actor.id } });
    if (claimed.count === 0) throw new AppError("Purchase not found or already voided.");
    const p = await tx.purchase.findUniqueOrThrow({ where: { id } });
    const moves = await tx.stockMovement.findMany({ where: { sourceType: "Purchase", sourceId: id, kind: "PURCHASE" } });
    await applyStock(tx, { propertyId, actorId: actor.id, date: todayInKolkata(), movementKind: "VOID", sourceType: "Purchase", sourceId: id, notes: reason },
      moves.map((m) => ({ itemId: m.itemId, kind: "UNDO" as const, quantity: dec(m.quantity), value: dec(m.value) })));
    if (p.transactionId) await reverseTransaction(tx, { transactionId: p.transactionId, propertyId, actorId: actor.id, reason, ip });
    await audit(tx, { actorId: actor.id, propertyId, action: "VOID", entityType: "Purchase", entityId: id, before: { supplier: p.supplier, gross: p.gross.toFixed() }, meta: { reason }, ip });
  });
}

export async function recordWastage(actor: { id: string }, propertyId: string, raw: WastageInput, ip?: string | null) {
  const i = wastageSchema.parse(raw);
  assertNotFuture(i.date, todayInKolkata(), "Wastage");
  await db.$transaction(async (tx) => {
    const [r] = await applyStock(tx, { propertyId, actorId: actor.id, date: i.date, movementKind: "WASTAGE", sourceType: "Wastage", sourceId: `w-${Date.now()}`, notes: i.reason }, [{ itemId: i.itemId, kind: "ISSUE", quantity: dec(i.quantity) }]);
    const value = r.value.negated();
    if (value.greaterThan(0)) {
      const t = await postTransaction(tx, { propertyId, date: dateOf(i.date), description: `Wastage — ${i.reason}`, source: "STOCK_WASTAGE", sourceId: i.itemId, createdById: actor.id, lines: postStockWriteOff({ value, memo: i.reason }) });
      await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "Wastage", entityId: t.id, after: { itemId: i.itemId, quantity: i.quantity, value: value.toFixed(2), reason: i.reason }, ip });
    }
  });
}

/** A physical count. Differences become count-variance movements and ledger entries; blank rows are left alone. */
export async function recordCount(actor: { id: string }, propertyId: string, raw: CountInput, ip?: string | null) {
  const i = countSchema.parse(raw);
  assertNotFuture(i.date, todayInKolkata(), "A stock count");
  const rows = i.lines.filter((l) => l.counted.trim() !== "");
  if (rows.length === 0) throw new AppError("Enter at least one counted quantity.");
  return db.$transaction(async (tx) => {
    const key = `c-${Date.now()}`;
    const res = await applyStock(tx, { propertyId, actorId: actor.id, date: i.date, movementKind: "COUNT", sourceType: "Count", sourceId: key, notes: opt(i.notes) }, rows.map((l) => ({ itemId: l.itemId, kind: "COUNT" as const, counted: dec(l.counted) })));
    const total = res.reduce((s, r) => s.plus(r.value), ZERO);
    if (!total.isZero()) {
      await postTransaction(tx, { propertyId, date: dateOf(i.date), description: "Stock count adjustment", source: "STOCK_COUNT", sourceId: key, createdById: actor.id, notes: opt(i.notes), lines: postStockCountAdjustment({ value: total, memo: "Stock count" }) });
    }
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "StockCount", entityId: key, after: { items: rows.length, netValue: total.toFixed(2) }, ip });
    return { items: rows.length, netValue: total.toFixed(2) };
  });
}

export function listPurchases(propertyId: string) {
  return db.purchase.findMany({ where: { propertyId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 100, include: { lines: { include: { item: { select: { name: true, unit: true } } } } } });
}

/**
 * Theoretical vs actual usage over a period, per item. Theoretical = what recipes say the sold dishes used;
 * actual = theoretical + recorded wastage + the stock the counts found missing (minus what they found extra).
 */
export async function consumptionReport(propertyId: string, from: string, to: string) {
  const moves = await db.stockMovement.findMany({ where: { propertyId, date: { gte: dateOf(from), lte: dateOf(to) } }, include: { item: { select: { name: true, unit: true } } } });
  const m = new Map<string, { name: string; unit: string; purchased: ReturnType<typeof dec>; theoretical: ReturnType<typeof dec>; wastage: ReturnType<typeof dec>; countAdj: ReturnType<typeof dec>; countValue: ReturnType<typeof dec> }>();
  for (const x of moves) {
    const r = m.get(x.itemId) ?? { name: x.item.name, unit: x.item.unit, purchased: ZERO, theoretical: ZERO, wastage: ZERO, countAdj: ZERO, countValue: ZERO };
    const q = dec(x.quantity);
    if (x.kind === "PURCHASE") r.purchased = r.purchased.plus(q);
    else if (x.kind === "SALE") r.theoretical = r.theoretical.minus(q);
    else if (x.kind === "WASTAGE") r.wastage = r.wastage.minus(q);
    else if (x.kind === "COUNT") { r.countAdj = r.countAdj.plus(q); r.countValue = r.countValue.plus(dec(x.value)); }
    else if (x.kind === "VOID") { if (x.sourceType === "Purchase") r.purchased = r.purchased.plus(q); else if (x.sourceType === "CafeSale") r.theoretical = r.theoretical.minus(q); }
    m.set(x.itemId, r);
  }
  return [...m.entries()].map(([itemId, r]) => ({ itemId, ...r, actual: r.theoretical.plus(r.wastage).minus(r.countAdj), variance: r.wastage.minus(r.countAdj) })).sort((a, b) => a.name.localeCompare(b.name));
}
