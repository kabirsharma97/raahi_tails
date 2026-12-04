import { z, pctStr, text } from "@/lib/zod";

export const taxRateSchema = z.object({
  name: text(60),
  ratePercent: pctStr,
  treatment: z.enum(["TAXABLE", "EXEMPT", "NIL_RATED", "ZERO_RATED", "NON_GST"]),
});
export type TaxRateInput = z.infer<typeof taxRateSchema>;
export const TREATMENT_LABEL = { TAXABLE: "Taxable", EXEMPT: "Exempt", NIL_RATED: "Nil-rated", ZERO_RATED: "Zero-rated", NON_GST: "Outside GST" } as const;
