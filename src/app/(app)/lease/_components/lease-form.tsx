"use client";

import { EntityForm } from "@/components/forms/entity-form";
import { leaseSchema, type LeaseInput } from "@/modules/lease/schema";
import { leaseSections } from "@/modules/lease/fields";
import { createLeaseAction, updateLeaseAction } from "@/modules/lease/actions";

export function LeaseForm({ defaults, leaseId, readOnly }: { defaults: LeaseInput; leaseId?: string; readOnly?: boolean }) {
  return (
    <EntityForm<LeaseInput> schema={leaseSchema} sections={leaseSections} defaults={defaults} readOnly={readOnly}
      submitLabel={leaseId ? "Save lease" : "Create lease"} successMessage={leaseId ? "Lease updated" : "Lease created"}
      onSubmit={(v) => (leaseId ? updateLeaseAction(leaseId, v) : createLeaseAction(v))} />
  );
}
