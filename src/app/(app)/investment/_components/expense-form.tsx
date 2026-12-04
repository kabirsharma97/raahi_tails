"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { EntityForm, type FieldDef, type Section } from "@/components/forms/entity-form";
import { expenseEditSchema, expenseSchema, type ExpenseEditInput, type ExpenseInput } from "@/modules/investment/schema";
import { createExpenseAction, updateExpenseAction } from "@/modules/investment/actions";
import { CLASS_LABEL, SETUP_CATEGORIES, defaultAccountingClass, defaultUsefulLifeMonths } from "@/domain/investment/classification";
import { calculateGst } from "@/domain/tax/gst";
import { formatINR } from "@/lib/time/format";
import type { AccountingClass, SetupCategory } from "@prisma/client";

export interface TaxRateOpt { id: string; label: string; rate: string; treatment: "TAXABLE" | "EXEMPT" | "NIL_RATED" | "ZERO_RATED" | "NON_GST" }
export interface AccountOpt { id: string; label: string }

const CLASS_NOTE: Record<AccountingClass, string> = {
  DEPOSIT_ASSET: "Recorded as an asset (refundable deposit) — NOT an expense.",
  PREPAID_ASSET: "Recorded as a prepaid asset — released to rent expense over the period it covers.",
  FIXED_ASSET: "Capitalised as a fixed asset and depreciated over its useful life (an assumption you can edit).",
  INVENTORY_ASSET: "Recorded as inventory (an asset) until consumed.",
  EXPENSE: "Expensed as a pre-opening cost.",
};

export function ExpenseForm({ defaults, expenseId, accounts, taxRates }: { defaults: ExpenseInput; expenseId?: string; accounts: AccountOpt[]; taxRates: TaxRateOpt[] }) {
  const router = useRouter();
  const editing = !!expenseId;
  const sections: Section[] = useMemo(() => [
    { title: "What was paid for", fields: [
      { name: "date", label: "Date paid", type: "date" },
      { name: "category", label: "Category", type: "select", options: SETUP_CATEGORIES.map((c) => ({ value: c.value, label: c.label })) },
      { name: "description", label: "Description", span: 2 },
      { name: "vendor", label: "Vendor / payee" }, { name: "reference", label: "Invoice / reference no." },
    ] },
    { title: "Amount and GST", description: "GST rates are yours to configure in Settings. Pick “No GST” for items outside GST (e.g. deposits, many fees).", fields: [
      { name: "enteredAmount", label: "Amount as on the bill", type: "money" },
      { name: "priceBasis", label: "Amount includes GST?", type: "select", options: [{ value: "EXCLUSIVE", label: "No — GST is extra" }, { value: "INCLUSIVE", label: "Yes — GST is included" }] },
      { name: "taxRateId", label: "GST rate", type: "select", options: [{ value: "", label: "No GST / not applicable" }, ...taxRates.map((t) => ({ value: t.id, label: t.label }))] },
      { name: "supply", label: "Supply type", type: "select", options: [{ value: "INTRA_STATE", label: "Same state (CGST + SGST)" }, { value: "INTER_STATE", label: "Other state (IGST)" }] },
      { name: "itcEligible", label: "I can claim this GST as input credit", type: "checkbox", hint: "Your determination; if unticked the GST is added to the cost." },
    ] },
    { title: "Accounting treatment", fields: [
      { name: "accountingClass", label: "Record as", type: "select", options: (Object.keys(CLASS_LABEL) as AccountingClass[]).map((k) => ({ value: k, label: CLASS_LABEL[k] })), hint: "Defaulted from the category; change if your accountant advises otherwise." },
      { name: "paymentAccountId", label: "Paid from", type: "select", options: [{ value: "", label: "Choose…" }, ...accounts.map((a) => ({ value: a.id, label: a.label }))] },
      { name: "usefulLifeMonths", label: "Useful life (months)", type: "int", showIf: (v) => v.accountingClass === "FIXED_ASSET", hint: "Straight-line depreciation assumption." },
      { name: "inServiceDate", label: "In service from", type: "date", showIf: (v) => v.accountingClass === "FIXED_ASSET", hint: "Depreciation starts here (usually opening day)." },
      { name: "salvageValue", label: "Salvage value", type: "money", showIf: (v) => v.accountingClass === "FIXED_ASSET" },
      { name: "notes", label: "Notes", type: "textarea", span: 3 },
    ] },
    ...(editing ? [{ title: "Correction", description: "The original ledger entry is reversed and a corrected one is posted; both stay visible in the history.", fields: [{ name: "reason", label: "Reason for the change", span: 2 } satisfies FieldDef] }] : []),
  ], [accounts, taxRates, editing]);

  const rateOf = (id: string) => taxRates.find((t) => t.id === id);

  return (
    <EntityForm<ExpenseEditInput>
      schema={(editing ? expenseEditSchema : expenseSchema) as never}
      sections={sections}
      defaults={{ ...defaults, reason: "" }}
      submitLabel={editing ? "Save correction" : "Record expense"}
      successMessage={editing ? "Correction recorded" : "Expense recorded"}
      onFieldChange={(name, v, setValue) => {
        if (name === "category" && !editing) {
          const cat = v.category as SetupCategory;
          const cls = defaultAccountingClass(cat);
          setValue("accountingClass", cls);
          setValue("usefulLifeMonths", cls === "FIXED_ASSET" ? String(defaultUsefulLifeMonths(cat)) : "");
        }
        if (name === "taxRateId" && v.taxRateId === "") setValue("itcEligible", false);
      }}
      preview={(v) => {
        const amt = String(v.enteredAmount ?? "");
        if (!/^\d+(\.\d{1,2})?$/.test(amt) || Number(amt) <= 0) return null;
        const t = rateOf(String(v.taxRateId ?? ""));
        let g;
        try { g = calculateGst({ amount: amt, ratePercent: t?.rate ?? 0, basis: v.priceBasis as "EXCLUSIVE" | "INCLUSIVE", supply: v.supply as "INTRA_STATE" | "INTER_STATE", treatment: t?.treatment ?? "NON_GST" }); } catch { return null; }
        const claim = v.itcEligible && !g.totalTax.isZero();
        return (
          <div className="rounded-lg border bg-muted/40 p-3 text-sm" aria-live="polite">
            <p className="font-medium">What will be recorded</p>
            <dl className="mt-1 grid grid-cols-2 gap-x-6 gap-y-0.5 sm:grid-cols-4">
              <div><dt className="text-xs text-muted-foreground">Taxable value</dt><dd className="tabular-nums">{formatINR(g.taxable)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">{g.igst.isZero() ? "CGST + SGST" : "IGST"}</dt><dd className="tabular-nums">{formatINR(g.totalTax)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Cash paid</dt><dd className="font-semibold tabular-nums">{formatINR(g.gross)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Cost recorded</dt><dd className="tabular-nums">{formatINR(claim ? g.taxable : g.gross)}</dd></div>
            </dl>
            <p className="mt-1 text-xs text-muted-foreground">{CLASS_NOTE[v.accountingClass as AccountingClass]}{claim ? " GST goes to input tax credit." : ""}</p>
          </div>
        );
      }}
      onSubmit={(v) => (editing ? updateExpenseAction(expenseId!, v) : createExpenseAction(v))}
      onSuccess={() => router.push("/investment/expenses")}
    />
  );
}
