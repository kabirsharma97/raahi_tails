import type { Section } from "@/components/forms/entity-form";
import { CATEGORY_LABEL, STATUS_LABEL } from "@/domain/compliance/status";

export const categoryOptions = Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }));
export const statusOptions = Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }));

export const complianceSections: Section[] = [
  { title: "Record", fields: [
    { name: "name", label: "Document / registration name", span: 2 }, { name: "category", label: "Category", type: "select", options: categoryOptions },
    { name: "authority", label: "Issuing authority", span: 2 }, { name: "registrationNumber", label: "Registration / licence number" },
  ] },
  { title: "Status", description: "“Approved” means you have recorded it as approved. The app does not verify any registration and never concludes you are legally compliant.", fields: [
    { name: "status", label: "Current status", type: "select", options: statusOptions },
    { name: "applicability", label: "Does this apply to you?", type: "select", options: [{ value: "TO_CONFIRM", label: "To confirm with the authority" }, { value: "REQUIRED", label: "Yes — required" }, { value: "NOT_APPLICABLE", label: "Not applicable" }], hint: "Your determination, not legal advice." },
    { name: "responsiblePerson", label: "Responsible person" },
  ] },
  { title: "Dates", description: "Reminders are created 90, 60, 30, 7 and 1 day before expiry, and 30, 7 and 1 day before an inspection.", fields: [
    { name: "issueDate", label: "Issue date", type: "date" }, { name: "expiryDate", label: "Expiry date (if any)", type: "date" },
    { name: "nextInspectionDate", label: "Next inspection date", type: "date" }, { name: "inspectionEveryMonths", label: "Inspect every (months)", type: "int", hint: "Used to schedule the next inspection after one is done." },
  ] },
  { title: "Notes", fields: [{ name: "renewalInstructions", label: "Renewal instructions", type: "textarea", span: 3 }, { name: "notes", label: "Notes", type: "textarea", span: 3 }] },
];
