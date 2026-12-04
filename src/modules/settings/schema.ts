import { z } from "zod";

export const propertySettingsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  district: z.string().trim().max(80).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  minCashReserve: z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, "Enter a valid INR amount, e.g. 150000 or 150000.50"),
});
export type PropertySettingsInput = z.infer<typeof propertySettingsSchema>;
