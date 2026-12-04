import type { Assumptions } from "@/domain/forecast/types";

export type Unit = "inr" | "pct" | "int" | "mult";
type NumericKey = Exclude<keyof Assumptions, "startMonth" | "seasonality" | "oneOffs">;
export interface AField { key: NumericKey; label: string; unit: Unit; hint?: string }
export interface AGroup { title: string; description?: string; fields: AField[] }

/** Editor layout. Single source for labels/units so the form and docs stay in step. */
export const ASSUMPTION_GROUPS: AGroup[] = [
  { title: "Demand", description: "Occupancy and pricing. Amounts exclude GST.", fields: [
    { key: "rooms", label: "Sellable rooms", unit: "int", hint: "Count beds as rooms if you sell by the bed." },
    { key: "steadyOccupancyPct", label: "Steady-state occupancy", unit: "pct", hint: "Average once ramped up, before seasonality." },
    { key: "rampMonths", label: "Ramp-up (months)", unit: "int", hint: "Time to reach steady state." },
    { key: "rampStartPct", label: "Month-1 level (% of steady)", unit: "pct" },
    { key: "adr", label: "Average daily rate (ADR)", unit: "inr", hint: "Per occupied room per night, ex-GST." },
    { key: "adrGrowthPct", label: "ADR / café price rise per year", unit: "pct" },
  ] },
  { title: "Other revenue", fields: [
    { key: "cafeSpendPerOccupiedNight", label: "Café spend per occupied night", unit: "inr" },
    { key: "cafeWalkInMonthly", label: "Café walk-in revenue / month", unit: "inr", hint: "At steady state; ramps up with occupancy." },
    { key: "otherRevenueMonthly", label: "Other revenue / month", unit: "inr", hint: "Experiences, rentals, etc." },
    { key: "otaSharePct", label: "Bookings via OTAs", unit: "pct" },
    { key: "otaCommissionPct", label: "OTA commission", unit: "pct" },
  ] },
  { title: "Variable costs", fields: [
    { key: "cafeCogsPct", label: "Café cost of goods", unit: "pct", hint: "Share of café revenue." },
    { key: "variableCostPerOccupiedNight", label: "Cost per occupied night", unit: "inr", hint: "Laundry, toiletries, consumables." },
    { key: "maintenancePctOfRoomRevenue", label: "Maintenance (% of room revenue)", unit: "pct" },
  ] },
  { title: "Fixed costs", fields: [
    { key: "monthlyRent", label: "Monthly rent", unit: "inr" },
    { key: "rentEscalationPct", label: "Rent escalation", unit: "pct" },
    { key: "rentEscalationEveryMonths", label: "Escalate every (months)", unit: "int" },
    { key: "rentFreeMonths", label: "Rent-free months", unit: "int" },
    { key: "staffMonthly", label: "Staff cost / month", unit: "inr" },
    { key: "staffRaisePct", label: "Staff raise per year", unit: "pct" },
    { key: "utilitiesMonthly", label: "Utilities / month", unit: "inr" },
    { key: "marketingMonthly", label: "Marketing / month", unit: "inr" },
    { key: "otherFixedMonthly", label: "Other fixed / month", unit: "inr" },
    { key: "costInflationPct", label: "Cost inflation per year", unit: "pct", hint: "Utilities, marketing, other fixed, per-night costs." },
  ] },
  { title: "Capital and financing", description: "Loan principal is a liability, not an expense; only interest is a cost.", fields: [
    { key: "openingCash", label: "Opening cash", unit: "inr" },
    { key: "minCashReserve", label: "Minimum cash reserve", unit: "inr", hint: "Alerts when cash falls below this." },
    { key: "initialInvestment", label: "Initial investment", unit: "inr", hint: "Used only for payback." },
    { key: "monthlyDepreciation", label: "Depreciation / month (non-cash)", unit: "inr" },
    { key: "depreciationMonths", label: "Depreciation runs for (months)", unit: "int" },
    { key: "loanPrincipal", label: "Loan amount", unit: "inr" },
    { key: "loanRatePct", label: "Loan interest (% a year)", unit: "pct" },
    { key: "loanTenureMonths", label: "Loan tenure (months)", unit: "int" },
    { key: "loanFirstEmiMonth", label: "First EMI in forecast month", unit: "int", hint: "Earlier months are interest-only." },
    { key: "ownerDrawMonthly", label: "Owner/partner draw / month", unit: "inr" },
    { key: "ownerDrawFromMonth", label: "Draws start in month", unit: "int" },
  ] },
];

export const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
