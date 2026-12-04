import { z, text, optText, moneyStr, optMoneyStr, intStr, dateStr, optDateStr, optEmail } from "@/lib/zod";

const stayLine = z.object({
  unitId: text(64), startDate: dateStr, endDate: dateStr, ratePerNight: moneyStr,
  priceBasis: z.enum(["EXCLUSIVE", "INCLUSIVE"]), supply: z.enum(["INTRA_STATE", "INTER_STATE"]), taxRateId: z.string(),
}).refine((v) => v.endDate > v.startDate, { path: ["endDate"], message: "Check-out must be after check-in" });
export type StayLineInput = z.infer<typeof stayLine>;

export const bookingSchema = z.object({
  guestName: text(120), guestPhone: optText(30), guestEmail: optEmail, nationality: optText(60),
  source: z.enum(["DIRECT", "WALK_IN", "PHONE", "WHATSAPP", "OTA", "AGENT", "OTHER"]), sourceNote: optText(80),
  adults: intStr.refine((v) => Number(v) >= 1 && Number(v) <= 50, "1–50"), children: intStr.refine((v) => Number(v) <= 50, "At most 50"),
  notes: optText(1000),
  stays: z.array(stayLine).min(1, "Choose at least one unit").max(10),
  advanceAmount: optMoneyStr, advanceAccountId: z.string(), advanceDate: optDateStr, advanceReference: optText(80),
}).superRefine((v, ctx) => {
  if (v.advanceAmount && Number(v.advanceAmount) > 0 && !v.advanceAccountId) ctx.addIssue({ code: "custom", path: ["advanceAccountId"], message: "Choose where the advance was received" });
});
export type BookingInput = z.infer<typeof bookingSchema>;

export const paymentSchema = z.object({
  amount: moneyStr.refine((v) => Number(v) > 0, "Must be more than zero"), accountId: text(64), date: dateStr, reference: optText(80), notes: optText(300),
});
export type PaymentInput = z.infer<typeof paymentSchema>;

export const cancelSchema = z.object({ reason: text(300), fee: optMoneyStr });
export type CancelInput = z.infer<typeof cancelSchema>;

export const checkoutSchema = z.object({ date: optDateStr });
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const identitySchema = z.object({ idType: text(40), idNumber: z.string().trim().min(4, "Too short").max(40) });
export type IdentityInput = z.infer<typeof identitySchema>;

export const voidPaymentSchema = z.object({ reason: text(300) });
