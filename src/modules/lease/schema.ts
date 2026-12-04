import { z, text, optText, moneyStr, optMoneyStr, optPctStr, intStr, dateStr, optEmail } from "@/lib/zod";
import { CLAUSE_KEYS } from "@/domain/lease/clauses";

export const leaseSchema = z.object({
  status: z.enum(["DRAFT", "ACTIVE", "EXPIRED", "TERMINATED"]),
  candidateId: z.string(),
  landlordName: text(120), landlordPhone: optText(30), landlordEmail: optEmail, landlordAddress: optText(300), premises: optText(1000),
  monthlyRent: moneyStr.refine((v) => Number(v) > 0, "Must be greater than zero"),
  securityDeposit: optMoneyStr,
  rentFrequency: z.enum(["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"]),
  rentDueDay: intStr.refine((v) => Number(v) >= 1 && Number(v) <= 31, "Day of month, 1–31"),
  commencementDate: dateStr, expiryDate: dateStr,
  lockInMonths: intStr, noticePeriodMonths: intStr,
  escalationPct: optPctStr, escalationEveryMonths: intStr.refine((v) => Number(v) >= 1, "At least 1 month"),
  escalationClause: optText(2000), renewalOptions: optText(2000), permittedActivities: optText(2000), terminationClauses: optText(2000),
  disasterClauses: optText(2000), depositRefundConditions: optText(2000), notes: optText(4000),
}).superRefine((v, ctx) => {
  if (v.commencementDate && v.expiryDate && v.expiryDate <= v.commencementDate) ctx.addIssue({ code: "custom", path: ["expiryDate"], message: "Expiry must be after commencement" });
});
export type LeaseInput = z.infer<typeof leaseSchema>;

export const clausesSchema = z.object({
  entries: z.array(z.object({
    clauseKey: z.string().refine((k) => CLAUSE_KEYS.includes(k), "Unknown clause"),
    status: z.enum(["NOT_REVIEWED", "PRESENT", "ABSENT", "NEEDS_NEGOTIATION", "NOT_APPLICABLE"]),
    reference: optText(100), notes: optText(1000),
  })).max(40),
});
export type ClausesInput = z.infer<typeof clausesSchema>;
