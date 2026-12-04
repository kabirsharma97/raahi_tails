"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { deactivateUnitAction, removeBlockAction, setUnitStatusAction } from "@/modules/accommodation/actions";

export const STATUS_LABEL = { AVAILABLE: "Available", OCCUPIED: "Occupied", CLEANING: "Needs cleaning", MAINTENANCE: "Maintenance", OUT_OF_SERVICE: "Out of service" } as const;

export function StatusSelect({ id, status, code }: { id: string; status: keyof typeof STATUS_LABEL; code: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <select aria-label={`Status of ${code}`} value={status} disabled={pending} className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
      onChange={(e) => start(async () => { const r = await setUnitStatusAction(id, e.target.value); if (!r.ok) toast.error(r.message); else { toast.success(`${code} updated`); router.refresh(); } })}>
      {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
export function DeactivateUnitButton({ id, code }: { id: string; code: string }) {
  return <ConfirmButton label="Remove" title={`Remove unit ${code}?`} description="It will no longer appear in availability. Past bookings keep their history. Units with current or future bookings can't be removed." run={() => deactivateUnitAction(id)} success="Unit removed" />;
}
export function RemoveBlockButton({ id }: { id: string }) {
  return <ConfirmButton label="Release" title="Release these dates?" description="The unit becomes bookable again for this period." run={() => removeBlockAction(id)} success="Dates released" />;
}
