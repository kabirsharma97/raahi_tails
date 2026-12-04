"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EntityForm } from "@/components/forms/entity-form";
import { selectCls } from "@/components/forms/simple";
import { incidentSchema, ticketSchema, type IncidentInput, type TicketInput } from "@/modules/maintenance/schema";
import { createTicketAction, recordIncidentAction, setSafetyItemAction, updateTicketAction } from "@/modules/maintenance/actions";
import { INCIDENT_KINDS } from "@/domain/maintenance/safety";

export function TicketForm({ units, users, canAssign }: { units: { id: string; code: string }[]; users: { id: string; label: string }[]; canAssign: boolean }) {
  return (
    <EntityForm<TicketInput> schema={ticketSchema} resetOnSuccess submitLabel="Report issue" successMessage="Issue reported" defaults={{ title: "", details: "", unitId: "", priority: "NORMAL", assigneeId: "" }}
      sections={[{ fields: [
        { name: "title", label: "What needs fixing?", span: 2 }, { name: "unitId", label: "Room / unit", type: "select", options: [{ value: "", label: "Whole property / not a room" }, ...units.map((u) => ({ value: u.id, label: u.code }))] },
        { name: "priority", label: "Priority", type: "select", options: [{ value: "LOW", label: "Low" }, { value: "NORMAL", label: "Normal" }, { value: "HIGH", label: "High" }, { value: "URGENT", label: "Urgent" }] },
        ...(canAssign ? [{ name: "assigneeId", label: "Assign to", type: "select" as const, options: [{ value: "", label: "Unassigned" }, ...users.map((u) => ({ value: u.id, label: u.label }))] }] : []),
        { name: "details", label: "Details", span: 3 },
      ] }]}
      onSubmit={createTicketAction} />
  );
}

export function TicketControls({ id, status }: { id: string; status: "OPEN" | "IN_PROGRESS" | "DONE" }) {
  const router = useRouter();
  const [s, setS] = useState(status);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-1">
      <select aria-label="Ticket status" className={`${selectCls} w-32`} value={s} onChange={(e) => setS(e.target.value as typeof s)}><option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="DONE">Done</option></select>
      {s === "DONE" && status !== "DONE" && <Input aria-label="What was done" className="w-44" placeholder="What was done?" value={note} onChange={(e) => setNote(e.target.value)} />}
      <Button size="xs" disabled={pending || s === status} onClick={() => start(async () => { const r = await updateTicketAction(id, { status: s, resolution: note }); if (!r.ok) toast.error(r.message); else { toast.success("Updated"); router.refresh(); } })}>Save</Button>
    </div>
  );
}

export function IncidentForm({ today }: { today: string }) {
  return (
    <EntityForm<IncidentInput> schema={incidentSchema} resetOnSuccess submitLabel="Record incident" successMessage="Incident recorded" defaults={{ date: today, kind: INCIDENT_KINDS[0], severity: "MINOR", description: "", actionTaken: "" }}
      sections={[{ description: "A factual record of what happened and what you did. It is not an insurance claim or a report to any authority.", fields: [
        { name: "date", label: "Date", type: "date" }, { name: "kind", label: "Kind", type: "select", options: INCIDENT_KINDS.map((k) => ({ value: k, label: k })) },
        { name: "severity", label: "Severity", type: "select", options: [{ value: "MINOR", label: "Minor" }, { value: "MODERATE", label: "Moderate" }, { value: "SERIOUS", label: "Serious" }] },
        { name: "description", label: "What happened", type: "textarea", span: 3 }, { name: "actionTaken", label: "Action taken", type: "textarea", span: 3 },
      ] }]}
      onSubmit={recordIncidentAction} />
  );
}

export function SafetyItem({ season, year, itemKey, text, done, canEdit }: { season: "PRE_SEASON" | "MONSOON" | "WINTER"; year: number; itemKey: string; text: string; done: boolean; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className="flex items-start gap-2 py-1.5 text-sm">
      <input type="checkbox" className="mt-0.5 size-4" checked={done} disabled={!canEdit || pending} onChange={(e) => start(async () => { const r = await setSafetyItemAction({ season, year, itemKey, done: e.target.checked, note: "" }); if (!r.ok) toast.error(r.message); else router.refresh(); })} />
      <span className={done ? "text-muted-foreground line-through" : ""}>{text}</span>
    </label>
  );
}
