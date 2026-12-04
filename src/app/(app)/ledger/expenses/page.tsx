import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { pageContextAny } from "@/lib/context";
import { addDays, isYMD } from "@/domain/dates";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";
import { paymentAccounts } from "@/modules/ledger/service";
import { listTaxRates } from "@/modules/taxrates/service";
import { listExpenses } from "@/modules/expenses/service";
import { OPEX_CATEGORIES } from "@/modules/expenses/schema";
import { ExpenseForm, VoidExpenseButton } from "../_components/ledger-forms";

export const metadata: Metadata = { title: "Running costs" };

export default async function ExpensesPage({ searchParams }: PageProps<"/ledger/expenses">) {
  const { auth, propertyId } = await pageContextAny(["ledger.view", "ledger.record"]);
  const sp = await searchParams;
  const to = typeof sp.to === "string" && isYMD(sp.to) ? sp.to : todayInKolkata();
  const from = typeof sp.from === "string" && isYMD(sp.from) ? sp.from : addDays(to, -29);
  const view = auth.can("ledger.view"), record = auth.can("ledger.record"), manage = auth.can("ledger.manage");
  const [rows, rates, accounts] = await Promise.all([view ? listExpenses(propertyId, { from, to }) : Promise.resolve([]), listTaxRates(propertyId, true), record ? paymentAccounts(propertyId) : Promise.resolve([])]);
  const label = Object.fromEntries(OPEX_CATEGORIES.map((c) => [c.value, c.label]));
  const live = rows.filter((r) => !r.voidedAt);
  return (
    <div className="space-y-8">
      {record && <Card><CardHeader><CardTitle className="text-base">Record a running cost</CardTitle></CardHeader><CardContent><ExpenseForm today={todayInKolkata()} taxRates={rates.map((t) => ({ id: t.id, label: `${t.name} — ${t.ratePercent.toFixed()}%` }))} accounts={accounts.map((a) => ({ id: a.id, label: a.name }))} /></CardContent></Card>}
      {view && (
        <section className="space-y-3">
          <form action="/ledger/expenses" className="flex flex-wrap items-end gap-2">
            <label className="text-sm">From <input type="date" name="from" defaultValue={from} className="ml-1 h-8 rounded-lg border border-input bg-transparent px-2 text-sm" /></label>
            <label className="text-sm">To <input type="date" name="to" defaultValue={to} className="ml-1 h-8 rounded-lg border border-input bg-transparent px-2 text-sm" /></label>
            <button className={buttonVariants({ variant: "outline", size: "sm" })}>Apply</button>
            {auth.can("export.data") && <a href={`/api/export/expenses?from=${from}&to=${to}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Export CSV</a>}
          </form>
          <p className="text-sm text-muted-foreground">{live.length} costs · <strong className="text-foreground tabular-nums">{formatINR(live.reduce((s, r) => s + Number(r.gross), 0), { decimals: 0 })}</strong> paid in this period</p>
          <DataTable rows={rows} rowKey={(r) => r.id} empty={<p className="text-sm text-muted-foreground">No running costs in this period.</p>} columns={[
            { header: "Date", cell: (r) => formatDate(r.date) },
            { header: "Cost", cell: (r) => <div><p className={r.voidedAt ? "line-through opacity-60" : "font-medium"}>{r.description}</p><p className="text-xs text-muted-foreground">{label[r.category]}{r.vendor ? ` · ${r.vendor}` : ""}</p></div> },
            { header: "GST", align: "right", cell: (r) => (r.totalTax.isZero() ? "—" : `${formatINR(r.totalTax, { decimals: 2 })}${r.itcEligible ? " (claimed)" : ""}`) },
            { header: "Total", align: "right", cell: (r) => (r.voidedAt ? <StatusBadge tone="bad">Voided</StatusBadge> : formatINR(r.gross, { decimals: 2 })) },
            ...(manage ? [{ header: "", cell: (r: (typeof rows)[number]) => (r.voidedAt ? null : <VoidExpenseButton id={r.id} />) }] : []),
          ]} />
        </section>
      )}
    </div>
  );
}
