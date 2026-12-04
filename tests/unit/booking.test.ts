import { describe, expect, it } from "vitest";
import { nightsBetween, priceStay, rangesOverlap } from "@/domain/booking/stay";
import { summariseFolio } from "@/domain/booking/folio";
import { canTransition, checkInProblem, checkOutProblem, isOpen } from "@/domain/booking/lifecycle";
import { assertBalanced, postCancellationFee, postGuestReceipt, postGuestRefund, postStayInvoice } from "@/domain/ledger/posting";
import { CODE } from "@/domain/ledger/chart";

const net = (lines: { accountCode: string; debit: { toFixed(n: number): string }; credit: { toFixed(n: number): string } }[]) =>
  Object.fromEntries(lines.map((l) => [l.accountCode, (Number(l.debit.toFixed(2)) - Number(l.credit.toFixed(2)))]));

describe("stay dates and pricing", () => {
  it("counts nights; check-out day is not a night", () => {
    expect(nightsBetween("2027-03-10", "2027-03-13")).toBe(3);
    expect(nightsBetween("2027-02-27", "2027-03-02")).toBe(3); // across month end
    expect(() => nightsBetween("2027-03-10", "2027-03-10")).toThrow(/after/);
    expect(() => nightsBetween("2027-03-12", "2027-03-10")).toThrow();
    expect(() => nightsBetween("2027-02-30", "2027-03-02")).toThrow();
  });
  it("back-to-back stays do not overlap; shared nights do", () => {
    expect(rangesOverlap({ startDate: "2027-03-10", endDate: "2027-03-12" }, { startDate: "2027-03-12", endDate: "2027-03-14" })).toBe(false);
    expect(rangesOverlap({ startDate: "2027-03-10", endDate: "2027-03-13" }, { startDate: "2027-03-12", endDate: "2027-03-14" })).toBe(true);
    expect(rangesOverlap({ startDate: "2027-03-10", endDate: "2027-03-20" }, { startDate: "2027-03-12", endDate: "2027-03-14" })).toBe(true);
  });
  it("prices nights × rate and splits GST (exclusive)", () => {
    const p = priceStay({ startDate: "2027-03-10", endDate: "2027-03-13", ratePerNight: "2000", priceBasis: "EXCLUSIVE", supply: "INTRA_STATE", ratePercent: "12", treatment: "TAXABLE" });
    expect([p.nights, p.taxable.toFixed(2), p.cgst.toFixed(2), p.sgst.toFixed(2), p.gross.toFixed(2)]).toEqual([3, "6000.00", "360.00", "360.00", "6720.00"]);
  });
  it("inclusive rates extract tax so the guest pays the quoted rate", () => {
    const p = priceStay({ startDate: "2027-03-10", endDate: "2027-03-12", ratePerNight: "1180", priceBasis: "INCLUSIVE", supply: "INTRA_STATE", ratePercent: "18", treatment: "TAXABLE" });
    expect([p.gross.toFixed(2), p.taxable.toFixed(2), p.totalTax.toFixed(2)]).toEqual(["2360.00", "2000.00", "360.00"]);
  });
  it("exempt and non-GST stays carry no tax; inter-state uses IGST", () => {
    expect(priceStay({ startDate: "2027-03-10", endDate: "2027-03-11", ratePerNight: "800", priceBasis: "EXCLUSIVE", supply: "INTRA_STATE", ratePercent: "12", treatment: "EXEMPT" }).totalTax.toFixed(2)).toBe("0.00");
    const ig = priceStay({ startDate: "2027-03-10", endDate: "2027-03-11", ratePerNight: "1000", priceBasis: "EXCLUSIVE", supply: "INTER_STATE", ratePercent: "12", treatment: "TAXABLE" });
    expect([ig.igst.toFixed(2), ig.cgst.toFixed(2)]).toEqual(["120.00", "0.00"]);
  });
});

describe("guest folio", () => {
  it("open booking: balance is charges minus advances", () => {
    const f = summariseFolio({ openGross: "6720", payments: [{ kind: "RECEIPT", appliedTo: "ADVANCE", amount: "2000" }] });
    expect([f.advanceHeld.toFixed(2), f.balanceDue.toFixed(2), f.paymentStatus]).toEqual(["2000.00", "4720.00", "PARTIAL"]);
  });
  it("unpaid, paid and no-charge states", () => {
    expect(summariseFolio({ openGross: "1000", payments: [] }).paymentStatus).toBe("UNPAID");
    expect(summariseFolio({ openGross: "1000", payments: [{ kind: "RECEIPT", appliedTo: "ADVANCE", amount: "1000" }] }).paymentStatus).toBe("PAID");
    expect(summariseFolio({ openGross: "0", payments: [] }).paymentStatus).toBe("NO_CHARGES");
  });
  it("a refund reduces the advance held", () => {
    const f = summariseFolio({ openGross: "1000", payments: [{ kind: "RECEIPT", appliedTo: "ADVANCE", amount: "1500" }, { kind: "REFUND", appliedTo: "ADVANCE", amount: "500" }] });
    expect(f.advanceHeld.toFixed(2)).toBe("1000.00");
    expect(f.paymentStatus).toBe("PAID");
  });
  it("finalised with part-advance leaves a receivable, settled by later receipts", () => {
    const base = { openGross: "0", finalised: { amount: "6720", advanceApplied: "2000" } };
    expect(summariseFolio({ ...base, payments: [{ kind: "RECEIPT", appliedTo: "ADVANCE", amount: "2000" }] }).balanceDue.toFixed(2)).toBe("4720.00");
    const settled = summariseFolio({ ...base, payments: [{ kind: "RECEIPT", appliedTo: "ADVANCE", amount: "2000" }, { kind: "RECEIPT", appliedTo: "RECEIVABLE", amount: "4720" }] });
    expect([settled.balanceDue.toFixed(2), settled.paymentStatus, settled.refundable.toFixed(2)]).toEqual(["0.00", "PAID", "0.00"]);
  });
  it("finalised with excess advance: credit is refundable and shrinks as refunded", () => {
    const pays = [{ kind: "RECEIPT" as const, appliedTo: "ADVANCE" as const, amount: "5000" }];
    const f = summariseFolio({ openGross: "0", finalised: { amount: "3000", advanceApplied: "3000" }, payments: pays });
    expect([f.balanceDue.toFixed(2), f.refundable.toFixed(2)]).toEqual(["0.00", "2000.00"]);
    expect(summariseFolio({ openGross: "0", finalised: { amount: "3000", advanceApplied: "3000" }, payments: [...pays, { kind: "REFUND", appliedTo: "ADVANCE", amount: "2000" }] }).refundable.toFixed(2)).toBe("0.00");
  });
  it("cancelled booking: fee is retained from the advance and the rest is refundable", () => {
    const f = summariseFolio({ openGross: "0", finalised: { amount: "1000", advanceApplied: "1000" }, payments: [{ kind: "RECEIPT", appliedTo: "ADVANCE", amount: "2500" }] });
    expect([f.balanceDue.toFixed(2), f.refundable.toFixed(2), f.paymentStatus]).toEqual(["0.00", "1500.00", "PAID"]);
  });
});

describe("lifecycle", () => {
  it("only legal transitions", () => {
    expect(canTransition("CONFIRMED", "CHECKED_IN")).toBe(true);
    expect(canTransition("CONFIRMED", "CHECKED_OUT")).toBe(false);
    expect(canTransition("CHECKED_IN", "CANCELLED")).toBe(false); // a stay in progress can't be cancelled
    expect(canTransition("CHECKED_OUT", "CHECKED_IN")).toBe(false);
    expect(canTransition("CANCELLED", "CONFIRMED")).toBe(false);
    expect(isOpen("CHECKED_IN")).toBe(true);
    expect(isOpen("NO_SHOW")).toBe(false);
  });
  it("check-in window and check-out validity", () => {
    const b = { startDate: "2027-03-10", endDate: "2027-03-13" };
    expect(checkInProblem(b, "2027-03-09")).toMatch(/Arrival/);
    expect(checkInProblem(b, "2027-03-10")).toBeNull();
    expect(checkInProblem(b, "2027-03-12")).toBeNull();
    expect(checkInProblem(b, "2027-03-13")).toMatch(/ended/);
    expect(checkOutProblem(b, "2027-03-10", "2027-03-12")).toMatch(/after/);
    expect(checkOutProblem(b, "2027-03-13", "2027-03-12")).toMatch(/future/);
    expect(checkOutProblem(b, "2027-03-12", "2027-03-12")).toBeNull();
  });
});

describe("ledger postings for guests", () => {
  it("advance before check-out is a liability, not revenue", () => {
    const l = postGuestReceipt({ amount: "2000", paymentAccountCode: CODE.UPI, appliedTo: "ADVANCE" });
    assertBalanced(l);
    expect(net(l)).toEqual({ [CODE.UPI]: 2000, [CODE.GUEST_ADVANCES]: -2000 });
  });
  it("settling after check-out clears the receivable", () => {
    expect(net(postGuestReceipt({ amount: "500", paymentAccountCode: CODE.CASH, appliedTo: "RECEIVABLE" }))).toEqual({ [CODE.CASH]: 500, [CODE.RECEIVABLE]: -500 });
  });
  it("refund returns money out of the advance balance", () => {
    expect(net(postGuestRefund({ amount: "300", paymentAccountCode: CODE.BANK }))).toEqual({ [CODE.GUEST_ADVANCES]: 300, [CODE.BANK]: -300 });
  });
  it("check-out: revenue at net, GST as a liability, advance consumed, remainder receivable", () => {
    const l = postStayInvoice({ taxable: "6000", totalTax: "720", advanceApplied: "2000" });
    assertBalanced(l);
    expect(net(l)).toEqual({ [CODE.GUEST_ADVANCES]: 2000, [CODE.RECEIVABLE]: 4720, [CODE.INCOME_ACCOMMODATION]: -6000, [CODE.GST_OUTPUT]: -720 });
  });
  it("fully prepaid check-out creates no receivable; zero-tax stays post no GST line", () => {
    const l = postStayInvoice({ taxable: "1000", totalTax: "0", advanceApplied: "1000" });
    expect(l.map((x) => x.accountCode).sort()).toEqual([CODE.GUEST_ADVANCES, CODE.INCOME_ACCOMMODATION].sort());
  });
  it("an advance can never be applied beyond the invoice", () => {
    expect(() => postStayInvoice({ taxable: "1000", totalTax: "0", advanceApplied: "1500" })).toThrow();
  });
  it("cancellation fee moves money from the advance liability to other income", () => {
    expect(net(postCancellationFee({ fee: "800" }))).toEqual({ [CODE.GUEST_ADVANCES]: 800, [CODE.OTHER_INCOME]: -800 });
  });
});
