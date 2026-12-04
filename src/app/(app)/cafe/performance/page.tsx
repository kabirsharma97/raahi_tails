import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { Notice } from "@/components/shared/notice";
import { StatusBadge, type Tone } from "@/components/shared/status-badge";
import { pageContext } from "@/lib/context";
import { isYMD, addDays } from "@/domain/dates";
import { formatINR, todayInKolkata } from "@/lib/time/format";
import { menuPerformance } from "@/modules/cafe/service";

export const metadata: Metadata = { title: "Menu performance" };
const KLASS: Record<string, { label: string; tone: Tone; hint: string }> = {
  STAR: { label: "Star", tone: "good", hint: "Popular and profitable — protect it." },
  PLOWHORSE: { label: "Plowhorse", tone: "warn", hint: "Popular, thin margin — try a small price rise or a cheaper recipe." },
  PUZZLE: { label: "Puzzle", tone: "info", hint: "Profitable but slow — promote it or reposition it." },
  DOG: { label: "Dog", tone: "bad", hint: "Neither popular nor profitable — consider dropping or reworking." },
};

export default async function PerformancePage({ searchParams }: PageProps<"/cafe/performance">) {
  const { propertyId } = await pageContext("cafe.view");
  const sp = await searchParams;
  const today = todayInKolkata();
  const to = typeof sp.to === "string" && isYMD(sp.to) ? sp.to : today;
  const from = typeof sp.from === "string" && isYMD(sp.from) ? sp.from : addDays(to, -29);
  const p = await menuPerformance(propertyId, from, to);
  return (
    <div className="space-y-6">
      <form className="flex flex-wrap items-end gap-2" action="/cafe/performance">
        <label className="text-sm">From <input type="date" name="from" defaultValue={from} className="ml-1 h-8 rounded-lg border border-input bg-transparent px-2" /></label>
        <label className="text-sm">To <input type="date" name="to" defaultValue={to} className="ml-1 h-8 rounded-lg border border-input bg-transparent px-2" /></label>
        <button className="h-8 rounded-lg border px-3 text-sm">Apply</button>
      </form>
      <div className="grid gap-3 sm:grid-cols-3">
        {[["Units sold", String(p.totals.units)], ["Sales before GST", formatINR(p.totals.revenue, { decimals: 0 })], ["Ingredient cost", formatINR(p.totals.cost, { decimals: 0 })]].map(([l, v]) => <div key={l} className="rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-semibold tabular-nums">{v}</p></div>)}
      </div>
      {!p.engineering && p.rows.length > 0 && <Notice>Menu classes need at least two different items sold in the period.</Notice>}
      <DataTable rows={p.rows} rowKey={(r) => r.id} empty={<p className="text-sm text-muted-foreground">No sales in this period.</p>} columns={[
        { header: "Item", cell: (r) => r.name },
        { header: "Units", align: "right", cell: (r) => r.units },
        { header: "Sales (before GST)", align: "right", cell: (r) => formatINR(r.revenue, { decimals: 0 }) },
        { header: "Ingredient cost", align: "right", cell: (r) => formatINR(r.cost, { decimals: 0 }) },
        { header: "Food cost %", align: "right", cell: (r) => (r.foodCostPct ? `${r.foodCostPct.toString()}%` : "—") },
        { header: "Margin", align: "right", cell: (r) => formatINR(r.contribution, { decimals: 0 }) },
        { header: "Class", cell: (r) => (r.klass ? <span title={KLASS[r.klass].hint}><StatusBadge tone={KLASS[r.klass].tone}>{KLASS[r.klass].label}</StatusBadge></span> : "—") },
      ]} />
      <p className="text-xs text-muted-foreground">Classes use the Kasavana–Smith method: an item is &quot;popular&quot; if it sells at least 70% of an even share of units, and &quot;profitable&quot; if its margin per serving is at least the sales-weighted average. Cost counts only items with recipes; voided sales are excluded.</p>
    </div>
  );
}
