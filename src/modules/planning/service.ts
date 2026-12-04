import "server-only";
import type { Scenario } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { addMonths } from "@/domain/dates";
import { dec } from "@/domain/money";
import { SCENARIO_PRESETS, applyAdjustments, defaultAssumptions } from "@/domain/forecast/scenarios";
import { assertValid } from "@/domain/forecast/engine";
import type { Assumptions } from "@/domain/forecast/types";
import { todayInKolkata } from "@/lib/time/format";
import { currentLease } from "@/modules/lease/service";
import { loadInvestment } from "@/modules/investment/service";
import { assumptionsSchema, createScenarioSchema, saveScenarioSchema, type CreateScenarioInput, type SaveScenarioInput } from "./schema";

export interface SuggestOptions { propertyId: string; minCashReserve: string; canSeeLease: boolean; canSeeInvestment: boolean }

/**
 * Starting assumptions: illustrative placeholders overlaid with the user's own recorded data
 * (lease terms, loans, spend, assets) where they're allowed to see it. Nothing here is a benchmark.
 */
export async function suggestAssumptions(o: SuggestOptions): Promise<{ assumptions: Assumptions; prefilled: string[] }> {
  const today = todayInKolkata();
  const start = `${addMonths(today, 1).slice(0, 7)}-01`;
  const a = defaultAssumptions(start);
  const prefilled: string[] = [];
  a.minCashReserve = dec(o.minCashReserve).toFixed(2);
  if (a.minCashReserve !== "0.00") prefilled.push("minimum cash reserve");

  if (o.canSeeLease) {
    const l = await currentLease(o.propertyId);
    if (l) {
      a.monthlyRent = l.monthlyRent.toFixed(2); a.rentEscalationPct = l.escalationPct.toFixed(); a.rentEscalationEveryMonths = l.escalationEveryMonths;
      prefilled.push("rent and escalation from the lease");
    }
  }
  if (o.canSeeInvestment) {
    const inv = await loadInvestment(o.propertyId, { seePersonal: false });
    const spent = inv.summary.actualSpent, planned = inv.summary.totalPlanned;
    if (spent.greaterThan(0) || planned.greaterThan(0)) { a.initialInvestment = (spent.greaterThan(0) ? spent : planned).toFixed(2); prefilled.push(spent.greaterThan(0) ? "initial investment (actual spend)" : "initial investment (planned budget)"); }
    if (inv.summary.unallocatedCash.greaterThan(0)) { a.openingCash = inv.summary.unallocatedCash.toFixed(2); prefilled.push("opening cash (received − spent)"); }
    const loan = inv.funding.find((f) => f.loan);
    if (loan?.loan) { a.loanPrincipal = loan.committedAmount.toFixed(2); a.loanRatePct = loan.loan.annualInterestPct.toFixed(); a.loanTenureMonths = loan.loan.tenureMonths; prefilled.push("loan terms"); }
    const live = inv.assets.filter((x) => !x.monthly.isZero());
    if (live.length) {
      const monthly = live.reduce((s, x) => s.plus(x.monthly), dec(0));
      const base = live.reduce((s, x) => s.plus(x.cost).minus(x.salvageValue), dec(0));
      a.monthlyDepreciation = monthly.toFixed(2); a.depreciationMonths = Math.max(1, base.dividedBy(monthly).round().toNumber());
      prefilled.push("depreciation from fixed assets");
    }
  }
  return { assumptions: a, prefilled };
}

const parse = (s: Scenario): Assumptions => assumptionsSchema.parse(s.assumptions) as Assumptions;

export async function listScenarios(propertyId: string) {
  return db.scenario.findMany({ where: { propertyId, archivedAt: null }, orderBy: [{ kind: "asc" }, { createdAt: "asc" }] });
}
export async function getScenario(propertyId: string, id: string) {
  const s = await db.scenario.findFirst({ where: { id, propertyId, archivedAt: null } });
  return s ? { scenario: s, assumptions: parse(s) } : null;
}

export async function createScenario(actor: { id: string }, o: SuggestOptions, raw: CreateScenarioInput, ip?: string | null) {
  const i = createScenarioSchema.parse(raw);
  let assumptions: Assumptions;
  if (i.fromScenarioId) {
    const src = await getScenario(o.propertyId, i.fromScenarioId);
    if (!src) throw new AppError("Scenario to copy from was not found.");
    assumptions = src.assumptions;
  } else assumptions = (await suggestAssumptions(o)).assumptions;
  // Conservative/optimistic derive from the chosen base using the documented presets.
  if (i.kind === "CONSERVATIVE" || i.kind === "OPTIMISTIC") assumptions = applyAdjustments(assumptions, SCENARIO_PRESETS[i.kind]);
  assertValid(assumptions);
  const s = await db.scenario.create({ data: { propertyId: o.propertyId, name: i.name, kind: i.kind, notes: i.notes || null, assumptions: assumptions as object, createdById: actor.id } });
  await audit(db, { actorId: actor.id, propertyId: o.propertyId, action: "CREATE", entityType: "Scenario", entityId: s.id, after: { name: i.name, kind: i.kind }, ip });
  return s;
}

export async function saveScenario(actor: { id: string }, propertyId: string, id: string, raw: SaveScenarioInput, ip?: string | null) {
  const i = saveScenarioSchema.parse(raw);
  assertValid(i.assumptions as Assumptions);
  const before = await db.scenario.findFirst({ where: { id, propertyId, archivedAt: null } });
  if (!before) throw new AppError("Scenario not found.");
  await db.scenario.update({ where: { id }, data: { name: i.name, notes: i.notes || null, assumptions: i.assumptions as object } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "Scenario", entityId: id, before: { name: before.name }, after: { name: i.name }, ip });
}

export async function archiveScenario(actor: { id: string }, propertyId: string, id: string, ip?: string | null) {
  const s = await db.scenario.findFirst({ where: { id, propertyId, archivedAt: null } });
  if (!s) throw new AppError("Scenario not found.");
  await db.scenario.update({ where: { id }, data: { archivedAt: new Date() } });
  await audit(db, { actorId: actor.id, propertyId, action: "ARCHIVE", entityType: "Scenario", entityId: id, before: { name: s.name }, ip });
}
