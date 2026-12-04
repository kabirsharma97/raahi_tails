"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EntityForm } from "@/components/forms/entity-form";
import { VoidButton } from "@/components/shared/void-button";
import { F, selectCls } from "@/components/forms/simple";
import { OPEX_CATEGORIES, opexSchema, type OpexInput } from "@/modules/expenses/schema";
import { postJournalAction, recordExpenseAction, reverseJournalAction, voidExpenseAction } from "@/modules/expenses/actions";

export function ExpenseForm({ today, taxRates, accounts }: { today: string; taxRates: { id: string; label: string }[]; accounts: { id: string; label: string }[] }) {
  return (
    <EntityForm<OpexInput> schema={opexSchema} resetOnSuccess submitLabel="Record expense" successMessage="Expense recorded"
      defaults={{ date: today, category: "UTILITIES", description: "", vendor: "", reference: "", notes: "", enteredAmount: "", priceBasis: "EXCLUSIVE", supply: "INTRA_STATE", taxRateId: "", itcEligible: false, paymentAccountId: accounts[0]?.id ?? "" }}
      sections={[{ title: "Running cost", description: "Day-to-day spending after opening. Pre-opening setup costs belong under Investment & Setup.", fields: [
        { name: "date", label: "Date", type: "date" },
        { name: "category", label: "Category", type: "select", options: OPEX_CATEGORIES.map((c) => ({ value: c.value, label: c.label })) },
        { name: "description", label: "What was it for?" }, { name: "vendor", label: "Paid to" }, { name: "reference", label: "Bill / reference no." },
        { name: "enteredAmount", label: "Amount on the bill (₹)", type: "money" },
        { name: "priceBasis", label: "Amount includes GST?", type: "select", options: [{ value: "EXCLUSIVE", label: "No — GST extra" }, { value: "INCLUSIVE", label: "Yes — GST included" }] },
        { name: "taxRateId", label: "GST rate on the bill", type: "select", options: [{ value: "", label: "No GST" }, ...taxRates.map((t) => ({ value: t.id, label: t.label }))] },
        { name: "supply", label: "Supplier located", type: "select", options: [{ value: "INTRA_STATE", label: "Same state (CGST + SGST)" }, { value: "INTER_STATE", label: "Other state (IGST)" }] },
        { name: "paymentAccountId", label: "Paid from", type: "select", options: accounts.map((a) => ({ value: a.id, label: a.label })) },
        { name: "itcEligible", label: "Claim the GST as input credit", type: "checkbox", hint: "Only if your accountant confirms you're eligible; otherwise the tax is treated as part of the cost." },
        { name: "notes", label: "Notes", span: 3 },
      ] }]}
      onSubmit={recordExpenseAction} />
  );
}

export function VoidExpenseButton({ id }: { id: string }) {
  return <VoidButton title="Void this expense?" description="A reversing entry is written to the ledger. The original stays visible as voided." run={(reason) => voidExpenseAction(id, { reason })} />;
}
export function ReverseJournalButton({ id }: { id: string }) {
  return <VoidButton label="Reverse" title="Reverse this journal?" description="An opposite entry is posted. The original stays in the ledger." run={(reason) => reverseJournalAction(id, { reason })} />;
}

export function JournalForm({ accounts, today }: { accounts: { id: string; label: string }[]; today: string }) {
  const router = useRouter();
  const [head, setHead] = useState({ date: today, description: "", reason: "" });
  const [lines, setLines] = useState([{ accountId: "", debit: "", credit: "", memo: "" }, { accountId: "", debit: "", credit: "", memo: "" }]);
  const [pending, start] = useTransition();
  const upd = (i: number, p: Partial<(typeof lines)[number]>) => setLines((ls) => ls.map((l, n) => (n === i ? { ...l, ...p } : l)));
  const dr = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0), cr = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Date"><Input type="date" max={today} value={head.date} onChange={(e) => setHead({ ...head, date: e.target.value })} /></F>
        <F label="Description"><Input value={head.description} onChange={(e) => setHead({ ...head, description: e.target.value })} /></F>
        <F label="Why is a manual entry needed?"><Input value={head.reason} onChange={(e) => setHead({ ...head, reason: e.target.value })} /></F>
      </div>
      {lines.map((l, i) => (
        <div key={i} className="grid items-end gap-2 sm:grid-cols-[2fr_7rem_7rem_1.5fr_auto]">
          <F label={`Account ${i + 1}`}><select className={selectCls} value={l.accountId} onChange={(e) => upd(i, { accountId: e.target.value })}><option value="">Choose…</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></F>
          <F label="Debit (₹)"><Input inputMode="decimal" value={l.debit} onChange={(e) => upd(i, { debit: e.target.value })} /></F>
          <F label="Credit (₹)"><Input inputMode="decimal" value={l.credit} onChange={(e) => upd(i, { credit: e.target.value })} /></F>
          <F label="Memo"><Input value={l.memo} onChange={(e) => upd(i, { memo: e.target.value })} /></F>
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove line" disabled={lines.length <= 2} onClick={() => setLines((ls) => ls.filter((_, n) => n !== i))}><X aria-hidden /></Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, { accountId: "", debit: "", credit: "", memo: "" }])}><Plus aria-hidden /> Line</Button>
        <span className={`text-sm tabular-nums ${Math.abs(dr - cr) < 0.005 && dr > 0 ? "text-emerald-700" : "text-amber-800"}`}>Debits ₹{dr.toFixed(2)} · Credits ₹{cr.toFixed(2)}</span>
        <Button disabled={pending} onClick={() => start(async () => {
          const r = await postJournalAction({ ...head, lines });
          if (!r.ok) { toast.error(r.fieldErrors ? "Check every field." : r.message); return; }
          toast.success("Journal posted"); setLines(lines.map(() => ({ accountId: "", debit: "", credit: "", memo: "" }))); setHead({ ...head, description: "", reason: "" }); router.refresh();
        })}>{pending && <Loader2 className="animate-spin" aria-hidden />} Post journal</Button>
      </div>
    </div>
  );
}
