import type { Dec } from "../money";
import type { YMD } from "../dates";

/**
 * Forecast assumptions. Every number is a decimal STRING (JSON-safe, no float drift).
 * All amounts are INR and EXCLUDE GST. Percentages are 0–100 unless noted.
 */
export interface OneOff { month: number; amount: string; label: string }

export interface Assumptions {
  /** First day of the first forecast month (must be the 1st). */
  startMonth: YMD;
  months: number;

  // Demand
  rooms: number;                 // sellable rooms (or beds-as-units)
  steadyOccupancyPct: string;    // average occupancy once ramped up, before seasonality
  seasonality: string[];         // 12 multipliers Jan..Dec; 1 = average month
  rampMonths: number;            // months to reach steady state
  rampStartPct: string;          // % of steady occupancy achieved in month 1
  adr: string;                   // average daily rate per occupied room, ex-GST
  adrGrowthPct: string;          // yearly step-up

  // Other revenue
  cafeSpendPerOccupiedNight: string;
  cafeWalkInMonthly: string;     // steady-state walk-in café revenue per month (ramped)
  otherRevenueMonthly: string;   // steady-state, ramped
  otaSharePct: string;           // share of room revenue booked via OTAs
  otaCommissionPct: string;

  // Variable costs
  cafeCogsPct: string;
  variableCostPerOccupiedNight: string;
  maintenancePctOfRoomRevenue: string;

  // Fixed costs
  monthlyRent: string;
  rentEscalationPct: string;
  rentEscalationEveryMonths: number;
  rentFreeMonths: number;
  staffMonthly: string;
  staffRaisePct: string;         // yearly
  utilitiesMonthly: string;
  marketingMonthly: string;
  otherFixedMonthly: string;
  costInflationPct: string;      // yearly, applied to utilities, marketing, other fixed and per-night costs

  // Capital & financing
  openingCash: string;
  minCashReserve: string;
  initialInvestment: string;     // total set-up spend, used for payback only
  monthlyDepreciation: string;   // non-cash
  depreciationMonths: number;
  loanPrincipal: string;
  loanRatePct: string;
  loanTenureMonths: number;
  loanFirstEmiMonth: number;     // 1-based forecast month of the first EMI; earlier months are interest-only
  ownerDrawMonthly: string;
  ownerDrawFromMonth: number;
  oneOffs: OneOff[];             // lump-sum cash outflows (refurb, equipment…)
}

export interface MonthRow {
  index: number;                 // 1-based
  date: YMD;
  occupancyPct: Dec;
  occupiedNights: Dec;
  adr: Dec;
  roomRevenue: Dec;
  cafeRevenue: Dec;
  otherRevenue: Dec;
  revenue: Dec;
  otaCommission: Dec;
  cafeCogs: Dec;
  variableCosts: Dec;
  maintenance: Dec;
  grossProfit: Dec;
  rent: Dec;
  staff: Dec;
  utilities: Dec;
  marketing: Dec;
  otherFixed: Dec;
  ebitda: Dec;
  depreciation: Dec;
  interest: Dec;
  netProfit: Dec;                // EBITDA − depreciation − interest (pre-tax)
  principal: Dec;                // liability repayment, NOT an expense
  ownerDraw: Dec;
  oneOff: Dec;
  netCashFlow: Dec;              // EBITDA − interest − principal − owner draw − one-offs
  openingCash: Dec;
  closingCash: Dec;
}

export interface YearSummary { year: number; revenue: Dec; ebitda: Dec; netProfit: Dec; netCashFlow: Dec; avgOccupancyPct: Dec; closingCash: Dec }

export interface Metrics {
  totalRevenue: Dec;
  avgOccupancyPct: Dec;
  /** First forecast month (1-based) from which net profit is ≥ 0 in every later month; null if never within the horizon. */
  profitBreakEvenMonth: number | null;
  cashBreakEvenMonth: number | null;
  /** First month in which net profit is ≥ 0 (may later dip again, e.g. off-season). */
  firstProfitableMonth: number | null;
  /** Month when cumulative (EBITDA − one-offs) first covers the initial investment; ignores financing. */
  paybackMonth: number | null;
  minCash: Dec;
  minCashMonth: number;
  /** First month closing cash is below zero. */
  cashOutMonth: number | null;
  monthsBelowReserve: number;
  /** Extra capital that would keep cash at or above the reserve throughout: max(0, reserve − min cash). */
  fundingNeeded: Dec;
  endingCash: Dec;
  years: YearSummary[];
}
