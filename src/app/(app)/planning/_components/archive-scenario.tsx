"use client";

import { ConfirmButton } from "@/components/shared/confirm-button";
import { archiveScenarioAction } from "@/modules/planning/actions";

export function ArchiveScenarioButton({ id, name }: { id: string; name: string }) {
  return <ConfirmButton label="Archive" title={`Archive "${name}"?`} description="It is removed from the list and comparisons. This does not affect any recorded data." run={() => archiveScenarioAction(id)} success="Archived" />;
}
