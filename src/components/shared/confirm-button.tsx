"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./confirm-dialog";
import type { ActionResult } from "@/lib/actions";

export function ConfirmButton({ label, title, description, run, destructive = true, size = "xs", variant = "outline", success = "Done" }: {
  label: string; title: string; description: string; run: () => Promise<ActionResult<unknown>>; destructive?: boolean; size?: "xs" | "sm" | "default"; variant?: "outline" | "destructive" | "ghost" | "default"; success?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <Button size={size} variant={variant} disabled={pending} onClick={() => setOpen(true)}>{label}</Button>
      <ConfirmDialog open={open} onOpenChange={setOpen} title={title} description={description} confirmLabel={label} destructive={destructive}
        onConfirm={() => start(async () => { const r = await run(); if (!r.ok) toast.error(r.message); else { toast.success(success); router.refresh(); } })} />
    </>
  );
}
