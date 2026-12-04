"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { F, selectCls } from "@/components/forms/simple";
import { calculateGst } from "@/domain/tax/gst";
import { sum } from "@/domain/money";
import { formatINR } from "@/lib/time/format";
import { recordSaleAction } from "@/modules/cafe/actions";

export interface SaleMenuItem { id: string; name: string; category: string; price: string; priceBasis: "EXCLUSIVE" | "INCLUSIVE"; rate: string; treatment: "TAXABLE" | "EXEMPT" | "NIL_RATED" | "ZERO_RATED" | "NON_GST" }

export function SaleForm({ menu, accounts, today }: { menu: SaleMenuItem[]; accounts: { id: string; label: string }[]; today: string }) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [account, setAccount] = useState(accounts[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const chosen = menu.filter((m) => (qty[m.id] ?? 0) > 0);
  const total = useMemo(() => sum(chosen.map((m) => calculateGst({ amount: Number(m.price) * qty[m.id], ratePercent: m.rate, basis: m.priceBasis, supply: "INTRA_STATE", treatment: m.treatment }).gross)), [chosen, qty]);
  const set = (id: string, n: number) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(999, n)) }));
  const categories = [...new Set(menu.map((m) => m.category))];

  const submit = () => start(async () => {
    const r = await recordSaleAction({ date, paymentAccountId: account, note, lines: chosen.map((m) => ({ menuItemId: m.id, quantity: String(qty[m.id]) })) });
    if (!r.ok) { toast.error(r.message); return; }
    const d = r.data as { code: string; gross: string; negativeStock: boolean; untracked: string[] };
    toast.success(`${d.code} recorded — ${formatINR(d.gross, { decimals: 2 })}`);
    if (d.negativeStock) toast.warning("Some stock went below zero. Record the missing purchases in Inventory.");
    if (d.untracked.length) toast.warning(`No recipe for ${d.untracked.join(", ")}, so ingredient cost wasn't tracked.`);
    setQty({}); setNote(""); router.refresh();
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        {categories.map((c) => (
          <section key={c} aria-label={c}>
            <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{c}</h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {menu.filter((m) => m.category === c).map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg border bg-card p-2">
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{m.name}</p><p className="text-xs text-muted-foreground">{formatINR(m.price, { decimals: 0 })}{m.priceBasis === "INCLUSIVE" ? " incl. GST" : " + GST"}</p></div>
                  <div className="flex items-center gap-1">
                    <Button type="button" size="icon-sm" variant="outline" aria-label={`Remove one ${m.name}`} onClick={() => set(m.id, (qty[m.id] ?? 0) - 1)}><Minus aria-hidden /></Button>
                    <span className="w-7 text-center text-sm tabular-nums" aria-label={`${m.name} quantity`}>{qty[m.id] ?? 0}</span>
                    <Button type="button" size="icon-sm" variant="outline" aria-label={`Add one ${m.name}`} onClick={() => set(m.id, (qty[m.id] ?? 0) + 1)}><Plus aria-hidden /></Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <aside className="h-fit space-y-3 rounded-lg border bg-card p-4 lg:sticky lg:top-4" aria-label="Order">
        <h3 className="font-semibold">Order</h3>
        {chosen.length === 0 ? <p className="text-sm text-muted-foreground">Tap + on an item to start.</p> : (
          <ul className="space-y-1 text-sm">{chosen.map((m) => <li key={m.id} className="flex justify-between"><span>{qty[m.id]} × {m.name}</span></li>)}</ul>
        )}
        <p className="flex justify-between border-t pt-2 font-semibold"><span>Total (incl. GST)</span><span className="tabular-nums" data-testid="sale-total">{formatINR(total, { decimals: 2 })}</span></p>
        <F label="Paid by"><select className={selectCls} value={account} onChange={(e) => setAccount(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></F>
        <F label="Date"><Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></F>
        <F label="Note (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Table 3" /></F>
        <Button className="w-full" disabled={pending || chosen.length === 0} onClick={submit}>{pending && <Loader2 className="animate-spin" aria-hidden />} Record sale</Button>
      </aside>
    </div>
  );
}
