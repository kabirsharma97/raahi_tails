import type { Metadata } from "next";
import { Boxes } from "lucide-react";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { Notice } from "@/components/shared/notice";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContext } from "@/lib/context";
import { formatINR, todayInKolkata } from "@/lib/time/format";
import { listItems } from "@/modules/inventory/service";
import { ArchiveItemButton, CountForm, ItemForm, WastageForm } from "./_components/inventory-forms";

export const metadata: Metadata = { title: "Stock" };

export default async function StockPage() {
  const { auth, propertyId } = await pageContext("inventory.view");
  const manage = auth.can("inventory.manage");
  const items = await listItems(propertyId);
  const today = todayInKolkata();
  const total = items.reduce((s, i) => s + Number(i.stockValue), 0);
  const low = items.filter((i) => i.low || i.negative);
  return (
    <div className="space-y-8">
      {low.length > 0 && <Notice tone="warn" title="Needs attention">{low.map((i) => `${i.name}${i.negative ? " (below zero — a purchase is missing)" : " (low)"}`).join(" · ")}</Notice>}
      {items.length === 0 ? <EmptyState icon={Boxes} title="No stock items yet" description={manage ? "Add the ingredients and supplies you keep, then record purchases." : "The manager adds stock items here."} /> : (
        <>
          <p className="text-sm text-muted-foreground">Stock value at cost: <strong className="text-foreground tabular-nums">{formatINR(total, { decimals: 0 })}</strong> — matches the Inventory account in the ledger.</p>
          <DataTable rows={items} rowKey={(i) => i.id} columns={[
            { header: "Item", cell: (i) => <div><p className="font-medium">{i.name}</p><p className="text-xs text-muted-foreground">{i.category}</p></div> },
            { header: "On hand", align: "right", cell: (i) => <span className={i.negative ? "text-red-700" : ""}>{i.onHand.toString()} {i.unit}</span> },
            { header: "Avg cost", align: "right", cell: (i) => `${formatINR(i.unitCost, { decimals: 2 })} / ${i.unit}` },
            { header: "Value", align: "right", cell: (i) => formatINR(i.stockValue, { decimals: 2 }) },
            { header: "Status", cell: (i) => (i.negative ? <StatusBadge tone="bad">Below zero</StatusBadge> : i.low ? <StatusBadge tone="warn">Low</StatusBadge> : <StatusBadge tone="good">OK</StatusBadge>) },
            ...(manage ? [{ header: "", cell: (i: (typeof items)[number]) => <ArchiveItemButton id={i.id} name={i.name} /> }] : []),
          ]} />
        </>
      )}
      {manage && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card><CardHeader><CardTitle className="text-base">Add a stock item</CardTitle></CardHeader><CardContent><ItemForm /></CardContent></Card>
          {items.length > 0 && <Card><CardHeader><CardTitle className="text-base">Record wastage</CardTitle></CardHeader><CardContent><WastageForm today={today} items={items.map((i) => ({ id: i.id, label: `${i.name} (${i.unit})` }))} /></CardContent></Card>}
          {items.length > 0 && <Card className="lg:col-span-2"><CardHeader><CardTitle className="text-base">Stock count</CardTitle></CardHeader><CardContent><CountForm today={today} items={items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, onHand: i.onHand.toString() }))} /></CardContent></Card>}
        </div>
      )}
    </div>
  );
}
