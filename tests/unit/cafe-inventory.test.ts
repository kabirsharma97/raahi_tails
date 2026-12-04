import { describe, expect, it } from "vitest";
import { emptyStock, issue, receive, countTo, undo, unitCost, isLow } from "@/domain/inventory/costing";
import { contribution, foodCostPct, menuEngineering, recipeCost } from "@/domain/cafe/menu";
import { postCafeSale, postPaidPurchase, postStockCountAdjustment, postStockWriteOff, manualJournal } from "@/domain/ledger/posting";
import { toCsv, csvCell } from "@/domain/export/csv";
import { dec } from "@/domain/money";

describe("weighted-average inventory", () => {
  it("averages purchases at different prices", () => {
    let s = receive(emptyStock(), 10, 500).next; // ₹50/kg
    s = receive(s, 10, 700).next; // ₹70/kg
    expect(s.onHand.toString()).toBe("20");
    expect(unitCost(s).toFixed(2)).toBe("60.00");
  });
  it("issues at the average and leaves no rounding residue when emptied", () => {
    let s = receive(emptyStock(), 3, 100).next; // 33.333…/unit
    const a = issue(s, 1); s = a.next;
    const b = issue(s, 1); s = b.next;
    const c = issue(s, 1); s = c.next;
    expect(s.onHand.toString()).toBe("0");
    expect(s.value.toFixed(2)).toBe("0.00");
    expect(dec(a.value).plus(b.value).plus(c.value).toFixed(2)).toBe("-100.00");
  });
  it("lets stock go negative using the last cost, and value stays consistent", () => {
    const s = receive(emptyStock(), 2, 40).next;
    const m = issue(s, 5);
    expect(m.next.onHand.toString()).toBe("-3");
    expect(m.value.toFixed(2)).toBe("-100.00"); // 40 for the 2 held + 3 × last cost 20
  });
  it("count corrections move quantity and value", () => {
    const s = receive(emptyStock(), 10, 100).next;
    const short = countTo(s, 8);
    expect(short.quantity.toString()).toBe("-2");
    expect(short.value.toFixed(2)).toBe("-20.00");
    const found = countTo(s, 12);
    expect(found.value.toFixed(2)).toBe("20.00");
    expect(countTo(s, 10).value.isZero()).toBe(true);
  });
  it("undo reverses a movement exactly", () => {
    const s0 = receive(emptyStock(), 10, 100).next;
    const m = issue(s0, 4);
    const back = undo(m.next, m);
    expect(back.onHand.equals(s0.onHand) && back.value.equals(s0.value)).toBe(true);
  });
  it("rejects bad input and flags low stock", () => {
    expect(() => receive(emptyStock(), 0, 10)).toThrow();
    expect(() => issue(emptyStock(), -1)).toThrow();
    expect(isLow(5, 5)).toBe(true);
    expect(isLow(6, 5)).toBe(false);
    expect(isLow(0, 0)).toBe(false);
  });
});

describe("menu costing and engineering", () => {
  it("costs a recipe and computes food-cost % on the price before GST", () => {
    const cost = recipeCost([{ quantity: 0.25, unitCost: 80 }, { quantity: 2, unitCost: 5 }]); // 20 + 10
    expect(cost.toFixed(2)).toBe("30.00");
    expect(foodCostPct(cost, 100)!.toString()).toBe("30");
    expect(foodCostPct(cost, 0)).toBeNull();
    expect(contribution(100, cost).toFixed(2)).toBe("70.00");
  });
  it("classifies stars, plowhorses, puzzles and dogs", () => {
    const r = menuEngineering([
      { id: "a", name: "Maggi", unitsSold: 100, contribution: dec(60) },
      { id: "b", name: "Tea", unitsSold: 150, contribution: dec(10) },
      { id: "c", name: "Trout", unitsSold: 5, contribution: dec(300) },
      { id: "d", name: "Soup", unitsSold: 4, contribution: dec(20) },
      { id: "e", name: "Unsold", unitsSold: 0, contribution: dec(1) },
    ])!;
    const k = Object.fromEntries(r.items.map((i) => [i.name, i.klass]));
    expect(k).toEqual({ Maggi: "STAR", Tea: "PLOWHORSE", Trout: "PUZZLE", Soup: "DOG" });
    expect(r.items.find((i) => i.name === "Unsold")).toBeUndefined();
  });
  it("declines to classify fewer than two sold items", () => {
    expect(menuEngineering([{ id: "a", name: "x", unitsSold: 3, contribution: dec(1) }])).toBeNull();
  });
});

describe("café and inventory postings", () => {
  const sum = (ls: { debit: { toString(): string }; credit: { toString(): string } }[], k: "debit" | "credit") => ls.reduce((s, l) => s + Number(l[k].toString()), 0);
  it("sale: cash in, income + output GST out, cost moved from inventory", () => {
    const l = postCafeSale({ taxable: 200, totalTax: 10, paymentAccountCode: "1020", costOfGoods: 64.5 });
    expect(l.map((x) => x.accountCode)).toEqual(["1020", "4100", "2100", "5500", "1300"]);
    expect(sum(l, "debit")).toBeCloseTo(sum(l, "credit"), 2);
  });
  it("sale with no recipe cost or no GST omits those lines", () => {
    expect(postCafeSale({ taxable: 100, totalTax: 0, paymentAccountCode: "1000", costOfGoods: 0 }).map((x) => x.accountCode)).toEqual(["1000", "4100"]);
  });
  it("purchase: claimable GST goes to input credit; otherwise it is part of cost", () => {
    const claim = postPaidPurchase({ debitAccountCode: "1300", taxable: 1000, totalTax: 50, gross: 1050, itcEligible: true, paymentAccountCode: "1010" });
    expect(claim.map((x) => `${x.accountCode}:${x.debit.toString()}:${x.credit.toString()}`)).toEqual(["1300:1000:0", "1500:50:0", "1010:0:1050"]);
    const noClaim = postPaidPurchase({ debitAccountCode: "5400", taxable: 1000, totalTax: 50, gross: 1050, itcEligible: false, paymentAccountCode: "1010" });
    expect(noClaim[0].debit.toString()).toBe("1050");
    expect(() => postPaidPurchase({ debitAccountCode: "1300", taxable: 1000, totalTax: 50, gross: 1000, itcEligible: true, paymentAccountCode: "1010" })).toThrow();
  });
  it("wastage and count adjustments post in the right direction", () => {
    expect(postStockWriteOff({ value: 40 }).map((x) => x.accountCode)).toEqual(["5510", "1300"]);
    expect(postStockCountAdjustment({ value: -20 }).map((x) => x.accountCode)).toEqual(["5520", "1300"]);
    expect(postStockCountAdjustment({ value: 20 }).map((x) => x.accountCode)).toEqual(["1300", "5520"]);
    expect(() => postStockCountAdjustment({ value: 0 })).toThrow();
  });
  it("manual journals must balance", () => {
    expect(() => manualJournal([{ accountCode: "1000", debit: 10, credit: 0 }, { accountCode: "5900", debit: 0, credit: 9 }])).toThrow();
    expect(manualJournal([{ accountCode: "1000", debit: 10, credit: 0 }, { accountCode: "5900", debit: 0, credit: 10 }])).toHaveLength(2);
  });
});

describe("CSV export", () => {
  it("neutralises spreadsheet formulas but keeps real numbers", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+91 98000")).toBe("'+91 98000");
    expect(csvCell("-12.50")).toBe("-12.50");
    expect(csvCell(-12.5)).toBe("-12.5");
    expect(csvCell("a,b")).toBe("\"a,b\"");
    expect(csvCell(null)).toBe("");
  });
  it("writes a BOM and CRLF rows", () => {
    expect(toCsv([["a", "b"], [1, "x\ny"]])).toBe("﻿a,b\r\n1,\"x\ny\"\r\n");
  });
});
