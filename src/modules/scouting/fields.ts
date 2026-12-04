import type { Section } from "@/components/forms/entity-form";

const TRI = [{ value: "UNKNOWN", label: "Unknown" }, { value: "YES", label: "Yes" }, { value: "NO", label: "No" }];
export const STATUS_OPTIONS = [
  { value: "PROSPECT", label: "Prospect" }, { value: "SHORTLISTED", label: "Shortlisted" }, { value: "NEGOTIATING", label: "Negotiating" },
  { value: "SELECTED", label: "Selected" }, { value: "REJECTED", label: "Rejected" },
];

export const candidateSections: Section[] = [
  { title: "Basics", fields: [
    { name: "name", label: "Property name", span: 2 },
    { name: "status", label: "Status", type: "select", options: STATUS_OPTIONS },
    { name: "location", label: "Location / address", span: 2 },
    { name: "district", label: "District" },
    { name: "mapsUrl", label: "Google Maps link", type: "url", span: 2, placeholder: "https://maps.google.com/..." },
    { name: "latitude", label: "Latitude", type: "decimal" }, { name: "longitude", label: "Longitude", type: "decimal" },
  ] },
  { title: "Owner / broker contact", fields: [
    { name: "contactName", label: "Name" },
    { name: "contactRole", label: "Role", type: "select", options: [{ value: "", label: "—" }, { value: "owner", label: "Owner" }, { value: "broker", label: "Broker" }] },
    { name: "contactPhone", label: "Phone", type: "tel" }, { name: "contactEmail", label: "Email", type: "email" },
  ] },
  { title: "Commercial terms (as quoted)", description: "These are the asking terms, not agreed terms.", fields: [
    { name: "askingMonthlyRent", label: "Asking monthly rent", type: "money" },
    { name: "securityDeposit", label: "Security deposit", type: "money" },
    { name: "brokerage", label: "Brokerage", type: "money" },
    { name: "advanceRentMonths", label: "Advance rent (months)", type: "decimal" },
    { name: "leaseDurationMonths", label: "Lease duration (months)", type: "int" },
    { name: "lockInMonths", label: "Lock-in (months)", type: "int" },
    { name: "noticePeriodMonths", label: "Notice period (months)", type: "int" },
    { name: "annualEscalationPct", label: "Annual rent escalation", type: "pct" },
    { name: "estimatedSetupCost", label: "Your estimate of set-up cost", type: "money", hint: "An assumption for comparison, not a quote." },
  ] },
  { title: "Capacity and facilities", fields: [
    { name: "privateRooms", label: "Private rooms", type: "int" }, { name: "apartments", label: "Apartments", type: "int" },
    { name: "dormitories", label: "Dormitories", type: "int" }, { name: "dormBeds", label: "Dorm beds", type: "int" }, { name: "bathrooms", label: "Bathrooms", type: "int" },
    { name: "restaurantAreaSqft", label: "Restaurant area (sq ft)", type: "int" }, { name: "restaurantSeats", label: "Restaurant seating", type: "int" },
    { name: "terrace", label: "Terrace available", type: "select", options: TRI },
    { name: "parkingCapacity", label: "Parking (vehicles)", type: "int" }, { name: "generatorKva", label: "Generator (kVA)", type: "decimal" },
    { name: "water", label: "Water available", type: "select", options: TRI }, { name: "internet", label: "Internet available", type: "select", options: TRI },
    { name: "condition", label: "Property condition", type: "select", options: [{ value: "UNKNOWN", label: "Unknown" }, { value: "EXCELLENT", label: "Excellent" }, { value: "GOOD", label: "Good" }, { value: "FAIR", label: "Fair" }, { value: "POOR", label: "Poor" }] },
    { name: "existingFurniture", label: "Existing furniture", type: "textarea", span: 3 },
    { name: "existingKitchenEquipment", label: "Existing kitchen equipment", type: "textarea", span: 3 },
  ] },
  { title: "What the owner states (not verified)", description: "Record claims here. They are prompts to verify with documents and the authorities, never confirmation.", fields: [
    { name: "tourismRegistrationClaim", label: "Owner says a tourism registration exists", type: "select", options: TRI },
    { name: "tourismRegistrationNotes", label: "Details", type: "textarea", span: 2 },
    { name: "buildingApprovalsClaim", label: "Owner says building approvals exist", type: "select", options: TRI },
    { name: "buildingApprovalsNotes", label: "Details", type: "textarea", span: 2 },
    { name: "ownerReasonForLeasing", label: "Owner's reason for leasing", type: "textarea", span: 3 },
    { name: "notes", label: "Notes", type: "textarea", span: 3 },
  ] },
];
