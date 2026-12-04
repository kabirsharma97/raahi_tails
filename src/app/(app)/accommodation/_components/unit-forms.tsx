"use client";

import { EntityForm } from "@/components/forms/entity-form";
import { blockSchema, unitSchema, unitTypeSchema, type BlockInput, type UnitInput, type UnitTypeInput } from "@/modules/accommodation/schema";
import { createBlockAction, createUnitAction, createUnitTypeAction } from "@/modules/accommodation/actions";

export function UnitTypeForm({ taxRates }: { taxRates: { id: string; label: string }[] }) {
  return (
    <EntityForm<UnitTypeInput> schema={unitTypeSchema} resetOnSuccess submitLabel="Add unit type" successMessage="Unit type added"
      defaults={{ name: "", kind: "ROOM", baseRate: "", maxOccupancy: "2", taxRateId: "", description: "" }}
      sections={[{ title: "New unit type", description: "A type groups units that sell at the same rate (e.g. Deluxe room, Dorm bed). Each unit still records its own price on every booking.", fields: [
        { name: "name", label: "Name", placeholder: "e.g. Deluxe room" },
        { name: "kind", label: "Kind", type: "select", options: [{ value: "ROOM", label: "Private room" }, { value: "APARTMENT", label: "Apartment" }, { value: "DORM_BED", label: "Dormitory bed" }] },
        { name: "baseRate", label: "Standard rate per night", type: "money", hint: "Before GST unless you choose “includes GST” on the booking." },
        { name: "maxOccupancy", label: "Max guests", type: "int" },
        { name: "taxRateId", label: "Default GST rate", type: "select", options: [{ value: "", label: "No GST / not applicable" }, ...taxRates.map((t) => ({ value: t.id, label: t.label }))], hint: "Configure rates in Settings. Pick the rate that applies to this tariff." },
        { name: "description", label: "Description", span: 3 },
      ] }]}
      onSubmit={createUnitTypeAction} />
  );
}

export function UnitForm({ types }: { types: { id: string; name: string }[] }) {
  return (
    <EntityForm<UnitInput> schema={unitSchema} resetOnSuccess submitLabel="Add unit" successMessage="Unit added"
      defaults={{ typeId: "", code: "", floor: "", notes: "" }}
      sections={[{ title: "New unit", description: "Add each room, apartment or bed as its own unit so it can be booked and tracked separately.", fields: [
        { name: "typeId", label: "Type", type: "select", options: [{ value: "", label: "Choose…" }, ...types.map((t) => ({ value: t.id, label: t.name }))] },
        { name: "code", label: "Room / bed code", placeholder: "e.g. R1 or D1-B2" }, { name: "floor", label: "Floor" }, { name: "notes", label: "Notes", span: 3 },
      ] }]}
      onSubmit={createUnitAction} />
  );
}

export function BlockForm({ units, today }: { units: { id: string; code: string }[]; today: string }) {
  return (
    <EntityForm<BlockInput> schema={blockSchema} resetOnSuccess submitLabel="Block dates" successMessage="Dates blocked"
      defaults={{ unitId: "", startDate: today, endDate: "", reason: "" }}
      sections={[{ title: "Take a unit out of service", description: "Blocked nights can't be booked. Use this for scheduled maintenance or owner use.", fields: [
        { name: "unitId", label: "Unit", type: "select", options: [{ value: "", label: "Choose…" }, ...units.map((u) => ({ value: u.id, label: u.code }))] },
        { name: "startDate", label: "From (first blocked night)", type: "date" }, { name: "endDate", label: "Until (available again on)", type: "date" },
        { name: "reason", label: "Reason", span: 3 },
      ] }]}
      onSubmit={createBlockAction} />
  );
}
