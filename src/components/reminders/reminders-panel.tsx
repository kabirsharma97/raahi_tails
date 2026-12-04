"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BellRing, CalendarClock, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDate } from "@/lib/time/format";
import { resolveReminderAction } from "@/modules/reminders/actions";

export interface ReminderRow { id: string; title: string; dueDate: string; overdue: boolean; type: string }

export function RemindersPanel({ rows, canResolve, emptyText = "Nothing needs your attention right now." }: { rows: ReminderRow[]; canResolve: boolean; emptyText?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = (id: string, s: "DONE" | "DISMISSED") => start(async () => { const r = await resolveReminderAction(id, s); if (!r.ok) toast.error(r.message); else { toast.success(s === "DONE" ? "Marked done" : "Dismissed"); router.refresh(); } });

  if (rows.length === 0) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarClock className="size-4" aria-hidden /> {emptyText}</p>;
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
          <BellRing className={`size-4 shrink-0 ${r.overdue ? "text-red-600" : "text-amber-600"}`} aria-hidden />
          <div className="min-w-0 flex-1"><p className="truncate">{r.title}</p><p className="text-xs text-muted-foreground">Due {formatDate(r.dueDate)} {r.overdue && <StatusBadge tone="bad">overdue</StatusBadge>}</p></div>
          {canResolve && (
            <div className="flex gap-1">
              <Button size="icon-sm" variant="outline" disabled={pending} aria-label={`Mark done: ${r.title}`} onClick={() => act(r.id, "DONE")}><Check /></Button>
              <Button size="icon-sm" variant="ghost" disabled={pending} aria-label={`Dismiss: ${r.title}`} onClick={() => act(r.id, "DISMISSED")}><X /></Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
