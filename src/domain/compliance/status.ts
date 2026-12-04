/**
 * Compliance status helpers. "Approved" here means "you have recorded it as approved". The app does not
 * verify any registration and never concludes that the business is legally compliant.
 */
import { addDays, diffDays, type YMD } from "../dates";
import type { Applicability, ComplianceCategory, ComplianceStatus } from "@prisma/client";

export const RENEWAL_WINDOW_DAYS = 90;
export const EXPIRY_REMINDER_OFFSETS = [90, 60, 30, 7, 1] as const;
export const INSPECTION_REMINDER_OFFSETS = [30, 7, 1] as const;

export interface ComplianceLike {
  status: ComplianceStatus;
  applicability: Applicability;
  expiryDate: YMD | null;
  nextInspectionDate: YMD | null;
  archived?: boolean;
}

/** The status to DISPLAY: stored status adjusted for dates (an approved item past expiry shows as Expired). */
export function effectiveStatus(i: ComplianceLike, today: YMD): ComplianceStatus {
  if (i.status === "NOT_APPLICABLE" || i.applicability === "NOT_APPLICABLE") return "NOT_APPLICABLE";
  if (i.expiryDate && (i.status === "APPROVED" || i.status === "RENEWAL_DUE" || i.status === "EXPIRED")) {
    if (i.expiryDate < today) return "EXPIRED";
    if (i.status === "APPROVED" && i.expiryDate <= addDays(today, RENEWAL_WINDOW_DAYS)) return "RENEWAL_DUE";
  }
  return i.status;
}

export const daysToExpiry = (i: { expiryDate: YMD | null }, today: YMD): number | null => (i.expiryDate ? diffDays(today, i.expiryDate) : null);

export interface ComplianceCounts { expired: number; expiringSoon: number; pendingApplications: number; documentsRequired: number; notStarted: number; inspectionsSoon: number; toConfirm: number }

export function complianceCounts(items: ComplianceLike[], today: YMD): ComplianceCounts {
  const c: ComplianceCounts = { expired: 0, expiringSoon: 0, pendingApplications: 0, documentsRequired: 0, notStarted: 0, inspectionsSoon: 0, toConfirm: 0 };
  for (const i of items.filter((x) => !x.archived)) {
    const s = effectiveStatus(i, today);
    if (s === "NOT_APPLICABLE") continue;
    if (i.applicability === "TO_CONFIRM") c.toConfirm++;
    if (s === "EXPIRED") c.expired++;
    else if (s === "RENEWAL_DUE") c.expiringSoon++;
    else if (s === "APPLICATION_SUBMITTED" || s === "UNDER_REVIEW") c.pendingApplications++;
    else if (s === "DOCUMENTS_REQUIRED") c.documentsRequired++;
    else if (s === "NOT_STARTED") c.notStarted++;
    if (i.nextInspectionDate && i.nextInspectionDate >= today && i.nextInspectionDate <= addDays(today, 30)) c.inspectionsSoon++;
  }
  return c;
}

export const STATUS_LABEL: Record<ComplianceStatus, string> = {
  NOT_STARTED: "Not started", DOCUMENTS_REQUIRED: "Documents required", APPLICATION_SUBMITTED: "Application submitted",
  UNDER_REVIEW: "Under review", APPROVED: "Approved", RENEWAL_DUE: "Renewal due", EXPIRED: "Expired", NOT_APPLICABLE: "Not applicable",
};

export const CATEGORY_LABEL: Record<ComplianceCategory, string> = {
  TOURISM_REGISTRATION: "Tourism registration",
  ACCOMMODATION_CLASSIFICATION: "Homestay / guesthouse / hostel classification",
  FSSAI: "FSSAI",
  LOCAL_BODY: "Local-body permissions",
  BUILDING_APPROVAL: "Building approval and completion documents",
  FIRE_SAFETY: "Fire safety",
  POLLUTION_CONTROL: "Pollution Control Board",
  GST: "GST",
  SHOPS_LABOUR: "Shops and Establishments / labour requirements",
  INSURANCE: "Insurance",
  ELECTRICAL_SAFETY: "Electrical safety",
  GENERATOR_MAINTENANCE: "Generator maintenance",
  EMPLOYEE_DOCUMENTATION: "Employee documentation",
  GUEST_RECORDS: "Guest record processes",
  OTHER: "Other permits",
};

/** Starter checklist: one item per category, all "To confirm". The app does NOT assert any of them is mandatory for you. */
export const STARTER_ITEMS: { category: ComplianceCategory; name: string }[] = (Object.keys(CATEGORY_LABEL) as ComplianceCategory[]).map((category) => ({ category, name: CATEGORY_LABEL[category] }));
