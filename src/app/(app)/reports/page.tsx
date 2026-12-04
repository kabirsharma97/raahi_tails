import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DataTable } from "@/components/shared/data-table";
import { Notice } from "@/components/shared/notice";
import { pageContextAny } from "@/lib/context";
import { addDays, isYMD } from "@/domain/dates";
import { formatINR, todayInKolkata } from "@/lib/time/format";
import { operationalReport } from "@/modules/reports/service";
import { PeriodForm, cell } from "./_period";

export const metadata: Metadata = { title: "Operations report" };

export default async function OperationsReport({ searchParams }: PageProps<"/reports">) {
  const { auth, propertyId } = await pageContextAny(["reports.operational", "reports.financial"]);
  if (!auth.can("reports.operational")) redirect("/reports/financial");
  const sp = await searchParams;
  const to = typeof sp.to === "string" && isYMD(sp.to) ? sp.to : todayInKolkata();
  const from = typeof sp.from === "string" && isYMD(sp.from) && sp.from <= to ? sp.from : addDays(to, -29);
  const r = await operationalReport(propertyId, from, to);
  const m = r.overall, f = (d: Parameters<typeof formatINR>[0]) => formatINR(d, { decimals: 0 });
  return (
    <div className="space-y-6">
      <PeriodForm action="/reports" from={from} to={to} exportKind="operations" canExport={auth.can("export.data")} />
      <div className="grid gap-3 sm:grid-cols-4">
        {[["Occupancy", m.occupancyPct ? `${m.occupancyPct}%` : "—"], ["ADR (avg room rate)", m.adr ? f(m.adr) : "—"], ["RevPAR", m.revPar ? f(m.revPar) : "—"], ["Room revenue (before GST)", f(m.revenue)]].map(([l, v]) => <div key={l} className="rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-semibold tabular-nums">{v}</p></div>)}
      </div>
      {r.unitCount === 0 && <Notice>Add rooms in Accommodation to see occupancy.</Notice>}
      <section className="space-y-2"><h2 className="text-lg font-semibold">By room type</h2>
        <DataTable rows={r.byType} rowKey={(t) => t.id} empty={<p className="text-sm text-muted-foreground">No rooms.</p>} columns={[
          { header: "Type", cell: (t) => t.name }, { header: "Units", align: "right", cell: (t) => t.units }, { header: "Nights sold", align: "right", cell: (t) => t.soldNights }, { header: "Nights available", align: "right", cell: (t) => t.availableNights },
          { header: "Occupancy", align: "right", cell: (t) => cell(t.occupancyPct, "%") }, { header: "ADR", align: "right", cell: (t) => (t.adr ? f(t.adr) : "—") }, { header: "RevPAR", align: "right", cell: (t) => (t.revPar ? f(t.revPar) : "—") }, { header: "Revenue", align: "right", cell: (t) => f(t.revenue) },
        ]} /></section>
      <section className="space-y-2"><h2 className="text-lg font-semibold">By booking source</h2>
        <DataTable rows={r.bySource} rowKey={(s) => s.source} empty={<p className="text-sm text-muted-foreground">No bookings in this period.</p>} columns={[
          { header: "Source", cell: (s) => s.source.replace("_", "-").toLowerCase() }, { header: "Nights", align: "right", cell: (s) => s.nights }, { header: "Revenue", align: "right", cell: (s) => f(s.revenue) },
        ]} /></section>
      <section className="space-y-1"><h2 className="text-lg font-semibold">Café</h2>
        <p className="text-sm">{r.cafe.units} items sold · sales before GST <strong className="tabular-nums">{f(r.cafe.revenue)}</strong> · ingredient cost <strong className="tabular-nums">{f(r.cafe.cost)}</strong></p></section>
      <p className="text-xs text-muted-foreground">Nights are counted from bookings that are confirmed, checked in or checked out (cancellations and no-shows excluded); a unit&apos;s blocked nights are removed from availability. Room revenue is each booking&apos;s price before GST spread over its nights — the ledger recognises that revenue at check-out, so this report and the Profit &amp; Loss can differ for stays that straddle the period. Occupancy uses today&apos;s active units for the whole period.</p>
    </div>
  );
}
