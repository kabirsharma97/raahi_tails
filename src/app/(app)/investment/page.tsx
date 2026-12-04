import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Notice } from "@/components/shared/notice";
import { pageContext } from "@/lib/context";
import { formatINR } from "@/lib/time/format";
import { CATEGORY_LABEL, CLASS_LABEL } from "@/domain/investment/classification";
import { loadInvestment } from "@/modules/investment/service";
import type { Dec } from "@/domain/money";

export const metadata: Metadata = { title: "Investment summary" };

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "bad" }) {
  return (
    <Card><CardHeader className="pb-1"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle></CardHeader>
      <CardContent><p className={`text-xl font-semibold tabular-nums ${tone === "bad" ? "text-red-700" : ""}`}>{value}</p>{sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}</CardContent></Card>
  );
}
const stateTone = { UNBUDGETED: "info", UNDER: "neutral", ON_TRACK: "good", OVER: "bad" } as const;
const stateLabel = { UNBUDGETED: "Not budgeted", UNDER: "Under budget", ON_TRACK: "On track", OVER: "Over budget" } as const;
const KIND_LABEL = { OWNER_CONTRIBUTION: "Owner contribution", PARTNER_CONTRIBUTION: "Partner contributions", PERSONAL_CAPITAL_ALLOCATION: "Personal capital allocation", LOAN: "Loans", OTHER: "Other sources" } as const;

export default async function InvestmentSummary() {
  const { auth, propertyId } = await pageContext("investment.view");
  const { summary: s, partners } = await loadInvestment(propertyId, { seePersonal: auth.can("owner.personal") });
  const inr = (d: Dec) => formatINR(d, { decimals: 0 });
  const over = s.remainingBudget.isNegative();
  const gap = s.fundingGap;
  const partnerName = (id: string) => partners.find((p) => p.id === id)?.name ?? "Partner";

  return (
    <div className="space-y-8">
      <section aria-labelledby="budget" className="space-y-3">
        <h2 id="budget" className="text-lg font-semibold">Setup budget</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Total planned investment" value={inr(s.totalPlanned)} sub="Your budget (an estimate)" />
          <Stat label="Actual money spent" value={inr(s.actualSpent)} sub="Cash paid incl. GST, voids excluded" />
          <Stat label={over ? "Over budget by" : "Remaining budget"} value={inr(s.remainingBudget.abs())} tone={over ? "bad" : undefined} />
          <Stat label="Budget used" value={s.budgetUsedPct ? `${s.budgetUsedPct.toFixed(1)}%` : "—"} />
        </div>
      </section>

      <section aria-labelledby="capital" className="space-y-3">
        <h2 id="capital" className="text-lg font-semibold">Capital</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Capital committed" value={inr(s.committed)} sub={`Equity ${inr(s.equityCommitted)} · Debt ${inr(s.debtCommitted)}`} />
          <Stat label="Capital received" value={inr(s.received)} sub="Recorded in the ledger" />
          <Stat label="Available capital" value={inr(s.availableCapital)} sub="Committed − spent" tone={s.availableCapital.isNegative() ? "bad" : undefined} />
          <Stat label="Unallocated cash" value={inr(s.unallocatedCash)} sub="Received − spent" tone={s.unallocatedCash.isNegative() ? "bad" : undefined} />
          <Stat label={gap.isPositive() ? "Funding shortfall" : "Funding surplus"} value={inr(gap.abs())} sub="Planned − committed" tone={gap.isPositive() ? "bad" : undefined} />
        </div>
        {s.spentExceedsReceived && <Notice tone="warn" title="Spending exceeds the money recorded as received">Record the missing funding receipts (Funding tab) so that cash and capital reconcile.</Notice>}
        {gap.isPositive() && <Notice tone="warn" title="Commitments don't cover the plan">You need {inr(gap)} more committed capital to fund the planned investment.</Notice>}
      </section>

      <section aria-labelledby="var" className="space-y-3">
        <h2 id="var" className="text-lg font-semibold">Budget vs actual by category</h2>
        <DataTable rows={[...s.byCategory].sort((a, b) => b.planned.comparedTo(a.planned))} rowKey={(r) => r.category}
          empty={<p className="text-sm text-muted-foreground">Set a budget and record expenses to see the comparison.</p>}
          columns={[
            { header: "Category", cell: (r) => CATEGORY_LABEL[r.category] },
            { header: "Planned", align: "right", cell: (r) => inr(r.planned) },
            { header: "Actual", align: "right", cell: (r) => inr(r.actual) },
            { header: "Variance", align: "right", cell: (r) => <span className={r.variance.isNegative() ? "text-red-700" : ""}>{r.variance.isNegative() ? "−" : ""}{inr(r.variance.abs())}</span> },
            { header: "Variance %", align: "right", cell: (r) => (r.variancePct ? `${r.variancePct.toFixed(0)}%` : "—") },
            { header: "Status", cell: (r) => <StatusBadge tone={stateTone[r.state]}>{stateLabel[r.state]}</StatusBadge> },
          ]} />
        <p className="text-xs text-muted-foreground">Variance = planned − actual. Negative means overspent.</p>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="class" className="space-y-3">
          <h2 id="class" className="text-lg font-semibold">What the money became</h2>
          <DataTable rows={Object.entries(s.byClass)} rowKey={([k]) => k}
            columns={[{ header: "Accounting treatment", cell: ([k]) => CLASS_LABEL[k as keyof typeof CLASS_LABEL] }, { header: "Spent", align: "right", cell: ([, v]) => inr(v) }]} />
          <p className="text-xs text-muted-foreground">Recoverable GST input credit (as you flagged): <strong>{inr(s.recoverableGstInput)}</strong>, included in spend above.</p>
        </section>
        <section aria-labelledby="funding" className="space-y-3">
          <h2 id="funding" className="text-lg font-semibold">Capital by source</h2>
          <DataTable rows={Object.entries(s.committedByKind).filter(([k, v]) => !v.isZero() || k === "OWNER_CONTRIBUTION")} rowKey={([k]) => k}
            columns={[{ header: "Source", cell: ([k]) => KIND_LABEL[k as keyof typeof KIND_LABEL] }, { header: "Committed", align: "right", cell: ([, v]) => inr(v) }]} />
          {s.byPartner.length > 0 && (
            <DataTable rows={s.byPartner} rowKey={(r) => r.partnerId}
              columns={[{ header: "Partner", cell: (r) => partnerName(r.partnerId) }, { header: "Committed", align: "right", cell: (r) => inr(r.committed) }, { header: "Received", align: "right", cell: (r) => inr(r.received) }, { header: "Outstanding", align: "right", cell: (r) => inr(r.committed.minus(r.received)) }]} />
          )}
        </section>
      </div>

      <Notice title="How to read this">
        Refundable deposits and advance rent are <strong>assets</strong>, not expenses. Furniture and equipment are capitalised and depreciated. Loan principal is a liability (only interest is a cost). Partner capital is equity, never revenue.
        Defaults can be overridden per expense — confirm treatment with your accountant. All figures here are your own entries and plans, not audited results.
      </Notice>
    </div>
  );
}
