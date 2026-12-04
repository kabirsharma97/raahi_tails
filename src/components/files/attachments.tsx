"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { deleteAttachmentAction, uploadAttachmentAction } from "@/modules/files/actions";
import { formatDate } from "@/lib/time/format";

export interface AttachmentRow { id: string; fileName: string; docType: string | null; sizeBytes: number; createdAt: string }

const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Upload + list for any record. `docTypes` (optional) lets the user tag what the file is. */
export function Attachments({ entityType, entityId, rows, docTypes, canManage }: {
  entityType: string; entityId: string; rows: AttachmentRow[]; docTypes?: { type: string; label: string }[]; canManage: boolean;
}) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [del, setDel] = useState<AttachmentRow | null>(null);
  const label = (t: string | null) => docTypes?.find((d) => d.type === t)?.label ?? t ?? "Document";

  function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const r = await uploadAttachmentAction(fd);
      if (!r.ok) return void toast.error(r.message);
      toast.success("File uploaded");
      ref.current?.reset();
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">No files uploaded yet.</p> : (
        <ul className="divide-y rounded-lg border bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <a href={`/api/files/${r.id}`} target="_blank" rel="noopener noreferrer" className="block truncate font-medium text-primary hover:underline">{r.fileName}</a>
                <p className="text-xs text-muted-foreground">{label(r.docType)} · {kb(r.sizeBytes)} · {formatDate(r.createdAt)}</p>
              </div>
              {canManage && <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove ${r.fileName}`} onClick={() => setDel(r)}><Trash2 /></Button>}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <form ref={ref} onSubmit={upload} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="entityType" value={entityType} />
          <input type="hidden" name="entityId" value={entityId} />
          {docTypes && (
            <label className="text-xs">
              <span className="mb-1 block text-muted-foreground">Document type</span>
              <select name="docType" className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm">
                <option value="">Other</option>
                {docTypes.map((d) => <option key={d.type} value={d.type}>{d.label}</option>)}
              </select>
            </label>
          )}
          <label className="text-xs">
            <span className="mb-1 block text-muted-foreground">PDF, JPEG, PNG or WebP · max 10 MB</span>
            <input name="file" type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" className="block w-full max-w-xs text-sm file:mr-2 file:rounded-md file:border-0 file:bg-secondary file:px-2 file:py-1 file:text-sm" />
          </label>
          <Button type="submit" size="sm" disabled={pending}>{pending ? <Loader2 className="animate-spin" aria-hidden /> : <Upload aria-hidden />} Upload</Button>
        </form>
      )}
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title="Remove this file?" description={`"${del?.fileName}" will no longer be listed or downloadable. A record of the removal is kept in the audit log.`} confirmLabel="Remove" destructive
        onConfirm={() => del && start(async () => { const r = await deleteAttachmentAction(del.id); if (!r.ok) toast.error(r.message); else { toast.success("File removed"); router.refresh(); } })} />
    </div>
  );
}
