"use client";

import { useRouter } from "next/navigation";
import { EntityForm } from "@/components/forms/entity-form";
import { complianceSchema, type ComplianceInput } from "@/modules/compliance/schema";
import { complianceSections } from "@/modules/compliance/fields";
import { createItemAction, updateItemAction } from "@/modules/compliance/actions";

export function ComplianceForm({ defaults, itemId, readOnly }: { defaults: ComplianceInput; itemId?: string; readOnly?: boolean }) {
  const router = useRouter();
  return (
    <EntityForm<ComplianceInput> schema={complianceSchema} sections={complianceSections} defaults={defaults} readOnly={readOnly}
      submitLabel={itemId ? "Save changes" : "Add item"} successMessage={itemId ? "Saved" : "Item added"}
      onSubmit={(v) => (itemId ? updateItemAction(itemId, v) : createItemAction(v))}
      onSuccess={(d) => { if (!itemId && d && typeof d === "object" && "id" in d) router.push(`/compliance/${(d as { id: string }).id}`); }} />
  );
}
