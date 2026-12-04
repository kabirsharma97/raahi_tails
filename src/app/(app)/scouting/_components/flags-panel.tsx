"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertOctagon, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/status-badge";
import { addFlagAction, setFlagResolvedAction } from "@/modules/scouting/actions";

export interface FlagView { key: string; severity: "CRITICAL" | "WARNING"; title: string; detail: string | null; auto: boolean; resolved?: boolean; id?: string }

export function FlagsPanel({ candidateId, flags, canManage }: { candidateId: string; flags: FlagView[]; canManage: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState<"CRITICAL" | "WARNING">("WARNING");

  const act = (fn: () => Promise<{ ok: boolean; message?: string }>, ok: string) => start(async () => { const r = await fn(); if (!r.ok) toast.error(r.message); else { toast.success(ok); router.refresh(); } });

  return (
    <div className="space-y-3">
      {flags.length === 0 && <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="size-4 text-primary" aria-hidden /> No flags raised. This does not mean the property is sound or legally clear.</p>}
      <ul className="space-y-2">
        {flags.map((f) => (
          <li key={f.key} className={`flex gap-3 rounded-lg border p-3 text-sm ${f.resolved ? "opacity-60" : ""} ${f.severity === "CRITICAL" ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}>
            {f.severity === "CRITICAL" ? <AlertOctagon className="mt-0.5 size-4 shrink-0 text-red-700" aria-label="Critical" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-label="Warning" />}
            <div className="min-w-0 flex-1">
              <p className="font-medium">{f.title} {f.auto ? <StatusBadge tone="info">auto</StatusBadge> : <StatusBadge>yours</StatusBadge>} {f.resolved && <StatusBadge tone="good">resolved</StatusBadge>}</p>
              {f.detail && <p className="text-muted-foreground">{f.detail}</p>}
            </div>
            {!f.auto && canManage && f.id && <Button size="xs" variant="outline" disabled={pending} onClick={() => act(() => setFlagResolvedAction(f.id!, !f.resolved), f.resolved ? "Re-opened" : "Marked resolved")}>{f.resolved ? "Re-open" : "Resolve"}</Button>}
          </li>
        ))}
      </ul>
      {canManage && (
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; act(async () => { const r = await addFlagAction(candidateId, { severity, title, detail: "" }); if (r.ok) setTitle(""); return r; }, "Flag added"); }}>
          <select aria-label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value as "CRITICAL" | "WARNING")} className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm">
            <option value="WARNING">Warning</option><option value="CRITICAL">Critical</option>
          </select>
          <Input aria-label="Flag description" className="min-w-56 flex-1" placeholder="Add your own flag, e.g. 'Road closed 2 months in winter'" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          <Button type="submit" variant="outline" disabled={pending || !title.trim()}>Add flag</Button>
        </form>
      )}
    </div>
  );
}
