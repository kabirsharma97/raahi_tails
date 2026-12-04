import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContext } from "@/lib/context";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";
import { paymentAccounts } from "@/modules/ledger/service";
import { listTaxRates } from "@/modules/taxrates/service";
import { listItems, listPurchases } from "@/modules/inventory/service";
import { PurchaseForm, VoidPurchaseButton } from "../_components/inventory-forms";

export const metadata: Metadata = { title: "Stock purchases" };

export default async function PurchasesPage() {
  const { auth, propertyId } = await pageContext("inventory.view");
  const manage = auth.can("inventory.manage"), seeMoney = auth.can("ledger.view");
  const [items, purchases, rates, accounts] = await Promise.all([listItems(propertyId), listPurchases(propertyId), listTaxRates(propertyId, true), manage ? paymentAccounts(propertyId) : Promise.resolve([])]);
  return (
    <div className="space-y-8">
      {manage && items.length > 0 && (
        <Card><CardHeader><CardTitle className="text-base">Record a purchase</CardTitle></CardHeader><CardContent>
          <PurchaseForm today={todayInKolkata()} items={items.map((i) => ({ id: i.id, label: `${i.name} (${i.unit})` }))} taxRates={rates.map((t) => ({ id: t.id, label: `${t.name} — ${t.ratePercent.toFixed()}%` }))} accounts={accounts.map((a) => ({ id: a.id, label: a.name }))} />
        </CardContent></Card>
      )}
      <section className="space-y-3"><h2 className="text-lg font-semibold">Recent purchases</h2>
        <DataTable rows={purchases} rowKey={(p) => p.id} empty={<p className="text-sm text-muted-foreground">No purchases recorded.</p>} columns={[
          { header: "Date", cell: (p) => formatDate(p.date) },
          { header: "Supplier", cell: (p) => <div><p className={p.voidedAt ? "line-through opacity-60" : "font-medium"}>{p.supplier}</p>{p.invoiceNo && <p className="text-xs text-muted-foreground">#{p.invoiceNo}</p>}</div> },
          { header: "Items", cell: (p) => p.lines.map((l) => `${l.quantity.toString()} ${l.item.unit} ${l.item.name}`).join(", ") },
          ...(seeMoney ? [{ header: "Total", align: "right" as const, cell: (p: (typeof purchases)[number]) => (p.voidedAt ? <StatusBadge tone="bad">Voided</StatusBadge> : formatINR(p.gross, { decimals: 2 })) }] : []),
          ...(manage ? [{ header: "", cell: (p: (typeof purchases)[number]) => (p.voidedAt ? null : <VoidPurchaseButton id={p.id} />) }] : []),
        ]} />
      </section>
    </div>
  );
}
