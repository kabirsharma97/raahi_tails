"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveScoresAction } from "@/modules/scouting/actions";

export interface ScoreRow { criterionId: string; label: string; description: string | null; weight: string; score: string; rationale: string }

export function ScoreForm({ candidateId, rows, readOnly }: { candidateId: string; rows: ScoreRow[]; readOnly?: boolean }) {
  const router = useRouter();
  const [vals, setVals] = useState(rows);
  const [pending, start] = useTransition();
  const set = (i: number, patch: Partial<ScoreRow>) => setVals((v) => v.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  function save() {
    start(async () => {
      const r = await saveScoresAction(candidateId, { entries: vals.map((v) => ({ criterionId: v.criterionId, score: v.score, rationale: v.rationale })) });
      if (!r.ok) return void toast.error(r.message);
      toast.success("Scores saved");
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Rate each criterion 0–10 (10 = best; for disaster risk, 10 = lowest risk). Leave blank if not yet assessed — blanks are not counted as zero.</p>
      <ul className="divide-y rounded-lg border bg-card">
        {vals.map((r, i) => (
          <li key={r.criterionId} className="grid gap-2 p-3 sm:grid-cols-[1fr_6rem_1.4fr] sm:items-center">
            <div>
              <p className="text-sm font-medium">{r.label} <span className="text-xs font-normal text-muted-foreground">· weight {Number(r.weight)}</span></p>
              {r.description && <p className="text-xs text-muted-foreground">{r.description}</p>}
            </div>
            <select aria-label={`${r.label} score`} disabled={readOnly} value={r.score} onChange={(e) => set(i, { score: e.target.value })} className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm">
              <option value="">—</option>
              {Array.from({ length: 11 }, (_, n) => <option key={n} value={String(n)}>{n}</option>)}
            </select>
            <Input aria-label={`${r.label} rationale`} disabled={readOnly} placeholder="Why this score? (optional)" value={r.rationale} onChange={(e) => set(i, { rationale: e.target.value })} maxLength={500} />
          </li>
        ))}
      </ul>
      {!readOnly && <Button onClick={save} disabled={pending}>{pending && <Loader2 className="animate-spin" aria-hidden />} Save scores</Button>}
    </div>
  );
}
