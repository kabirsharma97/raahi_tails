import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { pageContext } from "@/lib/context";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";
import { loadInvestment } from "@/modules/investment/service";
import { paymentAccounts } from "@/modules/ledger/service";
import { ArchiveFundingButton, VoidReceiptButton } from "../_components/row-actions";
import { FundingForm, PartnerForm, ReceiptForm } from "../_components/funding-forms";

export const metadata: Metadata = { title: "Funding" };
const KIND = { OWNER_CONTRIBUTION: "Owner", PARTNER_CONTRIBUTION: "Partner", PERSONAL_CAPITAL_ALLOCATION: "Personal capital", LOAN: "Loan", OTHER: "Other" } as const;

export default async function FundingPage() {
  const { auth, propertyId } = await pageContext("investment.view");
  const personal = auth.can("owner.personal");
  const manage = auth.can("investment.manage");
  const { funding, partners } = await loadInvestment(propertyId, { seePersonal: personal });
  const accounts = (await paymentAccounts(propertyId)).map((a) => ({ id: a.id, label: `${a.name} (${a.paymentKind})` }));
  const receipts = funding.flatMap((f) => f.receipts.map((r) => ({ ...r, source: f.label })));

  return (
    <div className="space-y-8">
      <section aria-labelledby="src" className="space-y-3">
        <h2 id="src" className="text-lg font-semibold">Funding sources</h2>
        <DataTable rows={funding} rowKey={(f) => f.id}
          empty={<p className="text-sm text-muted-foreground">No funding sources yet. Add what you and your partners plan to put in, then record each receipt as the money arrives.</p>}
          columns={[
            { header: "Source", cell: (f) => <div><p className="font-medium">{f.label}</p><p className="text-xs text-muted-foreground">{KIND[f.kind]}{f.partner ? ` · ${f.partner.name}` : ""}{f.loan ? ` · ${f.loan.lender}, ${f.loan.annualInterestPct.toFixed()}% for ${f.loan.tenureMonths} mo` : ""}</p>{f.personalNote && <p className="text-xs text-amber-800">Private: {f.personalNote}</p>}</div> },
            { header: "Committed", align: "right", cell: (f) => formatINR(f.committedAmount, { decimals: 0 }) },
            { header: "Received", align: "right", cell: (f) => formatINR(f.received, { decimals: 0 }) },
            { header: "Outstanding", align: "right", cell: (f) => { const o = f.committedAmount.minus(f.received); return o.isZero() ? <StatusBadge tone="good">Fully received</StatusBadge> : o.isNegative() ? <StatusBadge tone="warn">Over by {formatINR(o.abs(), { decimals: 0 })}</StatusBadge> : formatINR(o, { decimals: 0 }); } },
            { header: "EMI (estimate)", align: "right", cell: (f) => (f.emi ? formatINR(f.emi) : "—") },
            ...(manage ? [{ header: "", cell: (f: (typeof funding)[number]) => <ArchiveFundingButton id={f.id} label={f.label} /> }] : []),
          ]} />
      </section>

      <section aria-labelledby="rec" className="space-y-3">
        <h2 id="rec" className="text-lg font-semibold">Money received</h2>
        <DataTable rows={receipts} rowKey={(r) => r.id} empty={<p className="text-sm text-muted-foreground">Nothing received yet.</p>}
          columns={[
            { header: "Date", cell: (r) => formatDate(r.date) }, { header: "Source", cell: (r) => r.source }, { header: "Amount", align: "right", cell: (r) => formatINR(r.amount) },
            ...(manage ? [{ header: "", cell: (r: (typeof receipts)[number]) => <VoidReceiptButton id={r.id} /> }] : []),
          ]} />
      </section>

      {manage && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card><CardHeader><CardTitle className="text-base">Add funding source</CardTitle></CardHeader><CardContent><FundingForm partners={partners} canSeePersonal={personal} /></CardContent></Card>
          <div className="space-y-6">
            <Card><CardHeader><CardTitle className="text-base">Record money received</CardTitle></CardHeader><CardContent><ReceiptForm sources={funding.map((f) => ({ id: f.id, label: f.label }))} accounts={accounts} today={todayInKolkata()} /></CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Partners</CardTitle></CardHeader><CardContent className="space-y-4">
              {partners.length > 0 && <ul className="text-sm">{partners.map((p) => <li key={p.id} className="py-0.5">{p.name}{p.email ? <span className="text-muted-foreground"> · {p.email}</span> : ""}</li>)}</ul>}
              <PartnerForm canSeePersonal={personal} /></CardContent></Card>
          </div>
        </div>
      )}
    </div>
  );
}
