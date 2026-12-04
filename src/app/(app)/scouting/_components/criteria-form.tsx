"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addCriterionAction, saveCriteriaAction } from "@/modules/scouting/actions";

export interface CriterionRow { id: string; label: string; weight: string; active: boolean; description: string | null }

export function CriteriaForm({ rows, readOnly }: { rows: CriterionRow[]; readOnly?: boolean }) {
  const router = useRouter();
  const [vals, setVals] = useState(rows);
  const [pending, start] = useTransition();
  const [nl, setNl] = useState({ label: "", weight: "5" });
  const total = vals.filter((v) => v.active).reduce((s, v) => s + (Number(v.weight) || 0), 0);
  const set = (i: number, p: Partial<CriterionRow>) => setVals((v) => v.map((r, j) => (j === i ? { ...r, ...p } : r)));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Weights are relative — scores are normalised by the total, so they need not add up to 100. Active total: <strong>{total}</strong>. Changing weights re-scores every property; no ratings are lost.</p>
      <ul className="divide-y rounded-lg border bg-card">
        {vals.map((r, i) => (
          <li key={r.id} className="grid items-center gap-2 p-3 sm:grid-cols-[1fr_7rem_5rem]">
            <Input aria-label="Criterion name" value={r.label} disabled={readOnly} onChange={(e) => set(i, { label: e.target.value })} maxLength={80} />
            <Input aria-label={`Weight for ${r.label}`} inputMode="decimal" value={r.weight} disabled={readOnly} onChange={(e) => set(i, { weight: e.target.value })} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={r.active} disabled={readOnly} onChange={(e) => set(i, { active: e.target.checked })} /> Active</label>
          </li>
        ))}
      </ul>
      {!readOnly && (
        <>
          <Button disabled={pending} onClick={() => start(async () => { const r = await saveCriteriaAction({ entries: vals.map(({ id, label, weight, active }) => ({ id, label, weight, active })) }); if (!r.ok) toast.error(r.message); else { toast.success("Weights saved"); router.refresh(); } })}>Save weights</Button>
          <form className="flex flex-wrap items-end gap-2 border-t pt-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await addCriterionAction({ label: nl.label, weight: nl.weight, description: "" }); if (!r.ok) toast.error(r.message); else { toast.success("Criterion added"); setNl({ label: "", weight: "5" }); router.refresh(); } }); }}>
            <label className="text-xs"><span className="mb-1 block text-muted-foreground">New criterion</span><Input value={nl.label} onChange={(e) => setNl({ ...nl, label: e.target.value })} placeholder="e.g. Sunlight / views" maxLength={80} className="w-64" /></label>
            <label className="text-xs"><span className="mb-1 block text-muted-foreground">Weight</span><Input value={nl.weight} onChange={(e) => setNl({ ...nl, weight: e.target.value })} className="w-20" inputMode="decimal" /></label>
            <Button type="submit" variant="outline" disabled={pending || !nl.label.trim()}>Add</Button>
          </form>
        </>
      )}
    </div>
  );
}
