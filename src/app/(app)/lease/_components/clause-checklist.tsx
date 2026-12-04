"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveClausesAction } from "@/modules/lease/actions";

type Status = "NOT_REVIEWED" | "PRESENT" | "ABSENT" | "NEEDS_NEGOTIATION" | "NOT_APPLICABLE";
export interface ClauseRow { clauseKey: string; label: string; hint: string; status: Status; reference: string; notes: string }
const OPTS: { value: Status; label: string }[] = [
  { value: "NOT_REVIEWED", label: "Not reviewed" }, { value: "PRESENT", label: "Present in lease" }, { value: "ABSENT", label: "Absent" },
  { value: "NEEDS_NEGOTIATION", label: "Needs negotiation" }, { value: "NOT_APPLICABLE", label: "Not applicable" },
];

export function ClauseChecklist({ leaseId, rows, readOnly }: { leaseId: string; rows: ClauseRow[]; readOnly?: boolean }) {
  const router = useRouter();
  const [vals, setVals] = useState(rows);
  const [pending, start] = useTransition();
  const set = (i: number, p: Partial<ClauseRow>) => setVals((v) => v.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const count = (s: Status) => vals.filter((v) => v.status === s).length;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{count("PRESENT")} present · {count("ABSENT") + count("NEEDS_NEGOTIATION")} need attention · {count("NOT_REVIEWED")} not yet reviewed</p>
      <ul className="divide-y rounded-lg border bg-card">
        {vals.map((r, i) => (
          <li key={r.clauseKey} className="grid gap-2 p-3 lg:grid-cols-[1.2fr_11rem_8rem_1.2fr] lg:items-center">
            <div><p className="text-sm font-medium">{r.label}</p><p className="text-xs text-muted-foreground">{r.hint}</p></div>
            <select aria-label={`${r.label} status`} disabled={readOnly} value={r.status} onChange={(e) => set(i, { status: e.target.value as Status })}
              className={`h-8 rounded-lg border bg-transparent px-2 text-sm ${r.status === "ABSENT" || r.status === "NEEDS_NEGOTIATION" ? "border-amber-400" : "border-input"}`}>
              {OPTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <Input aria-label={`${r.label} clause reference`} disabled={readOnly} placeholder="Clause no." value={r.reference} maxLength={100} onChange={(e) => set(i, { reference: e.target.value })} />
            <Input aria-label={`${r.label} notes`} disabled={readOnly} placeholder="Notes" value={r.notes} maxLength={1000} onChange={(e) => set(i, { notes: e.target.value })} />
          </li>
        ))}
      </ul>
      {!readOnly && <Button disabled={pending} onClick={() => start(async () => { const r = await saveClausesAction(leaseId, { entries: vals.map(({ clauseKey, status, reference, notes }) => ({ clauseKey, status, reference, notes })) }); if (!r.ok) toast.error(r.message); else { toast.success("Checklist saved"); router.refresh(); } })}>{pending && <Loader2 className="animate-spin" aria-hidden />} Save checklist</Button>}
    </div>
  );
}
