import { z, text, optText, moneyStr, optMoneyStr, optPctStr, optIntStr, dateStr, optDateStr, optEmail } from "@/lib/zod";

const positiveMoney = moneyStr.refine((v) => Number(v) > 0, "Must be greater than zero");
const category = z.enum(["SECURITY_DEPOSIT", "RENT_ADVANCE", "RENOVATION", "FURNITURE", "BEDS_MATTRESSES", "KITCHEN_EQUIPMENT", "ELECTRICAL", "PLUMBING", "INTERNET_CCTV", "LEGAL_PROFESSIONAL", "LICENCES_REGISTRATIONS", "BRANDING_SIGNAGE", "INITIAL_INVENTORY", "MARKETING", "CONTINGENCY"]);

export const partnerSchema = z.object({ name: text(100), email: optEmail, phone: optText(30), agreementNote: optText(2000) });
export type PartnerInput = z.infer<typeof partnerSchema>;

export const fundingSchema = z.object({
  kind: z.enum(["OWNER_CONTRIBUTION", "PARTNER_CONTRIBUTION", "PERSONAL_CAPITAL_ALLOCATION", "LOAN", "OTHER"]),
  partnerId: z.string(),
  label: text(120),
  committedAmount: positiveMoney,
  expectedDate: optDateStr,
  personalNote: optText(500),
  notes: optText(1000),
  lender: optText(120), annualInterestPct: optPctStr, tenureMonths: optIntStr, firstEmiDate: optDateStr,
}).superRefine((v, ctx) => {
  if (v.kind === "PARTNER_CONTRIBUTION" && !v.partnerId) ctx.addIssue({ code: "custom", path: ["partnerId"], message: "Choose the partner" });
  if (v.kind === "LOAN") {
    if (!v.lender) ctx.addIssue({ code: "custom", path: ["lender"], message: "Enter the lender" });
    if (!v.annualInterestPct) ctx.addIssue({ code: "custom", path: ["annualInterestPct"], message: "Enter the interest rate" });
    if (!v.tenureMonths || Number(v.tenureMonths) < 1) ctx.addIssue({ code: "custom", path: ["tenureMonths"], message: "Enter the tenure in months" });
  }
});
export type FundingInput = z.infer<typeof fundingSchema>;

export const receiptSchema = z.object({ fundingSourceId: z.string().min(1, "Choose a source"), date: dateStr, amount: positiveMoney, accountId: z.string().min(1, "Choose the account that received the money") });
export type ReceiptInput = z.infer<typeof receiptSchema>;

export const budgetSchema = z.object({ lines: z.array(z.object({ category, plannedAmount: optMoneyStr })).max(20) });
export type BudgetInput = z.infer<typeof budgetSchema>;

export const expenseSchema = z.object({
  date: dateStr,
  category,
  description: text(200),
  vendor: optText(120), reference: optText(80), notes: optText(1000),
  enteredAmount: positiveMoney,
  priceBasis: z.enum(["EXCLUSIVE", "INCLUSIVE"]),
  supply: z.enum(["INTRA_STATE", "INTER_STATE"]),
  taxRateId: z.string(),
  itcEligible: z.boolean(),
  accountingClass: z.enum(["DEPOSIT_ASSET", "PREPAID_ASSET", "FIXED_ASSET", "INVENTORY_ASSET", "EXPENSE"]),
  paymentAccountId: z.string().min(1, "Choose the account that paid"),
  usefulLifeMonths: optIntStr, inServiceDate: optDateStr, salvageValue: optMoneyStr,
}).superRefine((v, ctx) => {
  if (v.accountingClass === "FIXED_ASSET" && (!v.usefulLifeMonths || Number(v.usefulLifeMonths) < 1)) ctx.addIssue({ code: "custom", path: ["usefulLifeMonths"], message: "Useful life (months) is required for assets" });
});
export type ExpenseInput = z.infer<typeof expenseSchema>;

export const voidSchema = z.object({ reason: text(300) });
export type VoidInput = z.infer<typeof voidSchema>;

export const assetSchema = z.object({ usefulLifeMonths: z.string().regex(/^\d{1,4}$/, "Enter months").refine((v) => Number(v) >= 1, "At least 1"), inServiceDate: optDateStr, salvageValue: optMoneyStr });
export type AssetInput = z.infer<typeof assetSchema>;

export const expenseEditSchema = z.intersection(expenseSchema, voidSchema);
export type ExpenseEditInput = z.infer<typeof expenseEditSchema>;
