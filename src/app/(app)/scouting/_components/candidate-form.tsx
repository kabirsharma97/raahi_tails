"use client";

import { useRouter } from "next/navigation";
import { EntityForm } from "@/components/forms/entity-form";
import { candidateSchema, type CandidateInput } from "@/modules/scouting/schema";
import { candidateSections } from "@/modules/scouting/fields";
import { createCandidateAction, updateCandidateAction } from "@/modules/scouting/actions";

export function CandidateForm({ defaults, candidateId, readOnly }: { defaults: CandidateInput; candidateId?: string; readOnly?: boolean }) {
  const router = useRouter();
  return (
    <EntityForm
      schema={candidateSchema}
      sections={candidateSections}
      defaults={defaults}
      readOnly={readOnly}
      submitLabel={candidateId ? "Save changes" : "Add property"}
      successMessage={candidateId ? "Property updated" : "Property added"}
      onSubmit={(v) => (candidateId ? updateCandidateAction(candidateId, v) : createCandidateAction(v))}
      onSuccess={(d) => { if (!candidateId && d && typeof d === "object" && "id" in d) router.push(`/scouting/${(d as { id: string }).id}`); }}
    />
  );
}
