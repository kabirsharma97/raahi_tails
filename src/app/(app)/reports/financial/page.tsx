import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { Notice } from "@/components/shared/notice";
import { pageContext } from "@/lib/context";
import { isYMD } from "@/domain/dates";
import { formatINR, todayInKolkata } from "@/lib/time/format";
import type { PnlLine } from "@/domain/reports/metrics";
import { financialReport } from "@/modules/reports/service";
import { PeriodForm } from "../_period";

export const metadata: Metadata = { title: "Financial report" };

export default async function FinancialReport({ searchParams }: PageProps<"/reports/financial">) {
  const { auth, propertyId } = await pageContext("reports.financial");
  const sp = await searchParams;
  const to = typeof sp.to === "string" && isYMD(sp.to) ? sp.to : todayInKolkata();
  const from = typeof sp.from === "string" && isYMD(sp.from) && sp.from <= to ? sp.from : `${to.slice(0, 8)}01`;
  const r = await financialReport(propertyId, from, to);
  const f = (d: Parameters<typeof formatINR>[0]) => formatINR(d, { decimals: 0 });
  const p = r.pnl;
  const section = (title: string, lines: PnlLine[], total: Parameters<typeof formatINR>[0], bold = false) => (
    <>
      <tr className="bg-muted/40"><th colSpan={2} className="px-3 py-1.5 text-left text-xs uppercase tracking-wide text-muted-foreground">{title}</th></tr>
      {lines.map((l) => <tr key={l.code}><td className="px-3 py-1.5">{l.name}</td><td className="px-3 py-1.5 text-right tabular-nums">{f(l.amount)}</td></tr>)}
      <tr className={bold ? "font-semibold" : "font-medium"}><td className="px-3 py-1.5">Total {title.toLowerCase()}</td><td className="px-3 py-1.5 text-right tabular-nums">{f(total)}</td></tr>
    </>
  );
  return (
    <div className="space-y-8">
      <PeriodForm action="/reports/financial" from={from} to={to} exportKind="pnl" canExport={auth.can("export.data")} />
      {!r.balanced && <Notice tone="warn" title="Books out of balance">Debits and credits differ. Do not rely on these figures.</Notice>}
      <section className="space-y-2"><h2 className="text-lg font-semibold">Profit & loss, {from} to {to}</h2>
        <div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full text-sm"><tbody className="divide-y">
          {section("Revenue", p.revenue, p.totalRevenue)}{section("Cost of sales", p.costOfSales, p.totalCostOfSales)}
          <tr className="font-semibold"><td className="px-3 py-1.5">Gross profit{p.grossMarginPct ? ` (${p.grossMarginPct}% of revenue)` : ""}</td><td className="px-3 py-1.5 text-right tabular-nums">{f(p.grossProfit)}</td></tr>
          {section("Operating costs", p.operating, p.totalOperating)}
          <tr className="font-semibold"><td className="px-3 py-1.5">Operating profit</td><td className="px-3 py-1.5 text-right tabular-nums">{f(p.operatingProfit)}</td></tr>
          {p.other.length > 0 && section("Pre-opening, finance and depreciation", p.other, p.totalOther)}
          <tr className="bg-muted/40 text-base font-semibold"><td className="px-3 py-2">Profit before income tax</td><td className={`px-3 py-2 text-right tabular-nums ${p.netProfit.isNegative() ? "text-red-700" : ""}`}>{f(p.netProfit)}</td></tr>
        </tbody></table></div>
        <p className="text-xs text-muted-foreground">Straight from the ledger. Revenue is recognised at check-out. Income tax is not calculated, and depreciation appears only if it has been posted. This is a management report, not audited accounts.</p></section>
      <section className="space-y-2"><h2 className="text-lg font-semibold">Money in and out</h2>
        <DataTable rows={r.cash} rowKey={(c) => c.code} columns={[{ header: "Account", cell: (c) => c.name }, { header: "Received", align: "right", cell: (c) => f(c.moneyIn) }, { header: "Paid out", align: "right", cell: (c) => f(c.moneyOut) }, { header: `Balance on ${to}`, align: "right", cell: (c) => f(c.closing) }]} />
        <p className="text-sm">Total cash, bank and UPI: <strong className="tabular-nums">{f(r.totalCash)}</strong></p></section>
      <section className="space-y-2"><h2 className="text-lg font-semibold">Position on {to}</h2>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[["Guests owe you", r.snapshot.receivables], ["Guest advances held", r.snapshot.guestAdvances], ["Stock at cost", r.snapshot.inventory], ["Deposits paid (refundable)", r.snapshot.deposits], ["Loans outstanding", r.snapshot.loans], ["GST payable (net)", r.snapshot.gstNet]].map(([l, v]) => <div key={String(l)} className="rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{String(l)}</p><p className="text-base font-semibold tabular-nums">{f(v as never)}</p></div>)}
        </div></section>
    </div>
  );
}
