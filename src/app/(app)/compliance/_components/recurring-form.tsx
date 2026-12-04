"use client";

import { EntityForm } from "@/components/forms/entity-form";
import { recurringSchema, type RecurringInput } from "@/modules/compliance/schema";
import { createRecurringAction } from "@/modules/compliance/actions";

export function RecurringForm({ today }: { today: string }) {
  return (
    <EntityForm<RecurringInput> schema={recurringSchema} resetOnSuccess submitLabel="Add schedule" successMessage="Schedule added"
      defaults={{ title: "", area: "", everyMonths: "6", nextDueDate: today, responsible: "", notes: "" }}
      sections={[{ fields: [
        { name: "title", label: "Task", span: 2, placeholder: "e.g. Pre-monsoon roof and drain check" }, { name: "area", label: "Area", placeholder: "Generator, fire equipment, terrace…" },
        { name: "everyMonths", label: "Repeat every (months)", type: "int" }, { name: "nextDueDate", label: "First / next due", type: "date" }, { name: "responsible", label: "Responsible" },
        { name: "notes", label: "Notes", span: 3 },
      ] }]}
      onSubmit={createRecurringAction} />
  );
}
