import { z, text, optText, moneyStr, dateStr } from "@/lib/zod";

const positive = moneyStr.refine((v) => Number(v) > 0, "Must be greater than zero");
const qty = z.string().trim().regex(/^\d{1,9}(\.\d{1,3})?$/, "Enter a quantity, up to 3 decimals").refine((v) => Number(v) > 0, "Must be greater than zero");

export const menuItemSchema = z.object({ name: text(100), category: text(60), price: positive, priceBasis: z.enum(["EXCLUSIVE", "INCLUSIVE"]), taxRateId: z.string() });
export type MenuItemInput = z.infer<typeof menuItemSchema>;

export const recipeSchema = z.object({ lines: z.array(z.object({ itemId: z.string().min(1, "Choose an ingredient"), quantity: qty })).max(30) });
export type RecipeInput = z.infer<typeof recipeSchema>;

export const saleSchema = z.object({
  date: dateStr, paymentAccountId: z.string().min(1, "Choose how it was paid"), note: optText(200),
  lines: z.array(z.object({ menuItemId: z.string().min(1, "Choose an item"), quantity: z.string().trim().regex(/^\d{1,4}$/, "Whole number").refine((v) => Number(v) > 0, "At least 1") })).min(1, "Add at least one item").max(40),
});
export type SaleInput = z.infer<typeof saleSchema>;
export const voidSchema = z.object({ reason: text(300) });
export type VoidInput = z.infer<typeof voidSchema>;
