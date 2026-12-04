import { z } from "@/lib/zod";
import { isYMD } from "@/domain/dates";

const money = z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, "Amount in ₹, e.g. 25000");
const pct = z.string().trim().refine((v) => /^\d{1,3}(\.\d{1,3})?$/.test(v) && Number(v) <= 100, "0 to 100");
const mult = z.string().trim().refine((v) => /^\d(\.\d{1,2})?$/.test(v) && Number(v) <= 5, "0 to 5, e.g. 1.2");
const int = (min: number, max: number) => z.number().int().min(min).max(max);

/** Server-side validation of a full assumption set (also re-checked by the engine). */
export const assumptionsSchema = z.object({
  startMonth: z.string().refine((v) => isYMD(v) && v.endsWith("-01"), "Must be the 1st of a month"),
  months: int(1, 60),
  rooms: int(0, 500), steadyOccupancyPct: pct, seasonality: z.array(mult).length(12), rampMonths: int(0, 36), rampStartPct: pct, adr: money, adrGrowthPct: pct,
  cafeSpendPerOccupiedNight: money, cafeWalkInMonthly: money, otherRevenueMonthly: money, otaSharePct: pct, otaCommissionPct: pct,
  cafeCogsPct: pct, variableCostPerOccupiedNight: money, maintenancePctOfRoomRevenue: pct,
  monthlyRent: money, rentEscalationPct: pct, rentEscalationEveryMonths: int(1, 60), rentFreeMonths: int(0, 60),
  staffMonthly: money, staffRaisePct: pct, utilitiesMonthly: money, marketingMonthly: money, otherFixedMonthly: money, costInflationPct: pct,
  openingCash: money, minCashReserve: money, initialInvestment: money, monthlyDepreciation: money, depreciationMonths: int(0, 600),
  loanPrincipal: money, loanRatePct: pct, loanTenureMonths: int(0, 360), loanFirstEmiMonth: int(1, 60), ownerDrawMonthly: money, ownerDrawFromMonth: int(1, 60),
  oneOffs: z.array(z.object({ month: int(1, 60), amount: money, label: z.string().trim().min(1, "Label required").max(80) })).max(20),
}).superRefine((v, ctx) => {
  for (const [i, o] of v.oneOffs.entries()) if (o.month > v.months) ctx.addIssue({ code: "custom", path: ["oneOffs", i, "month"], message: "Outside the forecast period" });
  if (v.loanPrincipal !== "0" && Number(v.loanPrincipal) > 0 && v.loanTenureMonths < 1) ctx.addIssue({ code: "custom", path: ["loanTenureMonths"], message: "A loan needs a tenure" });
});

export const scenarioMetaSchema = z.object({ name: z.string().trim().min(1, "Required").max(80), notes: z.string().trim().max(1000).optional() });
export const createScenarioSchema = scenarioMetaSchema.extend({ kind: z.enum(["BASE", "CONSERVATIVE", "OPTIMISTIC", "CUSTOM"]), fromScenarioId: z.string().optional() });
export const saveScenarioSchema = scenarioMetaSchema.extend({ assumptions: assumptionsSchema });
export type CreateScenarioInput = z.infer<typeof createScenarioSchema>;
export type SaveScenarioInput = z.infer<typeof saveScenarioSchema>;
