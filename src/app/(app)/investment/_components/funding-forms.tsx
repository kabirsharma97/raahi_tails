"use client";

import { EntityForm, type FieldDef } from "@/components/forms/entity-form";
import { fundingSchema, partnerSchema, receiptSchema, type FundingInput, type PartnerInput, type ReceiptInput } from "@/modules/investment/schema";
import { createFundingAction, createPartnerAction, createReceiptAction } from "@/modules/investment/actions";

export function PartnerForm({ canSeePersonal }: { canSeePersonal: boolean }) {
  return (
    <EntityForm<PartnerInput> schema={partnerSchema} resetOnSuccess submitLabel="Add partner" successMessage="Partner added"
      defaults={{ name: "", email: "", phone: "", agreementNote: "" }}
      sections={[{ fields: [{ name: "name", label: "Partner name" }, { name: "email", label: "Email", type: "email" }, { name: "phone", label: "Phone", type: "tel" },
        ...(canSeePersonal ? [{ name: "agreementNote", label: "Confidential agreement note", type: "textarea" as const, span: 3 as const, hint: "Visible only to people granted owner-personal access." }] : [])] }]}
      onSubmit={createPartnerAction} />
  );
}

const KINDS = [
  { value: "OWNER_CONTRIBUTION", label: "Owner contribution" }, { value: "PARTNER_CONTRIBUTION", label: "Partner contribution" },
  { value: "PERSONAL_CAPITAL_ALLOCATION", label: "Mutual-fund redemption / personal capital allocation" }, { value: "LOAN", label: "Loan" }, { value: "OTHER", label: "Other source" },
];

const isLoan = (v: Record<string, unknown>) => v.kind === "LOAN";
const LOAN_FIELDS: FieldDef[] = [
  { name: "lender", label: "Lender", showIf: isLoan }, { name: "annualInterestPct", label: "Interest rate (% a year)", type: "pct", showIf: isLoan },
  { name: "tenureMonths", label: "Tenure (months)", type: "int", showIf: isLoan }, { name: "firstEmiDate", label: "First EMI date", type: "date", showIf: isLoan },
];

export function FundingForm({ partners, canSeePersonal }: { partners: { id: string; name: string }[]; canSeePersonal: boolean }) {
  return (
    <EntityForm<FundingInput> schema={fundingSchema} resetOnSuccess submitLabel="Add funding source" successMessage="Funding source added"
      defaults={{ kind: "OWNER_CONTRIBUTION", partnerId: "", label: "", committedAmount: "", expectedDate: "", personalNote: "", notes: "", lender: "", annualInterestPct: "", tenureMonths: "", firstEmiDate: "" }}
      sections={[
        { title: "Source", fields: [
          { name: "kind", label: "Type", type: "select", options: KINDS.filter((k) => canSeePersonal || k.value !== "PERSONAL_CAPITAL_ALLOCATION") },
          { name: "partnerId", label: "Partner", type: "select", options: [{ value: "", label: "Choose…" }, ...partners.map((p) => ({ value: p.id, label: p.name }))], showIf: (v: Record<string, unknown>) => v.kind === "PARTNER_CONTRIBUTION" },
          { name: "label", label: "Label", placeholder: "e.g. Owner savings, HDFC term loan" },
          { name: "committedAmount", label: "Amount committed", type: "money" }, { name: "expectedDate", label: "Expected by", type: "date" },
          ...(canSeePersonal ? [{ name: "personalNote", label: "Personal note (private)", span: 2 as const, hint: "e.g. which fund is being redeemed. Hidden from partners and managers." }] : []),
          { name: "notes", label: "Notes", span: 2 },
        ] },
        { title: "Loan terms", description: "Principal is a liability, not income or an expense. Only the interest is a finance cost.", fields: LOAN_FIELDS },
      ]}
      onSubmit={createFundingAction} />
  );
}

export function ReceiptForm({ sources, accounts, today }: { sources: { id: string; label: string }[]; accounts: { id: string; label: string }[]; today: string }) {
  return (
    <EntityForm<ReceiptInput> schema={receiptSchema} resetOnSuccess submitLabel="Record receipt" successMessage="Receipt recorded in the ledger"
      defaults={{ fundingSourceId: "", date: today, amount: "", accountId: "" }}
      sections={[{ fields: [
        { name: "fundingSourceId", label: "Received against", type: "select", options: [{ value: "", label: "Choose…" }, ...sources.map((s) => ({ value: s.id, label: s.label }))] },
        { name: "date", label: "Date received", type: "date" }, { name: "amount", label: "Amount received", type: "money" },
        { name: "accountId", label: "Into account", type: "select", options: [{ value: "", label: "Choose…" }, ...accounts.map((a) => ({ value: a.id, label: a.label }))] },
      ] }]}
      onSubmit={createReceiptAction} />
  );
}
