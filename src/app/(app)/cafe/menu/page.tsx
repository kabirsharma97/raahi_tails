import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContext } from "@/lib/context";
import { formatINR } from "@/lib/time/format";
import { listTaxRates } from "@/modules/taxrates/service";
import { listItems } from "@/modules/inventory/service";
import { listMenu } from "@/modules/cafe/service";
import { MenuActiveButton, MenuItemForm, RecipeEditor } from "../_components/menu-forms";

export const metadata: Metadata = { title: "Menu & recipes" };

export default async function MenuPage() {
  const { auth, propertyId } = await pageContext("cafe.view");
  const manage = auth.can("cafe.manage");
  const [menu, items, rates] = await Promise.all([listMenu(propertyId, true), listItems(propertyId), listTaxRates(propertyId, true)]);
  const tone = (p: number) => (p <= 35 ? "good" : p <= 45 ? "warn" : "bad") as "good" | "warn" | "bad";
  return (
    <div className="space-y-8">
      <p className="text-sm text-muted-foreground">Cost is the recipe at today&apos;s average stock cost, before GST. Food-cost % = cost ÷ price before GST.</p>
      <DataTable rows={menu} rowKey={(m) => m.id} empty={<p className="text-sm text-muted-foreground">No menu items yet.</p>} columns={[
        { header: "Item", cell: (m) => (
          <div className={m.active ? "" : "opacity-60"}>
            <p className="font-medium">{m.name} {!m.active && <StatusBadge>Hidden</StatusBadge>}</p><p className="text-xs text-muted-foreground">{m.category}</p>
            {manage && (
              <details className="mt-2"><summary className="cursor-pointer text-xs text-primary">{m.hasRecipe ? "Edit recipe" : "Add recipe"}</summary>
                <div className="mt-2 max-w-lg"><RecipeEditor menuItemId={m.id} ingredients={items.map((i) => ({ id: i.id, label: `${i.name} (${i.unit})` }))} initial={m.recipe.map((r) => ({ itemId: r.itemId, quantity: r.quantity.toString() }))} /></div></details>
            )}
          </div>) },
        { header: "Price", align: "right", cell: (m) => <div>{formatINR(m.price, { decimals: 2 })}<p className="text-xs text-muted-foreground">{m.priceBasis === "INCLUSIVE" ? "incl. GST" : "+ GST"}</p></div> },
        { header: "Net of GST", align: "right", cell: (m) => formatINR(m.net, { decimals: 2 }) },
        { header: "Recipe cost", align: "right", cell: (m) => (m.hasRecipe ? formatINR(m.cost, { decimals: 2 }) : <span className="text-xs text-amber-800">No recipe</span>) },
        { header: "Food cost %", align: "right", cell: (m) => (m.foodCostPct ? <StatusBadge tone={tone(Number(m.foodCostPct))}>{m.foodCostPct.toString()}%</StatusBadge> : "—") },
        { header: "Margin / serving", align: "right", cell: (m) => (m.contribution ? formatINR(m.contribution, { decimals: 2 }) : "—") },
        ...(manage ? [{ header: "", cell: (m: (typeof menu)[number]) => <MenuActiveButton id={m.id} active={m.active} name={m.name} /> }] : []),
      ]} />
      {manage && <Card><CardHeader><CardTitle className="text-base">Add a menu item</CardTitle></CardHeader><CardContent><MenuItemForm taxRates={rates.map((t) => ({ id: t.id, label: `${t.name} — ${t.ratePercent.toFixed()}%` }))} /></CardContent></Card>}
    </div>
  );
}
