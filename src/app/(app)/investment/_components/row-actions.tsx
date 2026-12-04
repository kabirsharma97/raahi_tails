"use client";

import { ConfirmButton } from "@/components/shared/confirm-button";
import { VoidButton } from "@/components/shared/void-button";
import { archiveFundingAction, voidExpenseAction, voidReceiptAction } from "@/modules/investment/actions";

// Client wrappers: server pages can't pass functions to client components, so the action is bound here and only ids cross the boundary.
export function ArchiveFundingButton({ id, label }: { id: string; label: string }) {
  return <ConfirmButton label="Archive" title={`Archive "${label}"?`} description="It will no longer count toward committed capital. Sources that have received money must have those receipts voided first." run={() => archiveFundingAction(id)} success="Archived" />;
}
export function VoidReceiptButton({ id }: { id: string }) {
  return <VoidButton title="Void this receipt?" description="A reversing entry is posted in the ledger and the receipt stops counting. The original stays visible in the audit history." run={(reason) => voidReceiptAction(id, { reason })} />;
}
export function VoidExpenseButton({ id }: { id: string }) {
  return <VoidButton title="Void this expense?" description="A reversing entry is posted so the ledger shows both the original and the cancellation. This cannot be undone, but you can re-enter the expense." run={(reason) => voidExpenseAction(id, { reason })} />;
}
