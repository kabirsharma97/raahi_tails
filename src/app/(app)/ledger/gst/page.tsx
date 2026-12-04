import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { Notice } from "@/components/shared/notice";
import { buttonVariants } from "@/components/ui/button";
import { pageContext } from "@/lib/context";
import { isYMD } from "@/domain/dates";
import { formatINR, todayInKolkata } from "@/lib/time/format";
import type { GstGroup } from "@/domain/tax/report";
import { gstReport } from "@/modules/gst/service";

export const metadata: Metadata = { title: "GST" };
const SRC: Record<string, string> = { ACCOMMODATION: "Stays", CAFE: "Café", SETUP_EXPENSE: "Setup costs", OPERATING_EXPENSE: "Running costs", STOCK_PURCHASE: "Stock purchases" };

export default async function GstPage({ searchParams }: PageProps<"/ledger/gst">) {
  const { auth, propertyId } = await pageContext("gst.view");
  const sp = await searchParams;
  const to = typeof sp.to === "string" && isYMD(sp.to) ? sp.to : todayInKolkata();
  const from = typeof sp.from === "string" && isYMD(sp.from) ? sp.from : `${to.slice(0, 8)}01`;
  const opening = typeof sp.credit === "string" && /^\d{1,12}(\.\d{1,2})?$/.test(sp.credit) ? sp.credit : "0";
  const { report, ledger } = await gstReport(propertyId, from, to, opening);
  const f = (d: Parameters<typeof formatINR>[0]) => formatINR(d, { decimals: 2 });
  const table = (title: string, rows: GstGroup[], empty: string) => (
    <section className="space-y-2"><h2 className="text-lg font-semibold">{title}</h2>
      <DataTable rows={rows} rowKey={(r) => r.key} empty={<p className="text-sm text-muted-foreground">{empty}</p>} columns={[
        { header: "Category", cell: (r) => r.label }, { header: "Items", align: "right", cell: (r) => r.count },
        { header: "Taxable value", align: "right", cell: (r) => f(r.taxable) }, { header: "CGST", align: "right", cell: (r) => f(r.cgst) },
        { header: "SGST", align: "right", cell: (r) => f(r.sgst) }, { header: "IGST", align: "right", cell: (r) => f(r.igst) }, { header: "Total tax", align: "right", cell: (r) => f(r.totalTax) },
      ]} /></section>
  );
  const net = report.net;
  return (
    <div className="space-y-6">
      <Notice title="A working summary, not a return">These figures come from your own records and the GST rates you configured. They help you prepare; they are not a GST return and not tax advice. Eligibility of input credit is your (and your accountant&apos;s) decision.</Notice>
      <form action="/ledger/gst" className="flex flex-wrap items-end gap-2">
        <label className="text-sm">From <input type="date" name="from" defaultValue={from} className="ml-1 h-8 rounded-lg border border-input bg-transparent px-2 text-sm" /></label>
        <label className="text-sm">To <input type="date" name="to" defaultValue={to} className="ml-1 h-8 rounded-lg border border-input bg-transparent px-2 text-sm" /></label>
        <label className="text-sm">Credit brought forward (₹) <input name="credit" defaultValue={opening === "0" ? "" : opening} inputMode="decimal" className="ml-1 h-8 w-28 rounded-lg border border-input bg-transparent px-2 text-sm" /></label>
        <button className={buttonVariants({ variant: "outline", size: "sm" })}>Apply</button>
        {auth.can("export.data") && <a href={`/api/export/gst?from=${from}&to=${to}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Export CSV</a>}
      </form>
      <div className="grid gap-3 sm:grid-cols-4">
        {[["GST collected (output)", f(report.outputTax)], ["Input credit claimed", f(report.eligibleInputTax)], [net.netPayable.greaterThan(0) ? "Net payable" : "Net credit", f(net.netPayable.greaterThan(0) ? net.netPayable : net.creditCarriedForward)], ["Tax paid, not claimed", f(report.ineligibleInputTax)]].map(([l, v]) => <div key={l} className="rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-semibold tabular-nums">{v}</p></div>)}
      </div>
      {ledger.outputMatches && ledger.inputMatches ? <Notice>Matches the ledger: output {f(ledger.output)} and input credit {f(ledger.input)} agree with the GST accounts for this period.</Notice>
        : <Notice tone="warn" title="Does not match the ledger">Ledger shows output {f(ledger.output)} and input {f(ledger.input)}. A difference usually means an entry was corrected into a different period. Check the transactions before relying on this report.</Notice>}
      {table("Output tax (on sales)", report.output, "No taxable sales in this period.")}
      {table("Input tax credit claimed", report.inputEligible, "No input credit claimed in this period.")}
      {table("Input tax paid but not claimed", report.inputIneligible, "None.")}
      <section className="space-y-2"><h2 className="text-lg font-semibold">By source</h2>
        <DataTable rows={Object.entries(report.bySource)} rowKey={([k]) => k} empty={<p className="text-sm text-muted-foreground">No GST activity.</p>} columns={[
          { header: "Source", cell: ([k]) => SRC[k] ?? k }, { header: "Output tax", align: "right", cell: ([, v]) => f(v.output) }, { header: "Input credit", align: "right", cell: ([, v]) => f(v.input) },
        ]} /></section>
    </div>
  );
}
