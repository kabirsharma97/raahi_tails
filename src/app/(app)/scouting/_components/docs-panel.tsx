"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Attachments, type AttachmentRow } from "@/components/files/attachments";
import { setDocNotApplicableAction } from "@/modules/scouting/actions";

export interface DocStatus { type: string; label: string; core: boolean; uploaded: boolean; na: boolean }

export function DocsPanel({ candidateId, docs, files, canManage }: { candidateId: string; docs: DocStatus[]; files: AttachmentRow[]; canManage: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const toggle = (type: string, na: boolean) => start(async () => { const r = await setDocNotApplicableAction(candidateId, type, na); if (!r.ok) toast.error(r.message); else router.refresh(); });
  return (
    <div className="space-y-4">
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {docs.map((d) => (
          <li key={d.type} className="flex items-center gap-2 text-sm">
            {d.uploaded ? <CheckCircle2 className="size-4 text-primary" aria-label="File uploaded" /> : <Circle className={`size-4 ${d.na ? "text-muted-foreground/40" : d.core ? "text-red-600" : "text-amber-600"}`} aria-label={d.na ? "Not applicable" : "Missing"} />}
            <span className={d.na ? "text-muted-foreground line-through" : ""}>{d.label}{d.core && !d.uploaded && !d.na && <span className="ml-1 text-xs text-red-700">(key)</span>}</span>
            {canManage && !d.uploaded && <Button size="xs" variant="ghost" disabled={pending} onClick={() => toggle(d.type, !d.na)}>{d.na ? "Needed" : "N/A"}</Button>}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">A tick means a file was uploaded — not that the document is genuine, current or sufficient. Verify with the issuing authority.</p>
      <Attachments entityType="CandidateProperty" entityId={candidateId} rows={files} canManage={canManage} docTypes={docs.map((d) => ({ type: d.type, label: d.label }))} />
    </div>
  );
}
