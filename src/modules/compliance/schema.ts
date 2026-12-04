import { z, text, optText, optDateStr, optIntStr, dateStr, intStr } from "@/lib/zod";

const CATS = ["TOURISM_REGISTRATION", "ACCOMMODATION_CLASSIFICATION", "FSSAI", "LOCAL_BODY", "BUILDING_APPROVAL", "FIRE_SAFETY", "POLLUTION_CONTROL", "GST", "SHOPS_LABOUR", "INSURANCE", "ELECTRICAL_SAFETY", "GENERATOR_MAINTENANCE", "EMPLOYEE_DOCUMENTATION", "GUEST_RECORDS", "OTHER"] as const;

export const complianceSchema = z.object({
  name: text(160), category: z.enum(CATS), authority: optText(160), registrationNumber: optText(100),
  issueDate: optDateStr, expiryDate: optDateStr, nextInspectionDate: optDateStr, inspectionEveryMonths: optIntStr,
  responsiblePerson: optText(120),
  status: z.enum(["NOT_STARTED", "DOCUMENTS_REQUIRED", "APPLICATION_SUBMITTED", "UNDER_REVIEW", "APPROVED", "RENEWAL_DUE", "EXPIRED", "NOT_APPLICABLE"]),
  applicability: z.enum(["TO_CONFIRM", "REQUIRED", "NOT_APPLICABLE"]),
  renewalInstructions: optText(2000), notes: optText(2000),
}).superRefine((v, ctx) => {
  if (v.issueDate && v.expiryDate && v.expiryDate < v.issueDate) ctx.addIssue({ code: "custom", path: ["expiryDate"], message: "Expiry can't be before the issue date" });
  if (v.status === "APPROVED" && !v.registrationNumber) ctx.addIssue({ code: "custom", path: ["registrationNumber"], message: "Enter the registration / licence number you were issued" });
});
export type ComplianceInput = z.infer<typeof complianceSchema>;

export const recurringSchema = z.object({
  title: text(160), area: optText(80), everyMonths: intStr.refine((v) => Number(v) >= 1 && Number(v) <= 120, "1–120 months"),
  nextDueDate: dateStr, responsible: optText(120), notes: optText(1000),
});
export type RecurringInput = z.infer<typeof recurringSchema>;

export const doneSchema = z.object({ doneOn: dateStr });
export type DoneInput = z.infer<typeof doneSchema>;
