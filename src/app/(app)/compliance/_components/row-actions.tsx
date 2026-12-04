"use client";

import { ConfirmButton } from "@/components/shared/confirm-button";
import { archiveItemAction, deactivateRecurringAction, inspectionDoneAction, recurringDoneAction } from "@/modules/compliance/actions";
import { MarkDone } from "./small-actions";

export function ArchiveItemButton({ id, name }: { id: string; name: string }) {
  return <ConfirmButton label="Archive" title={`Archive "${name}"?`} description="It is removed from the register and its reminders stop. The record and files are kept." run={() => archiveItemAction(id)} success="Archived" />;
}
export function InspectionDone({ id, today, label }: { id: string; today: string; label: string }) {
  return <MarkDone today={today} label={label} run={(doneOn) => inspectionDoneAction(id, { doneOn })} />;
}
export function RecurringActions({ id, title, today }: { id: string; title: string; today: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <MarkDone today={today} run={(doneOn) => recurringDoneAction(id, { doneOn })} />
      <ConfirmButton label="Stop" title={`Stop "${title}"?`} description="No further reminders will be created. History is kept." run={() => deactivateRecurringAction(id)} success="Stopped" />
    </div>
  );
}
