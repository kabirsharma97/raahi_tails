"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { setStageAction } from "@/modules/settings/actions";

export function StageSwitch({ stage }: { stage: "SETUP" | "LIVE" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const target = stage === "SETUP" ? "LIVE" : "SETUP";

  function confirm() {
    start(async () => {
      const r = await setStageAction(target);
      if (!r.ok) return void toast.error(r.message);
      toast.success(target === "LIVE" ? "Property is now Live (Phase 2)" : "Property switched back to Setup (Phase 1)");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Badge>{stage === "SETUP" ? "Phase 1 · Pre-opening" : "Phase 2 · Live operations"}</Badge>
      <Button variant="outline" disabled={pending} onClick={() => setOpen(true)}>
        {target === "LIVE" ? "Switch to Live operations" : "Switch back to Setup"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={target === "LIVE" ? "Switch to Phase 2 (Live)?" : "Switch back to Phase 1 (Setup)?"}
        description={target === "LIVE"
          ? "Operations modules (bookings, café, inventory, staff, maintenance) will appear and scouting will be hidden. No data is changed. The change is recorded in the audit log."
          : "Operations modules will be hidden from navigation. Existing records are kept. The change is recorded in the audit log."}
        confirmLabel={target === "LIVE" ? "Go live" : "Switch back"}
        onConfirm={confirm}
      />
    </div>
  );
}
