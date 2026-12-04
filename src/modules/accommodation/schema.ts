import { z, text, optText, moneyStr, intStr, dateStr } from "@/lib/zod";

export const unitTypeSchema = z.object({
  name: text(80), kind: z.enum(["ROOM", "APARTMENT", "DORM_BED"]), baseRate: moneyStr,
  maxOccupancy: intStr.refine((v) => Number(v) >= 1 && Number(v) <= 50, "1–50"), taxRateId: z.string(), description: optText(500),
});
export type UnitTypeInput = z.infer<typeof unitTypeSchema>;

export const unitSchema = z.object({ typeId: text(64), code: text(30), floor: optText(30), notes: optText(500) });
export type UnitInput = z.infer<typeof unitSchema>;

export const unitStatusSchema = z.object({ status: z.enum(["AVAILABLE", "OCCUPIED", "CLEANING", "MAINTENANCE", "OUT_OF_SERVICE"]) });

export const blockSchema = z.object({ unitId: text(64), startDate: dateStr, endDate: dateStr, reason: text(200) })
  .refine((v) => v.endDate > v.startDate, { path: ["endDate"], message: "End must be after start" });
export type BlockInput = z.infer<typeof blockSchema>;
