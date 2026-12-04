"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ReasonDialog } from "./reason-dialog";
import type { ActionResult } from "@/lib/actions";

/** Button that voids a record via a reversal, after asking for a reason. */
export function VoidButton({ label = "Void", title, description, run }: { label?: string; title: string; description: string; run: (reason: string) => Promise<ActionResult<unknown>> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <Button size="xs" variant="destructive" onClick={() => setOpen(true)}>{label}</Button>
      <ReasonDialog open={open} onOpenChange={setOpen} title={title} description={description} confirmLabel={label} pending={pending}
        onConfirm={(reason) => start(async () => { const r = await run(reason); if (!r.ok) toast.error(r.message); else { toast.success("Done — a reversal entry was recorded"); setOpen(false); router.refresh(); } })} />
    </>
  );
}
