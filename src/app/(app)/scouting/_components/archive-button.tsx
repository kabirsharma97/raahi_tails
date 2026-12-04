"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { archiveCandidateAction } from "@/modules/scouting/actions";

export function ArchiveButton({ candidateId, name }: { candidateId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} disabled={pending}><Archive aria-hidden /> Archive</Button>
      <ConfirmDialog open={open} onOpenChange={setOpen} title={`Archive "${name}"?`} description="It will disappear from the candidate list and comparisons. The record, scores and files are kept." confirmLabel="Archive" destructive
        onConfirm={() => start(async () => { const r = await archiveCandidateAction(candidateId); if (!r.ok) toast.error(r.message); else { toast.success("Archived"); router.push("/scouting"); router.refresh(); } })} />
    </>
  );
}
