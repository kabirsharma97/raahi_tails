/**
 * Investment & setup summary. All amounts are CASH PAID (GST-inclusive) so they reconcile with money
 * leaving the business accounts. See docs/METRICS.md for each definition.
 */
import { D, dec, safeDiv, sum, type Dec, type DecimalInput } from "../money";
import type { AccountingClass, FundingKind, SetupCategory } from "@prisma/client";

export interface BudgetIn { category: SetupCategory; planned: DecimalInput }
export interface ExpenseIn { category: SetupCategory; accountingClass: AccountingClass; gross: DecimalInput; totalTax: DecimalInput; itcEligible: boolean }
export interface FundingIn { id: string; kind: FundingKind; partnerId: string | null; label: string; committed: DecimalInput; received: DecimalInput }

export interface CategoryRow { category: SetupCategory; planned: Dec; actual: Dec; variance: Dec; variancePct: Dec | null; state: "UNBUDGETED" | "UNDER" | "ON_TRACK" | "OVER" }

export interface InvestmentSummary {
  totalPlanned: Dec;
  actualSpent: Dec;
  remainingBudget: Dec; // planned − actual (negative = overrun)
  budgetUsedPct: Dec | null;
  byCategory: CategoryRow[];
  byClass: Record<AccountingClass, Dec>;
  recoverableGstInput: Dec;
  committed: Dec;
  received: Dec;
  committedByKind: Record<FundingKind, Dec>;
  byPartner: { partnerId: string; committed: Dec; received: Dec }[];
  equityCommitted: Dec;
  debtCommitted: Dec;
  fundingGap: Dec; // planned − committed; > 0 = shortfall
  availableCapital: Dec; // committed − actual spent
  unallocatedCash: Dec; // received − actual spent
  spentExceedsReceived: boolean;
}

const KINDS: FundingKind[] = ["OWNER_CONTRIBUTION", "PARTNER_CONTRIBUTION", "PERSONAL_CAPITAL_ALLOCATION", "LOAN", "OTHER"];
const CLASSES: AccountingClass[] = ["DEPOSIT_ASSET", "PREPAID_ASSET", "FIXED_ASSET", "INVENTORY_ASSET", "EXPENSE"];
/** Within this % of budget a category is "on track"; beyond planned it is OVER. */
const ON_TRACK_BAND = 5;

export function summariseInvestment(budget: BudgetIn[], expenses: ExpenseIn[], funding: FundingIn[]): InvestmentSummary {
  const planned = new Map<SetupCategory, Dec>();
  for (const b of budget) planned.set(b.category, (planned.get(b.category) ?? new D(0)).plus(dec(b.planned)));
  const actual = new Map<SetupCategory, Dec>();
  for (const e of expenses) actual.set(e.category, (actual.get(e.category) ?? new D(0)).plus(dec(e.gross)));

  const cats = new Set<SetupCategory>([...planned.keys(), ...actual.keys()]);
  const byCategory: CategoryRow[] = [...cats].map((category) => {
    const p = planned.get(category) ?? new D(0);
    const a = actual.get(category) ?? new D(0);
    const variance = p.minus(a);
    const pct = safeDiv(variance.times(100), p);
    let state: CategoryRow["state"];
    if (!planned.has(category)) state = "UNBUDGETED";
    else if (a.greaterThan(p)) state = "OVER";
    else if (pct !== null && pct.lessThanOrEqualTo(ON_TRACK_BAND) && a.greaterThan(0)) state = "ON_TRACK";
    else state = "UNDER";
    return { category, planned: p, actual: a, variance, variancePct: pct, state };
  });

  const totalPlanned = sum([...planned.values()]);
  const actualSpent = sum([...actual.values()]);

  const byClass = Object.fromEntries(CLASSES.map((c) => [c, sum(expenses.filter((e) => e.accountingClass === c).map((e) => e.gross))])) as Record<AccountingClass, Dec>;
  const committedByKind = Object.fromEntries(KINDS.map((k) => [k, sum(funding.filter((f) => f.kind === k).map((f) => f.committed))])) as Record<FundingKind, Dec>;
  const committed = sum(funding.map((f) => f.committed));
  const received = sum(funding.map((f) => f.received));

  const partnerIds = [...new Set(funding.filter((f) => f.partnerId).map((f) => f.partnerId!))];
  const byPartner = partnerIds.map((partnerId) => {
    const fs = funding.filter((f) => f.partnerId === partnerId);
    return { partnerId, committed: sum(fs.map((f) => f.committed)), received: sum(fs.map((f) => f.received)) };
  });

  const debtCommitted = committedByKind.LOAN;
  return {
    totalPlanned,
    actualSpent,
    remainingBudget: totalPlanned.minus(actualSpent),
    budgetUsedPct: safeDiv(actualSpent.times(100), totalPlanned),
    byCategory,
    byClass,
    recoverableGstInput: sum(expenses.filter((e) => e.itcEligible).map((e) => e.totalTax)),
    committed,
    received,
    committedByKind,
    byPartner,
    equityCommitted: committed.minus(debtCommitted).minus(committedByKind.OTHER),
    debtCommitted,
    fundingGap: totalPlanned.minus(committed),
    availableCapital: committed.minus(actualSpent),
    unallocatedCash: received.minus(actualSpent),
    spentExceedsReceived: actualSpent.greaterThan(received),
  };
}
