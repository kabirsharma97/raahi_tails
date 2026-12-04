"use client";

import { useRouter } from "next/navigation";
import { EntityForm } from "@/components/forms/entity-form";
import { createScenarioSchema, type CreateScenarioInput } from "@/modules/planning/schema";
import { createScenarioAction } from "@/modules/planning/actions";

export function CreateScenarioForm({ existing }: { existing: { id: string; name: string }[] }) {
  const router = useRouter();
  return (
    <EntityForm<CreateScenarioInput> schema={createScenarioSchema} submitLabel="Create scenario" successMessage="Scenario created"
      defaults={{ name: "", kind: "BASE", notes: "", fromScenarioId: "" }}
      sections={[{ title: "New scenario", description: "Conservative and optimistic cases are derived from the starting point using fixed adjustments (occupancy −25% / +15%, ADR −10% / +8%, costs +10% / −5%, ramp-up 3 months slower / 2 faster); edit any value afterwards.", fields: [
        { name: "name", label: "Name", placeholder: "e.g. Base case" },
        { name: "kind", label: "Type", type: "select", options: [{ value: "BASE", label: "Base case" }, { value: "CONSERVATIVE", label: "Conservative" }, { value: "OPTIMISTIC", label: "Optimistic" }, { value: "CUSTOM", label: "Custom" }] },
        { name: "fromScenarioId", label: "Start from", type: "select", options: [{ value: "", label: "My recorded data + placeholders" }, ...existing.map((s) => ({ value: s.id, label: `Copy of “${s.name}”` }))] },
        { name: "notes", label: "Notes", span: 3 },
      ] }]}
      onSubmit={createScenarioAction}
      onSuccess={(d) => { if (d && typeof d === "object" && "id" in d) router.push(`/planning/${(d as { id: string }).id}`); }} />
  );
}
