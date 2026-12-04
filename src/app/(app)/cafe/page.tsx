import type { Metadata } from "next";
import { Coffee } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { pageContextAny } from "@/lib/context";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";
import { paymentAccounts } from "@/modules/ledger/service";
import { listMenu, listSales } from "@/modules/cafe/service";
import { SaleForm } from "./_components/sale-form";
import { VoidSaleButton } from "./_components/menu-forms";

export const metadata: Metadata = { title: "Café sales" };

export default async function CafeSalesPage() {
  const { auth, propertyId } = await pageContextAny(["cafe.view", "cafe.record_sales"]);
  const today = todayInKolkata();
  const canSell = auth.can("cafe.record_sales"), canManage = auth.can("cafe.manage");
  const [menu, accounts, sales] = await Promise.all([listMenu(propertyId), paymentAccounts(propertyId), auth.can("cafe.view") || canSell ? listSales(propertyId, { from: today, to: today }) : Promise.resolve([])]);
  const live = sales.filter((s) => !s.voidedAt);
  return (
    <div className="space-y-8">
      {canSell && (menu.length === 0 ? <EmptyState icon={Coffee} title="No menu yet" description={canManage ? "Add menu items first." : "Ask the manager to add the menu."} action={canManage && <Link href="/cafe/menu" className={buttonVariants()}>Set up the menu</Link>} /> : (
        <SaleForm today={today} accounts={accounts.map((a) => ({ id: a.id, label: a.name }))}
          menu={menu.map((m) => ({ id: m.id, name: m.name, category: m.category, price: m.price.toFixed(2), priceBasis: m.priceBasis, rate: (m.taxRate?.ratePercent ?? 0).toString(), treatment: m.taxRate?.treatment ?? "NON_GST" }))} />
      ))}
      <section aria-labelledby="today" className="space-y-3">
        <h2 id="today" className="text-lg font-semibold">Today&apos;s sales {live.length > 0 && <span className="text-sm font-normal text-muted-foreground">· {live.length} bills · {formatINR(live.reduce((s, x) => s + Number(x.gross), 0), { decimals: 0 })}</span>}</h2>
        <DataTable rows={sales} rowKey={(s) => s.id} empty={<p className="text-sm text-muted-foreground">No sales recorded today.</p>} columns={[
          { header: "Bill", cell: (s) => <span className={s.voidedAt ? "line-through opacity-60" : "font-medium"}>{s.code}</span> },
          { header: "Items", cell: (s) => s.lines.map((l) => `${l.quantity}× ${l.name}`).join(", ") },
          { header: "Paid by", cell: (s) => s.paymentMethod.replace("_", " ").toLowerCase() },
          { header: "Amount", align: "right", cell: (s) => (s.voidedAt ? <StatusBadge tone="bad">Voided</StatusBadge> : formatINR(s.gross, { decimals: 2 })) },
          ...(canManage ? [{ header: "", cell: (s: (typeof sales)[number]) => (s.voidedAt ? null : <VoidSaleButton id={s.id} code={s.code} />) }] : []),
        ]} />
        <p className="text-xs text-muted-foreground">Dates shown in India time. {formatDate(today)}</p>
      </section>
    </div>
  );
}
