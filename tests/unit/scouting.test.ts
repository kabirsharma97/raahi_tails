import { describe, expect, it } from "vitest";
import { weightedScore, DEFAULT_CRITERIA } from "@/domain/scouting/scorecard";
import { autoRedFlags, type RedFlagInput } from "@/domain/scouting/redflags";
import { missingDocuments, REQUIRED_DOCS } from "@/domain/scouting/documents";
import { bestIndexes, upfrontLeaseCash } from "@/domain/scouting/compare";

const crit = [{ id: "a", weight: 15, active: true }, { id: "b", weight: 5, active: true }, { id: "c", weight: 30, active: true }];

describe("weighted scorecard", () => {
  it("computes Σ(w·s)/Σw ×10 over scored criteria", () => {
    const r = weightedScore(crit.slice(0, 2), { a: 8, b: 4 });
    expect(r.score!.toFixed(1)).toBe("70.0"); // (15·8 + 5·4)/20 × 10
    expect(r.coveragePct.toFixed(2)).toBe("100.00");
  });
  it("unscored criteria are not treated as zero; coverage exposes the gap", () => {
    const r = weightedScore(crit, { a: 8, b: 4 });
    expect(r.score!.toFixed(1)).toBe("70.0");
    expect(r.coveragePct.toFixed(2)).toBe("40.00"); // 20 of 50
    expect(r.missingCriterionIds).toEqual(["c"]);
    expect(r.scored).toBe(2);
    expect(r.total).toBe(3);
  });
  it("a rating of 0 is a real score, not missing", () => {
    expect(weightedScore(crit.slice(0, 2), { a: 0, b: 10 }).score!.toFixed(1)).toBe("25.0");
  });
  it("returns null with nothing scored; ignores inactive and zero-weight criteria", () => {
    expect(weightedScore(crit, {}).score).toBeNull();
    const r = weightedScore([...crit.slice(0, 2), { id: "x", weight: 50, active: false }, { id: "z", weight: 0, active: true }], { a: 10, b: 10, x: 0 });
    expect(r.score!.toFixed(1)).toBe("100.0");
    expect(r.total).toBe(2);
  });
  it("rejects ratings outside 0–10 or non-integers", () => {
    expect(() => weightedScore(crit, { a: 11 })).toThrow();
    expect(() => weightedScore(crit, { a: -1 })).toThrow();
    expect(() => weightedScore(crit, { a: 5.5 })).toThrow();
  });
  it("default criteria cover the ten required dimensions and weights total 100", () => {
    expect(DEFAULT_CRITERIA).toHaveLength(10);
    expect(DEFAULT_CRITERIA.reduce((s, c) => s + c.weight, 0)).toBe(100);
  });
});

const good: RedFlagInput = {
  askingMonthlyRent: 50000, securityDeposit: 150000, annualEscalationPct: 5, leaseDurationMonths: 36, lockInMonths: 12,
  generatorKva: 10, water: "YES", internet: "YES", condition: "GOOD", tourismRegistrationClaim: "YES", buildingApprovalsClaim: "YES",
  uploadedDocTypes: ["ownership_title", "building_completion"], docsNotApplicable: [], disasterRiskScore: 8,
};
const codes = (p: RedFlagInput) => autoRedFlags(p).map((f) => f.code);

describe("automatic red flags", () => {
  it("a clean property raises no critical flags", () => {
    expect(autoRedFlags(good).filter((f) => f.severity === "CRITICAL")).toEqual([]);
  });
  it("owner stating no approvals is critical and sorted first", () => {
    const flags = autoRedFlags({ ...good, buildingApprovalsClaim: "NO", internet: "NO" });
    expect(flags[0]).toMatchObject({ code: "approvals_no", severity: "CRITICAL" });
    expect(flags.map((f) => f.severity)).toEqual([...flags.map((f) => f.severity)].sort((a, b) => (a === b ? 0 : a === "CRITICAL" ? -1 : 1)));
  });
  it("missing core documents are critical; marking them not applicable clears the flag", () => {
    expect(codes({ ...good, uploadedDocTypes: [] })).toContain("core_docs_missing");
    expect(codes({ ...good, uploadedDocTypes: [], docsNotApplicable: ["ownership_title", "building_completion"] })).not.toContain("core_docs_missing");
  });
  it("applies thresholds exactly at the boundary (deposit > 6 months, escalation > 10%)", () => {
    expect(codes({ ...good, securityDeposit: 300000 })).not.toContain("high_deposit");
    expect(codes({ ...good, securityDeposit: 300001 })).toContain("high_deposit");
    expect(codes({ ...good, annualEscalationPct: 10 })).not.toContain("high_escalation");
    expect(codes({ ...good, annualEscalationPct: 10.5 })).toContain("high_escalation");
  });
  it("flags disaster risk at or below 4, a full-term lock-in, no water and no generator", () => {
    expect(codes({ ...good, disasterRiskScore: 4 })).toContain("disaster_risk");
    expect(codes({ ...good, disasterRiskScore: 5 })).not.toContain("disaster_risk");
    expect(codes({ ...good, lockInMonths: 36 })).toContain("full_lock_in");
    expect(codes({ ...good, water: "NO" })).toContain("no_water");
    expect(codes({ ...good, generatorKva: 0 })).toContain("no_generator");
    expect(codes({ ...good, generatorKva: null })).toContain("no_generator");
  });
  it("never uses legal-conclusion language", () => {
    const all = autoRedFlags({ ...good, buildingApprovalsClaim: "NO", tourismRegistrationClaim: "UNKNOWN", water: "NO", internet: "NO", condition: "POOR", uploadedDocTypes: [], generatorKva: null, securityDeposit: 999999, annualEscalationPct: 20, lockInMonths: 36, disasterRiskScore: 1 });
    for (const f of all) expect(`${f.title} ${f.detail}`).not.toMatch(/\b(legally (approved|compliant)|is compliant|fully compliant)\b/i);
  });
});

describe("documents and comparison helpers", () => {
  it("lists what is still missing", () => {
    expect(missingDocuments(["ownership_title", null], []).map((d) => d.type)).not.toContain("ownership_title");
    expect(missingDocuments([], ["site_photos"]).map((d) => d.type)).not.toContain("site_photos");
    expect(missingDocuments([], [])).toHaveLength(REQUIRED_DOCS.length);
  });
  it("upfront lease cash = deposit + brokerage + advance rent months × rent", () => {
    expect(upfrontLeaseCash({ securityDeposit: 300000, brokerage: 30000, advanceRentMonths: 2, askingMonthlyRent: 50000 }).toFixed(2)).toBe("430000.00");
    expect(upfrontLeaseCash({}).toFixed(2)).toBe("0.00");
  });
  it("bestIndexes highlights the best value, handles ties/nulls/singletons", () => {
    expect(bestIndexes([50000, 40000, null], "low")).toEqual([1]);
    expect(bestIndexes([10, 30, 30], "high")).toEqual([1, 2]);
    expect(bestIndexes([10], "high")).toEqual([]);
    expect(bestIndexes([10, 20], null)).toEqual([]);
  });
});
