import { describe, expect, it } from "vitest";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";

describe("INR and date formatting", () => {
  it("uses Indian digit grouping", () => {
    expect(formatINR("1234567.5")).toBe("₹12,34,567.50");
    expect(formatINR(0)).toBe("₹0.00");
    expect(formatINR("-1000")).toContain("1,000.00");
  });
  it("compacts to lakh / crore", () => {
    expect(formatINR("12345678", { compact: true })).toBe("₹1.23 Cr");
    expect(formatINR("250000", { compact: true })).toBe("₹2.50 L");
  });
  it("renders null as an em dash", () => {
    expect(formatINR(null)).toBe("—");
    expect(formatDate(null)).toBe("—");
  });
  it("calendar date is Asia/Kolkata, not UTC", () => {
    // 20:00 UTC on 3 Dec = 01:30 IST on 4 Dec
    expect(todayInKolkata(new Date("2026-12-03T20:00:00Z"))).toBe("2026-12-04");
    expect(formatDate(new Date("2026-12-03T20:00:00Z"))).toBe("04 Dec 2026");
    expect(todayInKolkata(new Date("2026-12-03T10:00:00Z"))).toBe("2026-12-03");
  });
});
