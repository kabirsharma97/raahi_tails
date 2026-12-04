"use client";

import { useRouter } from "next/navigation";
import { EntityForm } from "@/components/forms/entity-form";
import { assetSchema, type AssetInput } from "@/modules/investment/schema";
import { updateAssetAction } from "@/modules/investment/actions";

export function AssetForm({ assetId, defaults }: { assetId: string; defaults: AssetInput }) {
  const router = useRouter();
  return (
    <EntityForm<AssetInput> schema={assetSchema} defaults={defaults} submitLabel="Save depreciation settings" successMessage="Asset updated" onSuccess={() => router.push("/investment/assets")}
      sections={[{ fields: [
        { name: "usefulLifeMonths", label: "Useful life (months)", type: "int", hint: "Straight-line. This is your assumption — confirm the accounting policy with your accountant." },
        { name: "inServiceDate", label: "In service from", type: "date", hint: "Depreciation starts on this date." },
        { name: "salvageValue", label: "Salvage value", type: "money" },
      ] }]}
      onSubmit={(v) => updateAssetAction(assetId, v)} />
  );
}
