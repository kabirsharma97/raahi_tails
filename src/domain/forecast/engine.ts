/**
 * 36-month forecast engine. Pure and deterministic: same assumptions → same output.
 * Every money line is rounded to paise once, then totals are sums of rounded lines so the
 * statement always adds up exactly. See docs/METRICS.md for the formulas.
 */
import { D, ZERO, dec, round2, sum, type Dec } from "../money";
import { addMonths, daysInMonth } from "../dates";
import { amortisationSchedule } from "../finance/loan";
import type { Assumptions, MonthRow } from "./types";

const pct = (s: string): Dec => dec(s).dividedBy(100);
/** (1 + p%)^steps, with steps = whole elapsed periods. */
const compound = (p: string, steps: number): Dec => pct(p).plus(1).pow(steps);

export function assertValid(a: Assumptions): void {
  const bad = (m: string): never => { throw new Error(`Invalid assumptions: ${m}`); };
  if (!/^\d{4}-\d{2}-01$/.test(a.startMonth)) bad("start month must be the 1st of a month");
  if (!Number.isInteger(a.months) || a.months < 1 || a.months > 120) bad("months must be 1–120");
  if (!Number.isInteger(a.rooms) || a.rooms < 0) bad("rooms must be a whole number");
  if (a.seasonality.length !== 12) bad("seasonality needs 12 values");
  if (dec(a.steadyOccupancyPct).greaterThan(100) || dec(a.steadyOccupancyPct).isNegative()) bad("occupancy must be 0–100");
  if (a.rampMonths < 0 || a.rentEscalationEveryMonths < 1 || a.loanFirstEmiMonth < 1) bad("month counts out of range");
  for (const o of a.oneOffs) if (o.month < 1 || o.month > a.months) bad(`one-off “${o.label}” is outside the forecast`);
}

export function forecast(a: Assumptions): MonthRow[] {
  assertValid(a);
  const loanP = dec(a.loanPrincipal);
  const loanMonthly = loanP.greaterThan(0) && a.loanTenureMonths > 0 ? amortisationSchedule(loanP, a.loanRatePct, a.loanTenureMonths) : [];
  const rate = dec(a.loanRatePct).dividedBy(1200);
  const rows: MonthRow[] = [];
  let cash = dec(a.openingCash);

  for (let k = 0; k < a.months; k++) {
    const index = k + 1;
    const date = addMonths(a.startMonth, k);
    const y = Number(date.slice(0, 4));
    const moy = Number(date.slice(5, 7));
    const year = Math.floor(k / 12);

    // Ramp-up: linear from rampStartPct to 100% of steady state over rampMonths.
    const ramp = k >= a.rampMonths ? D(1) : pct(a.rampStartPct).plus(D(1).minus(pct(a.rampStartPct)).times(k).dividedBy(a.rampMonths));
    const season = dec(a.seasonality[moy - 1]);
    const occRaw = dec(a.steadyOccupancyPct).times(ramp).times(season);
    const occupancyPct = D.min(occRaw, D(100)).toDecimalPlaces(2);
    const nights = D(a.rooms).times(daysInMonth(y, moy)).times(occupancyPct).dividedBy(100).toDecimalPlaces(2);

    const adr = round2(dec(a.adr).times(compound(a.adrGrowthPct, year)));
    const inflate = compound(a.costInflationPct, year);

    const roomRevenue = round2(nights.times(adr));
    const cafeRevenue = round2(nights.times(a.cafeSpendPerOccupiedNight).times(compound(a.adrGrowthPct, year)).plus(dec(a.cafeWalkInMonthly).times(ramp)));
    const otherRevenue = round2(dec(a.otherRevenueMonthly).times(ramp));
    const revenue = roomRevenue.plus(cafeRevenue).plus(otherRevenue);

    const otaCommission = round2(roomRevenue.times(pct(a.otaSharePct)).times(pct(a.otaCommissionPct)));
    const cafeCogs = round2(cafeRevenue.times(pct(a.cafeCogsPct)));
    const variableCosts = round2(nights.times(a.variableCostPerOccupiedNight).times(inflate));
    const maintenance = round2(roomRevenue.times(pct(a.maintenancePctOfRoomRevenue)));
    const grossProfit = revenue.minus(otaCommission).minus(cafeCogs).minus(variableCosts).minus(maintenance);

    const rent = index <= a.rentFreeMonths ? ZERO : round2(dec(a.monthlyRent).times(compound(a.rentEscalationPct, Math.floor(k / a.rentEscalationEveryMonths))));
    const staff = round2(dec(a.staffMonthly).times(compound(a.staffRaisePct, year)));
    const utilities = round2(dec(a.utilitiesMonthly).times(inflate));
    const marketing = round2(dec(a.marketingMonthly).times(inflate));
    const otherFixed = round2(dec(a.otherFixedMonthly).times(inflate));
    const ebitda = grossProfit.minus(rent).minus(staff).minus(utilities).minus(marketing).minus(otherFixed);

    const depreciation = index <= a.depreciationMonths ? round2(a.monthlyDepreciation) : ZERO;

    // Loan: interest-only until the first EMI month, then the standard amortisation schedule.
    let interest = ZERO, principal = ZERO;
    if (loanMonthly.length) {
      if (index < a.loanFirstEmiMonth) interest = round2(loanP.times(rate));
      else { const r = loanMonthly[index - a.loanFirstEmiMonth]; if (r) { interest = r.interest; principal = r.principal; } }
    }
    const ownerDraw = index >= a.ownerDrawFromMonth ? round2(a.ownerDrawMonthly) : ZERO;
    const oneOff = sum(a.oneOffs.filter((o) => o.month === index).map((o) => o.amount));

    const netProfit = ebitda.minus(depreciation).minus(interest);
    const netCashFlow = ebitda.minus(interest).minus(principal).minus(ownerDraw).minus(oneOff);
    const openingCash = cash;
    cash = cash.plus(netCashFlow);

    rows.push({ index, date, occupancyPct, occupiedNights: nights, adr, roomRevenue, cafeRevenue, otherRevenue, revenue, otaCommission, cafeCogs, variableCosts, maintenance, grossProfit,
      rent, staff, utilities, marketing, otherFixed, ebitda, depreciation, interest, netProfit, principal, ownerDraw, oneOff, netCashFlow, openingCash, closingCash: cash });
  }
  return rows;
}
