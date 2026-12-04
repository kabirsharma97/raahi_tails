import type { FixedAsset, SetupExpense } from "@prisma/client";
import { toYMD } from "@/domain/dates";
import type { ExpenseInput } from "./schema";

/** DB row → form strings. For an edit, amounts come from the ENTERED values (what the user typed), not the computed gross. */
export function expenseFormDefaults(e: SetupExpense, asset?: FixedAsset | null): ExpenseInput {
  return {
    date: toYMD(e.date), category: e.category, description: e.description, vendor: e.vendor ?? "", reference: e.reference ?? "", notes: e.notes ?? "",
    enteredAmount: e.enteredAmount.toFixed(2), priceBasis: e.priceBasis, supply: e.supply, taxRateId: e.taxRateId ?? "", itcEligible: e.itcEligible,
    accountingClass: e.accountingClass, paymentAccountId: e.paymentAccountId,
    usefulLifeMonths: asset ? String(asset.usefulLifeMonths) : "", inServiceDate: asset?.inServiceDate ? toYMD(asset.inServiceDate) : "", salvageValue: asset ? asset.salvageValue.toFixed(2) : "",
  };
}
