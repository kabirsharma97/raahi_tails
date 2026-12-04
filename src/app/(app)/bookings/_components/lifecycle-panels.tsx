"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntityForm } from "@/components/forms/entity-form";
import { cancelSchema, checkoutSchema, type CancelInput, type CheckoutInput } from "@/modules/bookings/schema";
import { cancelBookingAction, checkInAction, checkOutAction, noShowAction } from "@/modules/bookings/actions";

export function CheckInButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button disabled={pending} onClick={() => start(async () => {
      const r = await checkInAction(id);
      if (!r.ok) { toast.error(r.message); return; }
      toast.success("Checked in");
      if (!(r.data as { idRecorded: boolean }).idRecorded) toast.warning("No guest ID is recorded yet. Add it below.");
      router.refresh();
    })}><LogIn aria-hidden /> Check in</Button>
  );
}

export function CheckOutPanel({ id, today, plannedEnd }: { id: string; today: string; plannedEnd: string }) {
  const router = useRouter();
  return (
    <details className="rounded-lg border bg-card">
      <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">Check out</summary>
      <div className="border-t p-3">
        <p className="mb-2 text-xs text-muted-foreground">Planned check-out is {plannedEnd}. Leaving earlier or later re-prices the stay to the nights actually used; revenue and GST are recognised at check-out.</p>
        <EntityForm<CheckoutInput> schema={checkoutSchema} submitLabel="Check out and finalise" successMessage="Checked out" defaults={{ date: today }}
          sections={[{ fields: [{ name: "date", label: "Check-out date", type: "date" }] }]}
          onSubmit={(v) => checkOutAction(id, v)} onSuccess={() => router.refresh()} />
      </div>
    </details>
  );
}

export function ReleasePanel({ id, kind }: { id: string; kind: "cancel" | "noshow" }) {
  const router = useRouter();
  const label = kind === "cancel" ? "Cancel booking" : "Mark as no-show";
  return (
    <details className="rounded-lg border bg-card">
      <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">{label}</summary>
      <div className="border-t p-3">
        <p className="mb-2 text-xs text-muted-foreground">Frees the unit(s). A fee can be kept from the advance already received (it cannot exceed it); anything left is refundable.</p>
        <EntityForm<CancelInput> schema={cancelSchema} submitLabel={label} successMessage={kind === "cancel" ? "Booking cancelled" : "Marked as no-show"} defaults={{ reason: "", fee: "" }}
          sections={[{ fields: [{ name: "reason", label: "Reason", span: 2 }, { name: "fee", label: "Fee to keep (₹)", type: "money", hint: "Leave blank for none." }] }]}
          onSubmit={(v) => (kind === "cancel" ? cancelBookingAction(id, v) : noShowAction(id, v))} onSuccess={() => router.refresh()} />
      </div>
    </details>
  );
}
