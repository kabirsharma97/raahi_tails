/**
 * Inventory costing: weighted-average cost, tracked as quantity + total VALUE per item.
 * Tracking value (not just a unit cost) means the sum of item values always equals the ledger's Inventory account,
 * because every movement carries the exact rupee value that was posted.
 *
 *  unit cost = value / on hand   (when on hand > 0; otherwise the last known purchase cost)
 *  purchase:  on hand += qty, value += purchase cost
 *  consume:   value out = qty × unit cost  (the last unit takes whatever value remains, so no rounding residue)
 * Stock can go negative if sales are rung up before purchases are recorded; it is flagged, never blocked.
 */
import { ZERO, dec, round2, type Dec, type DecimalInput } from "../money";

export interface StockState { onHand: Dec; value: Dec; lastCost: Dec }

export const emptyStock = (): StockState => ({ onHand: ZERO, value: ZERO, lastCost: ZERO });
export const stockOf = (s: { onHand: DecimalInput; value: DecimalInput; lastCost: DecimalInput }): StockState => ({ onHand: dec(s.onHand), value: dec(s.value), lastCost: dec(s.lastCost) });

export function unitCost(s: StockState): Dec {
  return s.onHand.greaterThan(0) ? s.value.dividedBy(s.onHand) : s.lastCost;
}

export interface Movement { quantity: Dec; value: Dec; next: StockState }

/** Stock bought: `cost` is the total paid for the quantity (excluding recoverable GST). */
export function receive(s: StockState, qty: DecimalInput, cost: DecimalInput): Movement {
  const q = dec(qty), c = round2(cost);
  if (q.lessThanOrEqualTo(0)) throw new Error("Quantity must be positive");
  if (c.isNegative()) throw new Error("Cost cannot be negative");
  return { quantity: q, value: c, next: { onHand: s.onHand.plus(q), value: s.value.plus(c), lastCost: c.dividedBy(q) } };
}

/** Stock leaving (sale ingredients, wastage). Returns the (negative) value removed at the current average cost. */
export function issue(s: StockState, qty: DecimalInput): Movement {
  const q = dec(qty);
  if (q.lessThanOrEqualTo(0)) throw new Error("Quantity must be positive");
  let out: Dec;
  if (s.onHand.greaterThan(0) && q.greaterThanOrEqualTo(s.onHand)) out = round2(s.value).plus(q.minus(s.onHand).times(s.lastCost.isZero() ? unitCost(s) : s.lastCost));
  else out = q.times(unitCost(s));
  out = round2(out);
  return { quantity: q.negated(), value: out.negated(), next: { onHand: s.onHand.minus(q), value: s.value.minus(out), lastCost: s.lastCost } };
}

/** Put a counted quantity on the books. The value change is at the current unit cost. */
export function countTo(s: StockState, counted: DecimalInput): Movement {
  const target = dec(counted);
  if (target.isNegative()) throw new Error("Counted quantity cannot be negative");
  const diff = target.minus(s.onHand);
  if (diff.isZero()) return { quantity: ZERO, value: ZERO, next: s };
  if (diff.greaterThan(0)) {
    const v = round2(diff.times(unitCost(s)));
    return { quantity: diff, value: v, next: { onHand: target, value: s.value.plus(v), lastCost: s.lastCost } };
  }
  const m = issue(s, diff.negated());
  return { quantity: m.quantity, value: m.value, next: m.next };
}

/** Undo a movement exactly (used when a sale or purchase is voided). */
export function undo(s: StockState, movement: { quantity: DecimalInput; value: DecimalInput }): StockState {
  return { ...s, onHand: s.onHand.minus(dec(movement.quantity)), value: s.value.minus(dec(movement.value)) };
}

export const isLow = (onHand: DecimalInput, reorderLevel: DecimalInput): boolean => dec(reorderLevel).greaterThan(0) && dec(onHand).lessThanOrEqualTo(dec(reorderLevel));
