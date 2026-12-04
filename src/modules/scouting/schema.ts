import { z, text, optText, optMoneyStr, optIntStr, optPctStr, decStr, optEmail, optUrl, optLat, optLng } from "@/lib/zod";

const tri = z.enum(["YES", "NO", "UNKNOWN"]);

export const candidateSchema = z.object({
  name: text(120),
  status: z.enum(["PROSPECT", "SHORTLISTED", "NEGOTIATING", "SELECTED", "REJECTED"]),
  location: optText(200), district: optText(80), mapsUrl: optUrl, latitude: optLat, longitude: optLng,
  contactName: optText(120), contactRole: z.enum(["", "owner", "broker"]), contactPhone: optText(30), contactEmail: optEmail,
  askingMonthlyRent: optMoneyStr, securityDeposit: optMoneyStr, brokerage: optMoneyStr, advanceRentMonths: decStr,
  leaseDurationMonths: optIntStr, lockInMonths: optIntStr, noticePeriodMonths: optIntStr, annualEscalationPct: optPctStr, estimatedSetupCost: optMoneyStr,
  privateRooms: optIntStr, apartments: optIntStr, dormitories: optIntStr, dormBeds: optIntStr, bathrooms: optIntStr,
  restaurantAreaSqft: optIntStr, restaurantSeats: optIntStr, parkingCapacity: optIntStr, generatorKva: decStr,
  terrace: tri, water: tri, internet: tri,
  existingFurniture: optText(1000), existingKitchenEquipment: optText(1000),
  condition: z.enum(["UNKNOWN", "EXCELLENT", "GOOD", "FAIR", "POOR"]),
  tourismRegistrationClaim: tri, tourismRegistrationNotes: optText(1000),
  buildingApprovalsClaim: tri, buildingApprovalsNotes: optText(1000),
  ownerReasonForLeasing: optText(1000), notes: optText(4000),
});
export type CandidateInput = z.infer<typeof candidateSchema>;

export const flagSchema = z.object({ severity: z.enum(["CRITICAL", "WARNING"]), title: text(200), detail: optText(1000) });
export type FlagInput = z.infer<typeof flagSchema>;

export const scoreEntrySchema = z.object({ criterionId: z.string().min(1), score: z.string().regex(/^(\d|10)?$/, "0–10"), rationale: optText(500) });
export const scoresSchema = z.object({ entries: z.array(scoreEntrySchema).max(50) });
export type ScoresInput = z.infer<typeof scoresSchema>;

export const criteriaSchema = z.object({
  entries: z.array(z.object({ id: z.string().min(1), label: text(80), weight: z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a weight"), active: z.boolean() })).max(30),
});
export type CriteriaInput = z.infer<typeof criteriaSchema>;
export const newCriterionSchema = z.object({ label: text(80), weight: z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a weight"), description: optText(300) });
export type NewCriterionInput = z.infer<typeof newCriterionSchema>;

export const defaults: CandidateInput = {
  name: "", status: "PROSPECT", location: "", district: "", mapsUrl: "", latitude: "", longitude: "",
  contactName: "", contactRole: "", contactPhone: "", contactEmail: "",
  askingMonthlyRent: "", securityDeposit: "", brokerage: "", advanceRentMonths: "", leaseDurationMonths: "", lockInMonths: "", noticePeriodMonths: "", annualEscalationPct: "", estimatedSetupCost: "",
  privateRooms: "", apartments: "", dormitories: "", dormBeds: "", bathrooms: "", restaurantAreaSqft: "", restaurantSeats: "", parkingCapacity: "", generatorKva: "",
  terrace: "UNKNOWN", water: "UNKNOWN", internet: "UNKNOWN", existingFurniture: "", existingKitchenEquipment: "", condition: "UNKNOWN",
  tourismRegistrationClaim: "UNKNOWN", tourismRegistrationNotes: "", buildingApprovalsClaim: "UNKNOWN", buildingApprovalsNotes: "", ownerReasonForLeasing: "", notes: "",
};
