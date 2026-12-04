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
import { F, selectCls } from "@/components/forms/simple";
import { itemSchema, wastageSchema, type ItemInput, type WastageInput } from "@/modules/inventory/schema";
import { archiveItemAction, createItemAction, recordCountAction, recordPurchaseAction, recordWastageAction, voidPurchaseAction } from "@/modules/inventory/actions";

export function ItemForm() {
  return (
    <EntityForm<ItemInput> schema={itemSchema} resetOnSuccess submitLabel="Add item" successMessage="Item added" defaults={{ name: "", unit: "kg", category: "", reorderLevel: "" }}
      sections={[{ title: "New stock item", description: "Anything you buy and keep: ingredients, drinks, housekeeping supplies.", fields: [
        { name: "name", label: "Name" }, { name: "unit", label: "Unit", placeholder: "kg, litre, pcs" }, { name: "category", label: "Category", placeholder: "Dairy, Dry goods…" },
        { name: "reorderLevel", label: "Reorder at or below", type: "decimal", hint: "Optional. Shows a low-stock flag." },
      ] }]}
      onSubmit={createItemAction} />
  );
}

export function WastageForm({ items, today }: { items: { id: string; label: string }[]; today: string }) {
  return (
    <EntityForm<WastageInput> schema={wastageSchema} resetOnSuccess submitLabel="Write off stock" successMessage="Wastage recorded" defaults={{ itemId: "", date: today, quantity: "", reason: "" }}
      sections={[{ description: "Spoilage, breakage or giveaways. The stock is written off at its current cost.", fields: [
        { name: "itemId", label: "Item", type: "select", options: [{ value: "", label: "Choose…" }, ...items.map((i) => ({ value: i.id, label: i.label }))] },
        { name: "date", label: "Date", type: "date" }, { name: "quantity", label: "Quantity", type: "decimal" }, { name: "reason", label: "Reason", span: 3 },
      ] }]}
      onSubmit={recordWastageAction} />
  );
}

export function CountForm({ items, today }: { items: { id: string; name: string; unit: string; onHand: string }[]; today: string }) {
  const router = useRouter();
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Count what is physically on the shelf. Leave an item blank to skip it. Differences are booked as stock variance.</p>
      <div className="overflow-x-auto rounded-lg border"><table className="w-full text-sm"><thead className="bg-muted/60 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Item</th><th className="px-3 py-2 text-right">In the books</th><th className="px-3 py-2">Counted</th></tr></thead>
        <tbody className="divide-y">{items.map((i) => (
          <tr key={i.id}><td className="px-3 py-1.5">{i.name}</td><td className="px-3 py-1.5 text-right tabular-nums">{i.onHand} {i.unit}</td>
            <td className="px-3 py-1.5"><Input aria-label={`Counted ${i.name}`} className="w-28" inputMode="decimal" value={counted[i.id] ?? ""} onChange={(e) => setCounted((c) => ({ ...c, [i.id]: e.target.value }))} /></td></tr>
        ))}</tbody></table></div>
      <div className="flex flex-wrap items-end gap-3">
        <F label="Count date"><Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></F>
        <F label="Notes"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></F>
        <Button disabled={pending} onClick={() => start(async () => {
          const r = await recordCountAction({ date, notes, lines: items.map((i) => ({ itemId: i.id, counted: counted[i.id] ?? "" })) });
          if (!r.ok) { toast.error(r.message); return; }
          const d = r.data as { items: number; netValue: string };
          toast.success(`Count saved for ${d.items} item${d.items > 1 ? "s" : ""}. Net variance ₹${d.netValue}`); setCounted({}); router.refresh();
        })}>{pending && <Loader2 className="animate-spin" aria-hidden />} Save count</Button>
      </div>
    </div>
  );
}

interface PLine { itemId: string; quantity: string; amount: string; priceBasis: "EXCLUSIVE" | "INCLUSIVE"; supply: "INTRA_STATE" | "INTER_STATE"; taxRateId: string }
const blank = (): PLine => ({ itemId: "", quantity: "", amount: "", priceBasis: "EXCLUSIVE", supply: "INTRA_STATE", taxRateId: "" });

export function PurchaseForm({ items, taxRates, accounts, today }: { items: { id: string; label: string }[]; taxRates: { id: string; label: string }[]; accounts: { id: string; label: string }[]; today: string }) {
  const router = useRouter();
  const [head, setHead] = useState({ date: today, supplier: "", invoiceNo: "", notes: "", itcEligible: true, paymentAccountId: accounts[0]?.id ?? "" });
  const [lines, setLines] = useState<PLine[]>([blank()]);
  const [pending, start] = useTransition();
  const upd = (i: number, p: Partial<PLine>) => setLines((ls) => ls.map((l, n) => (n === i ? { ...l, ...p } : l)));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Supplier"><Input value={head.supplier} onChange={(e) => setHead({ ...head, supplier: e.target.value })} /></F>
        <F label="Invoice no."><Input value={head.invoiceNo} onChange={(e) => setHead({ ...head, invoiceNo: e.target.value })} /></F>
        <F label="Date"><Input type="date" value={head.date} max={today} onChange={(e) => setHead({ ...head, date: e.target.value })} /></F>
        <F label="Paid from"><select className={selectCls} value={head.paymentAccountId} onChange={(e) => setHead({ ...head, paymentAccountId: e.target.value })}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></F>
        <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" checked={head.itcEligible} onChange={(e) => setHead({ ...head, itcEligible: e.target.checked })} /> GST on this bill is claimable as input credit</label>
      </div>
      <div className="space-y-2">
        {lines.map((l, i) => (
          <div key={i} className="grid items-end gap-2 rounded-lg border p-2 sm:grid-cols-[1.5fr_6rem_7rem_9rem_9rem_auto]">
            <F label="Item"><select className={selectCls} value={l.itemId} onChange={(e) => upd(i, { itemId: e.target.value })}><option value="">Choose…</option>{items.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></F>
            <F label="Quantity"><Input inputMode="decimal" value={l.quantity} onChange={(e) => upd(i, { quantity: e.target.value })} /></F>
            <F label="Line amount (₹)"><Input inputMode="decimal" value={l.amount} onChange={(e) => upd(i, { amount: e.target.value })} /></F>
            <F label="Amount includes GST?"><select className={selectCls} value={l.priceBasis} onChange={(e) => upd(i, { priceBasis: e.target.value as PLine["priceBasis"] })}><option value="EXCLUSIVE">No — GST extra</option><option value="INCLUSIVE">Yes</option></select></F>
            <F label="GST rate"><select className={selectCls} value={l.taxRateId} onChange={(e) => upd(i, { taxRateId: e.target.value })}><option value="">No GST</option>{taxRates.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></F>
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, n) => n !== i))}><X aria-hidden /></Button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, blank()])}><Plus aria-hidden /> Add line</Button>
      </div>
      <Button disabled={pending} onClick={() => start(async () => {
        const r = await recordPurchaseAction({ ...head, lines });
        if (!r.ok) { toast.error(r.fieldErrors ? "Check supplier, items, quantities and amounts." : r.message); return; }
        toast.success("Purchase recorded and stock updated"); setLines([blank()]); setHead({ ...head, supplier: "", invoiceNo: "", notes: "" }); router.refresh();
      })}>{pending && <Loader2 className="animate-spin" aria-hidden />} Record purchase</Button>
    </div>
  );
}

export function ArchiveItemButton({ id, name }: { id: string; name: string }) {
  return <ConfirmButton label="Archive" title={`Archive ${name}?`} description="It leaves the stock list. Only possible when nothing is on hand and no recipe uses it." run={() => archiveItemAction(id)} success="Item archived" />;
}
export function VoidPurchaseButton({ id }: { id: string }) {
  return <VoidButton title="Void this purchase?" description="The stock received is taken back out and the payment and GST entries are reversed." run={(reason) => voidPurchaseAction(id, { reason })} />;
}
