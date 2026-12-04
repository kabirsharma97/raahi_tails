import "server-only";
import { Prisma, type StockMovementKind } from "@prisma/client";
import { AppError } from "@/lib/errors";
import { dateOf } from "@/lib/parse";
import { toDb, type Dec } from "@/domain/money";
import { countTo, issue, receive, stockOf, undo, type StockState } from "@/domain/inventory/costing";

type Tx = Prisma.TransactionClient;

export type StockOp =
  | { itemId: string; kind: "RECEIVE"; quantity: Dec; cost: Dec; tag?: string }
  | { itemId: string; kind: "ISSUE"; quantity: Dec; tag?: string }
  | { itemId: string; kind: "COUNT"; counted: Dec; tag?: string }
  | { itemId: string; kind: "UNDO"; quantity: Dec; value: Dec; tag?: string };
export interface StockResult { itemId: string; tag?: string; quantity: Dec; value: Dec; wentNegative: boolean }

/**
 * Applies stock operations atomically. Item rows are locked (in id order, so two concurrent sales can't deadlock) and each
 * operation writes an append-only StockMovement; the item's quantity/value are only ever changed here.
 */
export async function applyStock(
  tx: Tx,
  c: { propertyId: string; actorId: string; date: string; movementKind: StockMovementKind; sourceType: string; sourceId: string; notes?: string | null },
  ops: StockOp[],
): Promise<StockResult[]> {
  if (ops.length === 0) return [];
  const ids = [...new Set(ops.map((o) => o.itemId))].sort();
  const locked = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT "id" FROM "InventoryItem" WHERE "propertyId" = ${c.propertyId} AND "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`);
  if (locked.length !== ids.length) throw new AppError("An inventory item no longer exists.");
  const rows = await tx.inventoryItem.findMany({ where: { id: { in: ids } } });
  const state = new Map<string, StockState>(rows.map((r) => [r.id, stockOf({ onHand: r.onHand, value: r.stockValue, lastCost: r.lastCost })]));
  const results: StockResult[] = [];
  for (const op of ops) {
    const s = state.get(op.itemId)!;
    let quantity: Dec, value: Dec, next: StockState;
    if (op.kind === "RECEIVE") ({ quantity, value, next } = receive(s, op.quantity, op.cost));
    else if (op.kind === "ISSUE") ({ quantity, value, next } = issue(s, op.quantity));
    else if (op.kind === "COUNT") ({ quantity, value, next } = countTo(s, op.counted));
    else { quantity = op.quantity.negated(); value = op.value.negated(); next = undo(s, { quantity: op.quantity, value: op.value }); }
    state.set(op.itemId, next);
    results.push({ itemId: op.itemId, tag: op.tag, quantity, value, wentNegative: next.onHand.isNegative() });
    if (!quantity.isZero() || !value.isZero()) {
      await tx.stockMovement.create({ data: { propertyId: c.propertyId, itemId: op.itemId, kind: c.movementKind, date: dateOf(c.date), quantity: quantity.toFixed(3), value: toDb(value), sourceType: c.sourceType, sourceId: c.sourceId, notes: c.notes ?? null, createdById: c.actorId } });
    }
  }
  for (const [id, s] of state) await tx.inventoryItem.update({ where: { id }, data: { onHand: s.onHand.toFixed(3), stockValue: toDb(s.value), lastCost: s.lastCost.toFixed(4) } });
  return results;
}
