import type { CandidateProperty } from "@prisma/client";
import { defaults, type CandidateInput } from "./schema";

const s = (v: { toFixed: () => string } | number | string | null | undefined): string => (v === null || v === undefined ? "" : typeof v === "object" ? v.toFixed() : String(v));

/** DB row → form strings. */
export function candidateFormDefaults(c: CandidateProperty): CandidateInput {
  return {
    ...defaults,
    name: c.name, status: c.status, location: s(c.location), district: s(c.district), mapsUrl: s(c.mapsUrl), latitude: s(c.latitude), longitude: s(c.longitude),
    contactName: s(c.contactName), contactRole: (c.contactRole === "owner" || c.contactRole === "broker" ? c.contactRole : ""), contactPhone: s(c.contactPhone), contactEmail: s(c.contactEmail),
    askingMonthlyRent: s(c.askingMonthlyRent), securityDeposit: s(c.securityDeposit), brokerage: s(c.brokerage), advanceRentMonths: s(c.advanceRentMonths),
    leaseDurationMonths: s(c.leaseDurationMonths), lockInMonths: s(c.lockInMonths), noticePeriodMonths: s(c.noticePeriodMonths), annualEscalationPct: s(c.annualEscalationPct), estimatedSetupCost: s(c.estimatedSetupCost),
    privateRooms: s(c.privateRooms), apartments: s(c.apartments), dormitories: s(c.dormitories), dormBeds: s(c.dormBeds), bathrooms: s(c.bathrooms),
    restaurantAreaSqft: s(c.restaurantAreaSqft), restaurantSeats: s(c.restaurantSeats), parkingCapacity: s(c.parkingCapacity), generatorKva: s(c.generatorKva),
    terrace: c.terrace, water: c.water, internet: c.internet, existingFurniture: s(c.existingFurniture), existingKitchenEquipment: s(c.existingKitchenEquipment), condition: c.condition,
    tourismRegistrationClaim: c.tourismRegistrationClaim, tourismRegistrationNotes: s(c.tourismRegistrationNotes), buildingApprovalsClaim: c.buildingApprovalsClaim, buildingApprovalsNotes: s(c.buildingApprovalsNotes),
    ownerReasonForLeasing: s(c.ownerReasonForLeasing), notes: s(c.notes),
  };
}
