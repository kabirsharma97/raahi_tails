"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addStarterItemsAction } from "@/modules/compliance/actions";
import type { ActionResult } from "@/lib/actions";

export function StarterButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <Button variant="outline" disabled={pending} onClick={() => start(async () => { const r = await addStarterItemsAction(); if (!r.ok) toast.error(r.message); else { toast.success(`Added ${(r.data as { added: number }).added} items to confirm`); router.refresh(); } })}>Add starter checklist</Button>;
}

/** "Mark done on [date]" for inspections and recurring tasks. */
export function MarkDone({ today, run, label = "Mark done" }: { today: string; run: (doneOn: string) => Promise<ActionResult<unknown>>; label?: string }) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex items-center gap-1">
      <Input type="date" aria-label="Date done" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="h-7 w-36" />
      <Button size="xs" variant="outline" disabled={pending || !date} onClick={() => start(async () => { const r = await run(date); if (!r.ok) toast.error(r.message); else { toast.success("Recorded"); router.refresh(); } })}>{label}</Button>
    </span>
  );
}
