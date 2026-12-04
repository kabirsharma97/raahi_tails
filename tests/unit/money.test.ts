import { describe, expect, it } from "vitest";
import { dec, percentOf, round2, safeDiv, sum, toDb } from "@/domain/money";

describe("money", () => {
  it("parses INR-formatted input", () => {
    expect(dec("₹1,23,456.50").toFixed(2)).toBe("123456.50");
    expect(dec(null).toFixed(2)).toBe("0.00");
    expect(dec("").toFixed(2)).toBe("0.00");
  });
  it("rejects garbage and non-finite values", () => {
    expect(() => dec("abc")).toThrow();
    expect(() => dec(Infinity)).toThrow();
    expect(() => dec(NaN)).toThrow();
  });
  it("avoids binary floating-point error", () => {
    expect(0.1 + 0.2).not.toBe(0.3); // the trap
    expect(sum([0.1, 0.2]).toString()).toBe("0.3");
    expect(sum(["19.99", "0.01", "100.00"]).toFixed(2)).toBe("120.00");
  });
  it("rounds half up to paise (1.005 → 1.01, which floats get wrong)", () => {
    expect(round2("1.005").toFixed(2)).toBe("1.01");
    expect(round2("2.675").toFixed(2)).toBe("2.68");
    expect(round2("-1.005").toFixed(2)).toBe("-1.01");
  });
  it("toDb yields a canonical 2dp string", () => {
    expect(toDb("12")).toBe("12.00");
    expect(toDb("12.345")).toBe("12.35");
  });
  it("percentOf is exact", () => {
    expect(percentOf("1000", "18").toFixed(2)).toBe("180.00");
    expect(percentOf("99.99", "12.5").toFixed(4)).toBe("12.4988");
  });
  it("safeDiv returns null on zero divisor", () => {
    expect(safeDiv(10, 0)).toBeNull();
    expect(safeDiv(10, 4)!.toString()).toBe("2.5");
  });
});
