"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EntityForm } from "@/components/forms/entity-form";
import { taxRateSchema, TREATMENT_LABEL, type TaxRateInput } from "@/modules/taxrates/schema";
import { createTaxRateAction, setTaxRateActiveAction } from "@/modules/taxrates/actions";

export interface TaxRateRow { id: string; name: string; ratePercent: string; treatment: keyof typeof TREATMENT_LABEL; active: boolean }

export function TaxRatesPanel({ rates, canManage }: { rates: TaxRateRow[]; canManage: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-4">
      {rates.length === 0 ? <p className="text-sm text-muted-foreground">No tax rates configured. Add the GST rates you use (for example, one per rate that applies to your purchases and services). Nothing is assumed.</p> : (
        <ul className="divide-y rounded-lg border bg-card">
          {rates.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <div><span className={r.active ? "font-medium" : "text-muted-foreground line-through"}>{r.name}</span> <span className="text-muted-foreground">· {Number(r.ratePercent)}% · {TREATMENT_LABEL[r.treatment]}</span> {!r.active && <Badge variant="secondary">inactive</Badge>}</div>
              {canManage && <Button size="xs" variant="outline" disabled={pending} onClick={() => start(async () => { const x = await setTaxRateActiveAction(r.id, !r.active); if (!x.ok) toast.error(x.message); else router.refresh(); })}>{r.active ? "Deactivate" : "Activate"}</Button>}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <EntityForm<TaxRateInput> schema={taxRateSchema} resetOnSuccess submitLabel="Add tax rate" successMessage="Tax rate added"
          defaults={{ name: "", ratePercent: "", treatment: "TAXABLE" }}
          sections={[{ title: "Add a rate", description: "Rates can't be edited once created (past expenses keep the rate they were recorded with). To change a rate, add a new one and deactivate the old.", fields: [
            { name: "name", label: "Name", placeholder: "e.g. GST 5%" }, { name: "ratePercent", label: "Rate (%)", type: "pct" },
            { name: "treatment", label: "Treatment", type: "select", options: Object.entries(TREATMENT_LABEL).map(([value, label]) => ({ value, label })) },
          ] }]}
          onSubmit={createTaxRateAction} />
      )}
    </div>
  );
}
