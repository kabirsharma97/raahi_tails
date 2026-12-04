"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EntityForm } from "@/components/forms/entity-form";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { VoidButton } from "@/components/shared/void-button";
import { selectCls } from "@/components/forms/simple";
import { menuItemSchema, type MenuItemInput } from "@/modules/cafe/schema";
import { createMenuItemAction, saveRecipeAction, setMenuItemActiveAction, voidSaleAction } from "@/modules/cafe/actions";

export function MenuItemForm({ taxRates }: { taxRates: { id: string; label: string }[] }) {
  return (
    <EntityForm<MenuItemInput> schema={menuItemSchema} resetOnSuccess submitLabel="Add menu item" successMessage="Menu item added"
      defaults={{ name: "", category: "Food", price: "", priceBasis: "INCLUSIVE", taxRateId: "" }}
      sections={[{ title: "New menu item", description: "Prices are what the guest pays. Choose whether GST is already included.", fields: [
        { name: "name", label: "Name" }, { name: "category", label: "Category", placeholder: "Food, Drinks, Snacks…" }, { name: "price", label: "Price (₹)", type: "money" },
        { name: "priceBasis", label: "Price includes GST?", type: "select", options: [{ value: "INCLUSIVE", label: "Yes — GST included" }, { value: "EXCLUSIVE", label: "No — GST added on top" }] },
        { name: "taxRateId", label: "GST rate", type: "select", options: [{ value: "", label: "No GST" }, ...taxRates.map((t) => ({ value: t.id, label: t.label }))], hint: "Set up rates in Settings; use the rate your accountant confirms for this item." },
      ] }]}
      onSubmit={createMenuItemAction} />
  );
}

export function RecipeEditor({ menuItemId, ingredients, initial }: { menuItemId: string; ingredients: { id: string; label: string }[]; initial: { itemId: string; quantity: string }[] }) {
  const router = useRouter();
  const [lines, setLines] = useState(initial.length ? initial : [{ itemId: "", quantity: "" }]);
  const [pending, start] = useTransition();
  const upd = (i: number, p: Partial<(typeof lines)[number]>) => setLines((ls) => ls.map((l, n) => (n === i ? { ...l, ...p } : l)));
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Quantity of each ingredient used for ONE serving, in the item&apos;s own unit (e.g. 0.1 kg).</p>
      {lines.map((l, i) => (
        <div key={i} className="flex gap-2">
          <select aria-label={`Ingredient ${i + 1}`} className={selectCls} value={l.itemId} onChange={(e) => upd(i, { itemId: e.target.value })}><option value="">Choose ingredient…</option>{ingredients.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
          <Input aria-label={`Quantity ${i + 1}`} className="w-28" inputMode="decimal" placeholder="Qty" value={l.quantity} onChange={(e) => upd(i, { quantity: e.target.value })} />
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove ingredient" onClick={() => setLines((ls) => ls.filter((_, n) => n !== i))}><X aria-hidden /></Button>
        </div>
      ))}
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, { itemId: "", quantity: "" }])}><Plus aria-hidden /> Ingredient</Button>
        <Button type="button" size="sm" disabled={pending} onClick={() => start(async () => {
          const r = await saveRecipeAction(menuItemId, { lines: lines.filter((l) => l.itemId || l.quantity) });
          if (!r.ok) toast.error(r.fieldErrors ? "Check each ingredient and quantity." : r.message); else { toast.success("Recipe saved"); router.refresh(); }
        })}>{pending && <Loader2 className="animate-spin" aria-hidden />} Save recipe</Button>
      </div>
    </div>
  );
}

export function MenuActiveButton({ id, active, name }: { id: string; active: boolean; name: string }) {
  return <ConfirmButton label={active ? "Hide" : "Show"} title={`${active ? "Hide" : "Show"} ${name}?`} description={active ? "It disappears from the sale screen. Past sales keep their history." : "It will appear on the sale screen again."} destructive={false} run={() => setMenuItemActiveAction(id, !active)} success="Updated" />;
}

export function VoidSaleButton({ id, code }: { id: string; code: string }) {
  return <VoidButton title={`Void ${code}?`} description="Stock is put back and the income, GST and cost entries are reversed. The sale stays visible as voided." run={(reason) => voidSaleAction(id, { reason })} />;
}
