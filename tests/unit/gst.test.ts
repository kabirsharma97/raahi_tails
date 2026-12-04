import { describe, expect, it } from "vitest";
import { calculateGst, netGstPosition, rateFromSlabs, summariseGst } from "@/domain/tax/gst";

const f = (d: { toFixed: (n: number) => string }) => d.toFixed(2);

describe("calculateGst — exclusive pricing", () => {
  it("intra-state splits equally into CGST + SGST", () => {
    const r = calculateGst({ amount: "1000", ratePercent: "18", basis: "EXCLUSIVE", supply: "INTRA_STATE" });
    expect([f(r.taxable), f(r.cgst), f(r.sgst), f(r.igst), f(r.totalTax), f(r.gross)]).toEqual(["1000.00", "90.00", "90.00", "0.00", "180.00", "1180.00"]);
  });
  it("inter-state charges IGST only", () => {
    const r = calculateGst({ amount: "1000", ratePercent: "5", basis: "EXCLUSIVE", supply: "INTER_STATE" });
    expect([f(r.cgst), f(r.sgst), f(r.igst), f(r.gross)]).toEqual(["0.00", "0.00", "50.00", "1050.00"]);
  });
  it("odd paisa: CGST + SGST always equals total tax exactly", () => {
    const r = calculateGst({ amount: "100.10", ratePercent: "5", basis: "EXCLUSIVE", supply: "INTRA_STATE" });
    expect(f(r.totalTax)).toBe("5.01"); // 5.005 → half-up
    expect(f(r.cgst)).toBe("2.51");
    expect(f(r.sgst)).toBe("2.50");
    expect(r.cgst.plus(r.sgst).equals(r.totalTax)).toBe(true);
  });
  it("supports non-standard / mixed rates without assuming any default", () => {
    for (const rate of ["0", "0.25", "3", "5", "12", "18", "28", "7.5"]) {
      const r = calculateGst({ amount: "250", ratePercent: rate, basis: "EXCLUSIVE", supply: "INTRA_STATE" });
      expect(r.gross.equals(r.taxable.plus(r.totalTax))).toBe(true);
      expect(r.cgst.plus(r.sgst).equals(r.totalTax)).toBe(true);
    }
  });
});

describe("calculateGst — inclusive pricing", () => {
  it("extracts tax from a tax-inclusive price", () => {
    const r = calculateGst({ amount: "1180", ratePercent: "18", basis: "INCLUSIVE", supply: "INTRA_STATE" });
    expect([f(r.taxable), f(r.totalTax), f(r.gross)]).toEqual(["1000.00", "180.00", "1180.00"]);
  });
  it("gross always equals the entered amount (no paisa drift)", () => {
    for (const amt of ["1000", "999.99", "123.45", "7500", "0.01", "5555.55"]) {
      for (const rate of ["5", "12", "18", "28"]) {
        const r = calculateGst({ amount: amt, ratePercent: rate, basis: "INCLUSIVE", supply: "INTRA_STATE" });
        expect(f(r.gross)).toBe(Number(amt).toFixed(2));
        expect(r.cgst.plus(r.sgst).equals(r.totalTax)).toBe(true);
      }
    }
  });
  it("hand-computed: ₹1000 inclusive @5% → taxable 952.38, tax 47.62", () => {
    const r = calculateGst({ amount: "1000", ratePercent: "5", basis: "INCLUSIVE", supply: "INTRA_STATE" });
    expect([f(r.taxable), f(r.totalTax)]).toEqual(["952.38", "47.62"]);
  });
});

describe("calculateGst — treatments and validation", () => {
  it.each(["EXEMPT", "NIL_RATED", "ZERO_RATED", "NON_GST"] as const)("%s carries no tax regardless of rate field", (treatment) => {
    const r = calculateGst({ amount: "500", ratePercent: "18", basis: "EXCLUSIVE", supply: "INTRA_STATE", treatment });
    expect(f(r.totalTax)).toBe("0.00");
    expect(f(r.gross)).toBe("500.00");
    expect(r.treatment).toBe(treatment);
  });
  it("rejects negative amounts (refunds must be reversals) and out-of-range rates", () => {
    expect(() => calculateGst({ amount: "-1", ratePercent: "5", basis: "EXCLUSIVE", supply: "INTRA_STATE" })).toThrow(/negative/);
    expect(() => calculateGst({ amount: "1", ratePercent: "101", basis: "EXCLUSIVE", supply: "INTRA_STATE" })).toThrow(/range/);
    expect(() => calculateGst({ amount: "1", ratePercent: "-1", basis: "EXCLUSIVE", supply: "INTRA_STATE" })).toThrow(/range/);
  });
  it("zero amount is valid", () => {
    expect(f(calculateGst({ amount: "0", ratePercent: "18", basis: "INCLUSIVE", supply: "INTRA_STATE" }).gross)).toBe("0.00");
  });
});

describe("rateFromSlabs (tariff-based rates are user data, illustrative values here)", () => {
  const slabs = [{ upTo: null, ratePercent: "18" }, { upTo: "7500", ratePercent: "5" }]; // deliberately unsorted
  it("picks the slab by unit price, boundary inclusive", () => {
    expect(rateFromSlabs("1000", slabs).toString()).toBe("5");
    expect(rateFromSlabs("7500", slabs).toString()).toBe("5");
    expect(rateFromSlabs("7500.01", slabs).toString()).toBe("18");
  });
  it("errors when no slab covers the price or none configured", () => {
    expect(() => rateFromSlabs("9000", [{ upTo: "7500", ratePercent: "5" }])).toThrow(/open-ended/);
    expect(() => rateFromSlabs("1", [])).toThrow();
  });
});

describe("summariseGst and netGstPosition", () => {
  it("sums component-wise", () => {
    const a = calculateGst({ amount: "1000", ratePercent: "18", basis: "EXCLUSIVE", supply: "INTRA_STATE" });
    const b = calculateGst({ amount: "200", ratePercent: "5", basis: "EXCLUSIVE", supply: "INTER_STATE" });
    const s = summariseGst([a, b]);
    expect([f(s.taxable), f(s.cgst), f(s.sgst), f(s.igst), f(s.totalTax), f(s.gross)]).toEqual(["1200.00", "90.00", "90.00", "10.00", "190.00", "1390.00"]);
  });
  it("net payable = output − eligible input", () => {
    const n = netGstPosition("500", "200");
    expect([f(n.netPayable), f(n.creditCarriedForward)]).toEqual(["300.00", "0.00"]);
  });
  it("excess input becomes carried-forward credit, never negative payable", () => {
    const n = netGstPosition("100", "250");
    expect([f(n.netPayable), f(n.creditCarriedForward)]).toEqual(["0.00", "150.00"]);
  });
  it("opening credit offsets the period's output tax", () => {
    const n = netGstPosition("100", "20", "50");
    expect([f(n.inputTaxCredit), f(n.netPayable)]).toEqual(["70.00", "30.00"]);
  });
});
