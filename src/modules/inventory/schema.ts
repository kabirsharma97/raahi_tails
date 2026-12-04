import { z, text, optText, moneyStr, dateStr } from "@/lib/zod";

const qty = z.string().trim().regex(/^\d{1,9}(\.\d{1,3})?$/, "Enter a quantity, up to 3 decimals").refine((v) => Number(v) > 0, "Must be greater than zero");
const optQty = z.string().trim().refine((v) => v === "" || /^\d{1,9}(\.\d{1,3})?$/.test(v), "Enter a quantity, up to 3 decimals");
const positive = moneyStr.refine((v) => Number(v) > 0, "Must be greater than zero");

export const itemSchema = z.object({ name: text(100), unit: text(20), category: optText(60), reorderLevel: optQty });
export type ItemInput = z.infer<typeof itemSchema>;

export const purchaseSchema = z.object({
  date: dateStr, supplier: text(120), invoiceNo: optText(60), notes: optText(500),
  itcEligible: z.boolean(), paymentAccountId: z.string().min(1, "Choose the account that paid"),
  lines: z.array(z.object({
    itemId: z.string().min(1, "Choose an item"), quantity: qty, amount: positive,
    priceBasis: z.enum(["EXCLUSIVE", "INCLUSIVE"]), supply: z.enum(["INTRA_STATE", "INTER_STATE"]), taxRateId: z.string(),
  })).min(1, "Add at least one item").max(40),
});
export type PurchaseInput = z.infer<typeof purchaseSchema>;

export const wastageSchema = z.object({ itemId: z.string().min(1, "Choose an item"), date: dateStr, quantity: qty, reason: text(200) });
export type WastageInput = z.infer<typeof wastageSchema>;

export const countSchema = z.object({ date: dateStr, notes: optText(300), lines: z.array(z.object({ itemId: z.string().min(1), counted: z.string().trim().refine((v) => v === "" || /^\d{1,9}(\.\d{1,3})?$/.test(v), "Enter a quantity") })).min(1) });
export type CountInput = z.infer<typeof countSchema>;
export const voidSchema = z.object({ reason: text(300) });
export type VoidInput = z.infer<typeof voidSchema>;
