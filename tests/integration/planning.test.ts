import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { archiveScenario, createScenario, getScenario, listScenarios, saveScenario, suggestAssumptions } from "@/modules/planning/service";
import { createFunding, createReceipt } from "@/modules/investment/service";
import { createLease } from "@/modules/lease/service";
import { ensureChartOfAccounts } from "@/modules/ledger/service";
import { CODE } from "@/domain/ledger/chart";
import { forecast } from "@/domain/forecast/engine";
import { summarise } from "@/domain/forecast/metrics";
import type { LeaseInput } from "@/modules/lease/schema";

const run = Date.now().toString(36);
let propertyId: string, userId: string;
const actor = () => ({ id: userId });
const opts = (over = {}) => ({ propertyId, minCashReserve: "50000", canSeeLease: true, canSeeInvestment: true, ...over });

beforeAll(async () => {
  const b = await db.business.create({ data: { name: `Plan ${run}` } });
  propertyId = (await db.property.create({ data: { businessId: b.id, name: `Plan property ${run}` } })).id;
  userId = (await db.user.create({ data: { businessId: b.id, email: `plan-${run}@example.test`, name: "P", role: "OWNER", status: "ACTIVE" } })).id;
  await ensureChartOfAccounts(propertyId);
  const lease: LeaseInput = { status: "ACTIVE", candidateId: "", landlordName: "L", landlordPhone: "", landlordEmail: "", landlordAddress: "", premises: "", monthlyRent: "72000", securityDeposit: "200000", rentFrequency: "MONTHLY", rentDueDay: "5",
    commencementDate: "2027-01-01", expiryDate: "2029-12-31", lockInMonths: "12", noticePeriodMonths: "3", escalationPct: "7", escalationEveryMonths: "12", escalationClause: "", renewalOptions: "", permittedActivities: "", terminationClauses: "", disasterClauses: "", depositRefundConditions: "", notes: "" };
  await createLease(actor(), propertyId, lease);
  await createFunding(actor(), propertyId, { kind: "LOAN", partnerId: "", label: "Loan", committedAmount: "400000", expectedDate: "", personalNote: "", notes: "", lender: "SBI", annualInterestPct: "10", tenureMonths: "48", firstEmiDate: "" });
  const f = await db.fundingSource.findFirstOrThrow({ where: { propertyId } });
  const bank = await db.account.findFirstOrThrow({ where: { propertyId, code: CODE.BANK } });
  await createReceipt(actor(), propertyId, { fundingSourceId: f.id, date: "2026-11-01", amount: "400000", accountId: bank.id });
});
afterAll(async () => { await db.$disconnect(); });

describe("starting assumptions come from the user's own recorded data", () => {
  it("prefills rent, escalation, loan, opening cash and reserve", async () => {
    const { assumptions: a, prefilled } = await suggestAssumptions(opts());
    expect([a.monthlyRent, a.rentEscalationPct, a.rentEscalationEveryMonths]).toEqual(["72000.00", "7", 12]);
    expect([a.loanPrincipal, a.loanRatePct, a.loanTenureMonths]).toEqual(["400000.00", "10", 48]);
    expect(a.openingCash).toBe("400000.00");
    expect(a.minCashReserve).toBe("50000.00");
    expect(a.startMonth.endsWith("-01")).toBe(true);
    expect(prefilled.join(" ")).toMatch(/lease/);
  });
  it("does not read lease or investment data the user isn't allowed to see", async () => {
    const { assumptions: a, prefilled } = await suggestAssumptions(opts({ canSeeLease: false, canSeeInvestment: false }));
    expect(a.monthlyRent).not.toBe("72000.00");
    expect(a.loanPrincipal).toBe("0");
    expect(a.openingCash).toBe("0");
    expect(prefilled).toEqual(["minimum cash reserve"]);
  });
});

describe("scenarios", () => {
  let baseId: string;
  it("creates a base case, then derives conservative and optimistic cases from it", async () => {
    baseId = (await createScenario(actor(), opts(), { name: "Base", kind: "BASE", notes: "" })).id;
    const lo = await createScenario(actor(), opts(), { name: "Low", kind: "CONSERVATIVE", notes: "", fromScenarioId: baseId });
    const hi = await createScenario(actor(), opts(), { name: "High", kind: "OPTIMISTIC", notes: "", fromScenarioId: baseId });
    const [b, l, h] = await Promise.all([baseId, lo.id, hi.id].map((id) => getScenario(propertyId, id)));
    const end = (x: NonNullable<typeof b>) => summarise(forecast(x.assumptions), x.assumptions).endingCash;
    expect(end(l!).lessThan(end(b!))).toBe(true);
    expect(end(b!).lessThan(end(h!))).toBe(true);
    expect(l!.assumptions.monthlyRent).toBe(b!.assumptions.monthlyRent); // rent is contractual
  });
  it("rejects invalid assumptions and unknown scenarios, without changing the saved copy", async () => {
    const cur = (await getScenario(propertyId, baseId))!;
    const bad = { ...cur.assumptions, steadyOccupancyPct: "150" };
    await expect(saveScenario(actor(), propertyId, baseId, { name: "Base", notes: "", assumptions: bad })).rejects.toThrow();
    await expect(saveScenario(actor(), propertyId, baseId, { name: "Base", notes: "", assumptions: { ...cur.assumptions, oneOffs: [{ month: 99, amount: "1", label: "x" }] } })).rejects.toThrow();
    await expect(saveScenario(actor(), propertyId, "nope", { name: "x", notes: "", assumptions: cur.assumptions })).rejects.toThrow(/not found/i);
    expect((await getScenario(propertyId, baseId))!.assumptions.steadyOccupancyPct).toBe(cur.assumptions.steadyOccupancyPct);
  });
  it("saves valid edits, and writes an audit entry", async () => {
    const cur = (await getScenario(propertyId, baseId))!;
    await saveScenario(actor(), propertyId, baseId, { name: "Base v2", notes: "n", assumptions: { ...cur.assumptions, adr: "3000" } });
    expect((await getScenario(propertyId, baseId))!.scenario.name).toBe("Base v2");
    expect(await db.auditLog.count({ where: { entityType: "Scenario", entityId: baseId, action: "UPDATE" } })).toBe(1);
  });
  it("is scoped to the property, and archiving hides a scenario", async () => {
    const other = await db.property.create({ data: { businessId: (await db.property.findUniqueOrThrow({ where: { id: propertyId } })).businessId, name: `Other ${run}` } });
    expect(await getScenario(other.id, baseId)).toBeNull();
    await expect(archiveScenario(actor(), other.id, baseId)).rejects.toThrow(/not found/i);
    await archiveScenario(actor(), propertyId, baseId);
    expect(await getScenario(propertyId, baseId)).toBeNull();
    expect((await listScenarios(propertyId)).map((s) => s.name)).toEqual(expect.not.arrayContaining(["Base v2"]));
  });
});
