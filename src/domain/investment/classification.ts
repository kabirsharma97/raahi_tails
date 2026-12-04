/**
 * Default accounting treatment for each setup category. These are DEFAULTS the user may override per
 * expense (e.g. a small electrical repair is an expense, a rewiring is a capital improvement). They are
 * accounting conventions, not tax advice; confirm with your accountant.
 */
import type { AccountingClass, SetupCategory } from "@prisma/client";

export const SETUP_CATEGORIES: { value: SetupCategory; label: string }[] = [
  { value: "SECURITY_DEPOSIT", label: "Refundable security deposit" },
  { value: "RENT_ADVANCE", label: "Rent paid in advance" },
  { value: "RENOVATION", label: "Renovation" },
  { value: "FURNITURE", label: "Furniture" },
  { value: "BEDS_MATTRESSES", label: "Beds and mattresses" },
  { value: "KITCHEN_EQUIPMENT", label: "Kitchen equipment" },
  { value: "ELECTRICAL", label: "Electrical" },
  { value: "PLUMBING", label: "Plumbing" },
  { value: "INTERNET_CCTV", label: "Internet and CCTV" },
  { value: "LEGAL_PROFESSIONAL", label: "Legal and professional" },
  { value: "LICENCES_REGISTRATIONS", label: "Licences and registrations" },
  { value: "BRANDING_SIGNAGE", label: "Branding and signage" },
  { value: "INITIAL_INVENTORY", label: "Initial inventory" },
  { value: "MARKETING", label: "Marketing" },
  { value: "CONTINGENCY", label: "Contingency" },
];

export const CLASS_LABEL: Record<AccountingClass, string> = {
  DEPOSIT_ASSET: "Asset: refundable deposit",
  PREPAID_ASSET: "Asset: prepaid rent",
  FIXED_ASSET: "Asset: depreciated",
  INVENTORY_ASSET: "Asset: inventory",
  EXPENSE: "Expense (pre-opening)",
};

const DEFAULT_CLASS: Record<SetupCategory, AccountingClass> = {
  SECURITY_DEPOSIT: "DEPOSIT_ASSET",
  RENT_ADVANCE: "PREPAID_ASSET",
  RENOVATION: "FIXED_ASSET",
  FURNITURE: "FIXED_ASSET",
  BEDS_MATTRESSES: "FIXED_ASSET",
  KITCHEN_EQUIPMENT: "FIXED_ASSET",
  ELECTRICAL: "FIXED_ASSET",
  PLUMBING: "FIXED_ASSET",
  INTERNET_CCTV: "FIXED_ASSET",
  LEGAL_PROFESSIONAL: "EXPENSE",
  LICENCES_REGISTRATIONS: "EXPENSE",
  BRANDING_SIGNAGE: "FIXED_ASSET",
  INITIAL_INVENTORY: "INVENTORY_ASSET",
  MARKETING: "EXPENSE",
  CONTINGENCY: "EXPENSE",
};
export function defaultAccountingClass(c: SetupCategory): AccountingClass {
  return DEFAULT_CLASS[c];
}

/** Default useful life in months for depreciable categories. An ASSUMPTION the user can edit. */
const DEFAULT_LIFE: Partial<Record<SetupCategory, number>> = {
  RENOVATION: 60, FURNITURE: 60, BEDS_MATTRESSES: 36, KITCHEN_EQUIPMENT: 60,
  ELECTRICAL: 60, PLUMBING: 60, INTERNET_CCTV: 36, BRANDING_SIGNAGE: 36,
};
export function defaultUsefulLifeMonths(c: SetupCategory): number {
  return DEFAULT_LIFE[c] ?? 60;
}

export const CATEGORY_LABEL = Object.fromEntries(SETUP_CATEGORIES.map((c) => [c.value, c.label])) as Record<SetupCategory, string>;
