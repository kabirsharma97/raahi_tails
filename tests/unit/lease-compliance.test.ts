import { describe, expect, it } from "vitest";
import { escalationDates, lockInEnd, monthlyRentAt, noticeDeadline, rentDueDates, totalRentOverTerm, type LeaseTerms } from "@/domain/lease/schedule";
import { CLAUSE_KEYS, LEASE_CLAUSES } from "@/domain/lease/clauses";
import { complianceCounts, daysToExpiry, effectiveStatus, STARTER_ITEMS, type ComplianceLike } from "@/domain/compliance/status";
import { generateReminders, type ComplianceIn, type LeaseIn } from "@/domain/reminders/generate";

const lease: LeaseTerms = { monthlyRent: 50000, rentFrequency: "MONTHLY", rentDueDay: 5, commencementDate: "2026-04-01", expiryDate: "2029-03-31", lockInMonths: 6, noticePeriodMonths: 3, escalationPct: 10, escalationEveryMonths: 12 };
const f = (x: { toFixed: (n: number) => string }) => x.toFixed(2);

describe("lease schedule", () => {
  it("escalation dates are strictly inside the term and compound", () => {
    expect(escalationDates(lease)).toEqual(["2027-04-01", "2028-04-01"]);
    expect(f(monthlyRentAt(lease, "2026-12-01"))).toBe("50000.00");
    expect(f(monthlyRentAt(lease, "2027-04-01"))).toBe("55000.00");
    expect(f(monthlyRentAt(lease, "2028-04-01"))).toBe("60500.00");
    expect(escalationDates({ ...lease, escalationPct: 0 })).toEqual([]);
  });
  it("monthly rent due dates", () => {
    const d = rentDueDates(lease, "2026-04-01", "2026-06-30");
    expect(d.map((x) => x.dueDate)).toEqual(["2026-04-05", "2026-05-05", "2026-06-05"]);
    expect(d.every((x) => f(x.amount) === "50000.00")).toBe(true);
  });
  it("quarterly rent covers three months per payment", () => {
    const d = rentDueDates({ ...lease, rentFrequency: "QUARTERLY" }, "2026-04-01", "2026-12-31");
    expect(d.map((x) => x.dueDate)).toEqual(["2026-04-05", "2026-07-05", "2026-10-05"]);
    expect(f(d[0].amount)).toBe("150000.00");
  });
  it("clamps a day-31 due date to month end and skips a due date before commencement", () => {
    const d = rentDueDates({ ...lease, rentDueDay: 31, commencementDate: "2026-01-01", expiryDate: "2026-12-31" }, "2026-01-01", "2026-03-31");
    expect(d.map((x) => x.dueDate)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    const e = rentDueDates({ ...lease, commencementDate: "2026-04-10" }, "2026-04-01", "2026-05-31");
    expect(e.map((x) => x.dueDate)).toEqual(["2026-05-05"]);
  });
  it("notice deadline and lock-in end", () => {
    expect(noticeDeadline(lease)).toBe("2028-12-31");
    expect(lockInEnd(lease)).toBe("2026-10-01");
  });
  it("total rent over the term, with and without escalation", () => {
    expect(f(totalRentOverTerm({ ...lease, expiryDate: "2027-03-31", escalationPct: 0 }))).toBe("600000.00");
    expect(f(totalRentOverTerm({ ...lease, expiryDate: "2028-03-31" }))).toBe("1260000.00");
  });
  it("clause checklist has the 12 required clauses with unique keys", () => {
    expect(LEASE_CLAUSES).toHaveLength(12);
    expect(new Set(CLAUSE_KEYS).size).toBe(12);
  });
});

describe("compliance status", () => {
  const item = (o: Partial<ComplianceLike>): ComplianceLike => ({ status: "APPROVED", applicability: "REQUIRED", expiryDate: null, nextInspectionDate: null, ...o });
  const today = "2026-12-03";
  it("approved past expiry displays as Expired; within 90 days as Renewal due", () => {
    expect(effectiveStatus(item({ expiryDate: "2026-12-02" }), today)).toBe("EXPIRED");
    expect(effectiveStatus(item({ expiryDate: "2026-12-03" }), today)).toBe("RENEWAL_DUE");
    expect(effectiveStatus(item({ expiryDate: "2027-03-03" }), today)).toBe("RENEWAL_DUE");
    expect(effectiveStatus(item({ expiryDate: "2027-03-04" }), today)).toBe("APPROVED");
    expect(effectiveStatus(item({}), today)).toBe("APPROVED");
  });
  it("in-flight applications are not altered by dates; not-applicable wins", () => {
    expect(effectiveStatus(item({ status: "UNDER_REVIEW", expiryDate: "2020-01-01" }), today)).toBe("UNDER_REVIEW");
    expect(effectiveStatus(item({ applicability: "NOT_APPLICABLE" }), today)).toBe("NOT_APPLICABLE");
  });
  it("days to expiry", () => {
    expect(daysToExpiry({ expiryDate: "2027-03-03" }, today)).toBe(90);
    expect(daysToExpiry({ expiryDate: null }, today)).toBeNull();
  });
  it("counts exclude not-applicable and archived items", () => {
    const c = complianceCounts([
      item({ expiryDate: "2026-01-01" }), item({ expiryDate: "2027-01-01" }), item({ status: "UNDER_REVIEW" }), item({ status: "DOCUMENTS_REQUIRED" }),
      item({ status: "NOT_STARTED", applicability: "TO_CONFIRM" }), item({ status: "NOT_APPLICABLE" }), { ...item({ expiryDate: "2026-01-01" }), archived: true },
      item({ nextInspectionDate: "2026-12-20" }),
    ], today);
    expect(c).toEqual({ expired: 1, expiringSoon: 1, pendingApplications: 1, documentsRequired: 1, notStarted: 1, inspectionsSoon: 1, toConfirm: 1 });
  });
  it("starter checklist has all 15 categories, none presumed mandatory", () => {
    expect(STARTER_ITEMS).toHaveLength(15);
  });
});

describe("reminder generation", () => {
  const today = "2026-12-03";
  const comp = (o: Partial<ComplianceIn>): ComplianceIn => ({ id: "c1", name: "Fire NOC", category: "FIRE_SAFETY", status: "APPROVED", applicability: "REQUIRED", expiryDate: null, nextInspectionDate: null, ...o });
  const run = (compliance: ComplianceIn[], leases: LeaseIn[] = [], recurring: { id: string; title: string; nextDueDate: string; active: boolean }[] = []) => generateReminders({ today, leases, compliance, recurring });

  it("creates 90/60/30/7/1-day expiry reminders", () => {
    const r = run([comp({ expiryDate: "2027-03-03" })]);
    expect(r.map((x) => x.remindOn)).toEqual(["2026-12-03", "2027-01-02", "2027-02-01", "2027-02-24", "2027-03-02"]);
    expect(r.every((x) => x.dueDate === "2027-03-03" && x.type === "COMPLIANCE_EXPIRY")).toBe(true);
  });
  it("insurance uses its own reminder type", () => {
    expect(run([comp({ category: "INSURANCE", expiryDate: "2027-03-03" })])[0].type).toBe("INSURANCE_RENEWAL");
  });
  it("skips past, not-applicable and archived items", () => {
    expect(run([comp({ expiryDate: "2026-12-01" })])).toEqual([]);
    expect(run([comp({ expiryDate: "2027-03-03", applicability: "NOT_APPLICABLE" })])).toEqual([]);
    expect(run([comp({ expiryDate: "2027-03-03", archived: true })])).toEqual([]);
    expect(run([comp({ expiryDate: "2027-03-03", status: "NOT_APPLICABLE" })])).toEqual([]);
  });
  it("changing the expiry date changes the dedupe keys (stale ones can be retired)", () => {
    const a = run([comp({ expiryDate: "2027-03-03" })]).map((x) => x.dedupeKey);
    const b = run([comp({ expiryDate: "2027-04-03" })]).map((x) => x.dedupeKey);
    expect(a.filter((k) => b.includes(k))).toEqual([]);
  });
  it("inspection reminders at 30/7/1 days; recurring tasks at 7/1", () => {
    const r = run([comp({ nextInspectionDate: "2027-01-15" })], [], [{ id: "t1", title: "Service generator", nextDueDate: "2026-12-10", active: true }]);
    expect(r.filter((x) => x.type === "INSPECTION").map((x) => x.remindOn)).toEqual(["2026-12-16", "2027-01-08", "2027-01-14"]);
    expect(r.filter((x) => x.type === "RECURRING_TASK").map((x) => x.remindOn)).toEqual(["2026-12-03", "2026-12-09"]);
  });
  it("lease: rent, expiry, notice, escalation and lock-in reminders only for ACTIVE leases", () => {
    const L: LeaseIn = { ...lease, id: "L1", status: "ACTIVE", landlordName: "Mr Sharma", commencementDate: "2026-06-01", expiryDate: "2027-05-31", lockInMonths: 12, noticePeriodMonths: 2 };
    const types = new Set(run([], [L]).map((x) => x.type));
    expect(types).toEqual(new Set(["RENT_DUE", "LEASE_EXPIRY", "NOTICE_DEADLINE", "LOCK_IN_END"]));
    expect(run([], [{ ...L, status: "DRAFT" }])).toEqual([]);
    const withEsc = run([], [{ ...L, expiryDate: "2028-05-31" }]).map((x) => x.type);
    expect(withEsc).toContain("RENT_ESCALATION");
  });
  it("rent reminder text carries the landlord and an INR amount", () => {
    const L: LeaseIn = { ...lease, id: "L1", status: "ACTIVE", landlordName: "Mr Sharma", commencementDate: "2026-06-01", expiryDate: "2027-05-31" };
    const rent = run([], [L]).find((x) => x.type === "RENT_DUE")!;
    expect(rent.title).toContain("Mr Sharma");
    expect(rent.title).toContain("₹50,000.00");
  });
  it("all dedupe keys are unique", () => {
    const L: LeaseIn = { ...lease, id: "L1", status: "ACTIVE", landlordName: "X", commencementDate: "2026-06-01", expiryDate: "2029-05-31" };
    const r = run([comp({ expiryDate: "2027-03-03", nextInspectionDate: "2027-01-15" })], [L]);
    expect(new Set(r.map((x) => x.dedupeKey)).size).toBe(r.length);
  });
});
