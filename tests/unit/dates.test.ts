import { describe, expect, it } from "vitest";
import { addDays, addMonths, diffDays, diffMonths, isYMD } from "@/domain/dates";

describe("dates", () => {
  it("validates calendar dates", () => {
    expect(isYMD("2026-02-28")).toBe(true);
    expect(isYMD("2026-02-30")).toBe(false);
    expect(isYMD("2026-2-3")).toBe(false);
    expect(isYMD("2028-02-29")).toBe(true);
    expect(isYMD("2026-02-29")).toBe(false);
  });
  it("addMonths clamps to month end", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-03-31", -1)).toBe("2026-02-28");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(addMonths("2026-01-15", -13)).toBe("2024-12-15");
  });
  it("addDays and diffDays are inverse and ignore DST/timezone", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDays("2026-12-03", "2027-03-03")).toBe(90);
    expect(diffDays("2027-03-03", "2026-12-03")).toBe(-90);
  });
  it("diffMonths counts whole elapsed months", () => {
    expect(diffMonths("2026-01-15", "2026-02-14")).toBe(0);
    expect(diffMonths("2026-01-15", "2026-02-15")).toBe(1);
    expect(diffMonths("2026-01-31", "2026-02-28")).toBe(1);
    expect(diffMonths("2026-04-01", "2027-04-01")).toBe(12);
    expect(diffMonths("2026-04-01", "2027-03-31")).toBe(11);
    expect(diffMonths("2026-05-01", "2026-04-01")).toBe(-1);
  });
  it("rejects invalid input", () => {
    expect(() => addDays("nope", 1)).toThrow();
  });
});
