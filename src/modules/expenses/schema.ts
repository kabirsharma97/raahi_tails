import { z, text, optText, moneyStr, dateStr } from "@/lib/zod";

const positive = moneyStr.refine((v) => Number(v) > 0, "Must be greater than zero");
export const OPEX_CATEGORIES = [
  { value: "RENT", label: "Rent" }, { value: "UTILITIES", label: "Utilities (electricity, water, internet, fuel)" },
  { value: "REPAIRS_MAINTENANCE", label: "Repairs & maintenance" }, { value: "SUPPLIES", label: "Housekeeping & operating supplies" },
  { value: "MARKETING", label: "Marketing & commissions" }, { value: "OTHER", label: "Other" },
] as const;

export const opexSchema = z.object({
  date: dateStr,
  category: z.enum(["RENT", "UTILITIES", "REPAIRS_MAINTENANCE", "SUPPLIES", "MARKETING", "OTHER"]),
  description: text(200),
  vendor: optText(120), reference: optText(80), notes: optText(1000),
  enteredAmount: positive,
  priceBasis: z.enum(["EXCLUSIVE", "INCLUSIVE"]),
  supply: z.enum(["INTRA_STATE", "INTER_STATE"]),
  taxRateId: z.string(),
  itcEligible: z.boolean(),
  paymentAccountId: z.string().min(1, "Choose the account that paid"),
});
export type OpexInput = z.infer<typeof opexSchema>;
export const reasonSchema = z.object({ reason: text(300) });
export type ReasonInput = z.infer<typeof reasonSchema>;

export const journalSchema = z.object({
  date: dateStr, description: text(200), reason: text(300),
  lines: z.array(z.object({ accountId: z.string().min(1, "Choose an account"), debit: z.string(), credit: z.string(), memo: optText(200) })).min(2, "A journal needs at least two lines").max(12),
});
export type JournalInput = z.infer<typeof journalSchema>;
