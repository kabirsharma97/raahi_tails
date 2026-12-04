import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { pageContext } from "@/lib/context";
import { addDays, isYMD } from "@/domain/dates";
import { todayInKolkata } from "@/lib/time/format";
import { consumptionReport } from "@/modules/inventory/service";

export const metadata: Metadata = { title: "Usage & variance" };

export default async function UsagePage({ searchParams }: PageProps<"/inventory/usage">) {
  const { propertyId } = await pageContext("inventory.view");
  const sp = await searchParams;
  const to = typeof sp.to === "string" && isYMD(sp.to) ? sp.to : todayInKolkata();
  const from = typeof sp.from === "string" && isYMD(sp.from) ? sp.from : addDays(to, -29);
  const rows = await consumptionReport(propertyId, from, to);
  const n = (d: { toFixed: (n: number) => string }) => Number(d.toFixed(3)).toString();
  return (
    <div className="space-y-6">
      <form className="flex flex-wrap items-end gap-2" action="/inventory/usage">
        <label className="text-sm">From <input type="date" name="from" defaultValue={from} className="ml-1 h-8 rounded-lg border border-input bg-transparent px-2" /></label>
        <label className="text-sm">To <input type="date" name="to" defaultValue={to} className="ml-1 h-8 rounded-lg border border-input bg-transparent px-2" /></label>
        <button className="h-8 rounded-lg border px-3 text-sm">Apply</button>
      </form>
      <DataTable rows={rows} rowKey={(r) => r.itemId} empty={<p className="text-sm text-muted-foreground">No stock movements in this period.</p>} columns={[
        { header: "Item", cell: (r) => r.name },
        { header: "Bought", align: "right", cell: (r) => `${n(r.purchased)} ${r.unit}` },
        { header: "Used per recipes", align: "right", cell: (r) => n(r.theoretical) },
        { header: "Wastage logged", align: "right", cell: (r) => n(r.wastage) },
        { header: "Count found", align: "right", cell: (r) => n(r.countAdj) },
        { header: "Actual use", align: "right", cell: (r) => n(r.actual) },
        { header: "Unexplained loss", align: "right", cell: (r) => { const v = r.variance.minus(r.wastage); return <span className={v.greaterThan(0) ? "font-medium text-red-700" : ""}>{n(v)}</span>; } },
      ]} />
      <p className="text-xs text-muted-foreground"><strong>Used per recipes</strong> is what your sold dishes should have consumed. <strong>Actual use</strong> adds logged wastage and the shortage (or surplus) your stock counts found. <strong>Unexplained loss</strong> is the shortage a count found that wastage doesn&apos;t explain — over-portioning, theft, or recipes that need updating. It only appears after a stock count.</p>
    </div>
  );
}
