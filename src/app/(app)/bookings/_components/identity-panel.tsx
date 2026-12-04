"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntityForm } from "@/components/forms/entity-form";
import { identitySchema, type IdentityInput } from "@/modules/bookings/schema";
import { revealIdentityAction, setIdentityAction } from "@/modules/bookings/actions";

export function IdentityPanel({ guestId, hasId, idType, last4, canManage, canReveal }: { guestId: string; hasId: boolean; idType: string; last4: string; canManage: boolean; canReveal: boolean }) {
  const router = useRouter();
  const [shown, setShown] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3 text-sm">
      <p className="flex items-center gap-2"><ShieldCheck className="size-4 text-muted-foreground" aria-hidden />
        {hasId ? (canReveal ? <>ID on file: <strong>{idType}</strong> ••••{last4}</> : "An ID is on file.") : <span className="text-amber-800">No ID recorded yet.</span>}</p>
      {hasId && canReveal && (shown === null
        ? <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { const r = await revealIdentityAction(guestId); if (!r.ok) toast.error(r.message); else setShown((r.data as { idNumber: string }).idNumber); })}><Eye aria-hidden /> Reveal full number (logged)</Button>
        : <p className="flex items-center gap-2"><code className="rounded bg-muted px-2 py-1" data-testid="revealed-id">{shown}</code> <Button size="sm" variant="ghost" onClick={() => setShown(null)}><EyeOff aria-hidden /> Hide</Button></p>)}
      {canManage && (
        <details className="rounded-lg border">
          <summary className="cursor-pointer px-3 py-2 font-medium">{hasId ? "Replace ID" : "Record ID"}</summary>
          <div className="border-t p-3">
            <EntityForm<IdentityInput> schema={identitySchema} resetOnSuccess submitLabel="Save ID" successMessage="ID saved (encrypted)" defaults={{ idType: "", idNumber: "" }}
              sections={[{ description: "The number is encrypted before it is stored. Only users with ID-viewing permission can reveal it, and each reveal is logged.", fields: [{ name: "idType", label: "ID type", placeholder: "Aadhaar, Passport, Driving licence…" }, { name: "idNumber", label: "ID number" }] }]}
              onSubmit={(v) => setIdentityAction(guestId, v)} onSuccess={() => router.refresh()} />
          </div>
        </details>
      )}
    </div>
  );
}
