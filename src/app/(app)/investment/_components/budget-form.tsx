"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveBudgetAction } from "@/modules/investment/actions";
import { formatINR } from "@/lib/time/format";
import { sum } from "@/domain/money";
import type { SetupCategory } from "@prisma/client";

export function BudgetForm({ rows }: { rows: { category: SetupCategory; label: string; planned: string }[] }) {
  const router = useRouter();
  const [vals, setVals] = useState(rows);
  const [pending, start] = useTransition();
  const valid = (v: string) => v === "" || /^\d{1,12}(\.\d{1,2})?$/.test(v);
  const total = sum(vals.map((v) => (valid(v.planned) && v.planned ? v.planned : 0)));
  const bad = vals.some((v) => !valid(v.planned));
  return (
    <div className="space-y-4">
      <ul className="divide-y rounded-lg border bg-card">
        {vals.map((r, i) => (
          <li key={r.category} className="grid items-center gap-2 p-3 sm:grid-cols-[1fr_12rem]">
            <label htmlFor={`b-${r.category}`} className="text-sm">{r.label}</label>
            <div className="relative"><span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>₹</span>
              <Input id={`b-${r.category}`} className="pl-6" inputMode="decimal" value={r.planned} aria-invalid={!valid(r.planned)} placeholder="not budgeted" onChange={(e) => setVals((v) => v.map((x, j) => (j === i ? { ...x, planned: e.target.value } : x)))} /></div>
          </li>
        ))}
      </ul>
      <p className="text-sm">Total planned investment: <strong className="tabular-nums">{formatINR(total)}</strong></p>
      <Button disabled={pending || bad} onClick={() => start(async () => { const r = await saveBudgetAction({ lines: vals.map((v) => ({ category: v.category, plannedAmount: v.planned })) }); if (!r.ok) toast.error(r.message); else { toast.success("Budget saved"); router.refresh(); } })}>
        {pending && <Loader2 className="animate-spin" aria-hidden />} Save budget
      </Button>
    </div>
  );
}
