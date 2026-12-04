"use client";

import { useRouter } from "next/navigation";
import { EntityForm } from "@/components/forms/entity-form";
import { VoidButton } from "@/components/shared/void-button";
import { paymentSchema, type PaymentInput } from "@/modules/bookings/schema";
import { recordPaymentAction, refundAction, voidPaymentAction } from "@/modules/bookings/actions";

export function PaymentForm({ bookingId, accounts, today, mode }: { bookingId: string; accounts: { id: string; label: string }[]; today: string; mode: "receipt" | "refund" }) {
  const router = useRouter();
  const label = mode === "receipt" ? "Record payment" : "Record refund";
  return (
    <EntityForm<PaymentInput> schema={paymentSchema} resetOnSuccess submitLabel={label} successMessage={mode === "receipt" ? "Payment recorded" : "Refund recorded"}
      defaults={{ amount: "", accountId: "", date: today, reference: "", notes: "" }}
      sections={[{ fields: [
        { name: "amount", label: mode === "receipt" ? "Amount received (₹)" : "Amount refunded (₹)", type: "money" },
        { name: "accountId", label: mode === "receipt" ? "Received into" : "Paid from", type: "select", options: [{ value: "", label: "Choose…" }, ...accounts.map((a) => ({ value: a.id, label: a.label }))] },
        { name: "date", label: "Date", type: "date" }, { name: "reference", label: "Reference / UTR" }, { name: "notes", label: "Notes", span: 2 },
      ] }]}
      onSubmit={(v) => (mode === "receipt" ? recordPaymentAction(bookingId, v) : refundAction(bookingId, v))} onSuccess={() => router.refresh()} />
  );
}

export function VoidPaymentButton({ id }: { id: string }) {
  return <VoidButton title="Void this payment?" description="A reversing entry is written to the ledger and the payment stops counting. The original stays visible in the audit history." run={(reason) => voidPaymentAction(id, { reason })} />;
}
