import type { Section } from "@/components/forms/entity-form";

export const leaseSections: Section[] = [
  { title: "Status", description: "Rent, expiry and notice reminders are generated only while the lease is Active.", fields: [
    { name: "status", label: "Lease status", type: "select", options: [{ value: "DRAFT", label: "Draft / under negotiation" }, { value: "ACTIVE", label: "Active" }, { value: "EXPIRED", label: "Expired" }, { value: "TERMINATED", label: "Terminated" }] },
  ] },
  { title: "Landlord and premises", fields: [
    { name: "landlordName", label: "Landlord name" }, { name: "landlordPhone", label: "Phone", type: "tel" }, { name: "landlordEmail", label: "Email", type: "email" },
    { name: "landlordAddress", label: "Landlord address", span: 3 }, { name: "premises", label: "Property details / demised premises", type: "textarea", span: 3 },
  ] },
  { title: "Money and dates", fields: [
    { name: "monthlyRent", label: "Monthly rent", type: "money" }, { name: "securityDeposit", label: "Security deposit", type: "money" },
    { name: "rentFrequency", label: "Rent payment frequency", type: "select", options: [{ value: "MONTHLY", label: "Monthly" }, { value: "QUARTERLY", label: "Quarterly" }, { value: "HALF_YEARLY", label: "Half-yearly" }, { value: "YEARLY", label: "Yearly" }] },
    { name: "rentDueDay", label: "Rent due day of month", type: "int", hint: "Days beyond a month's length fall on its last day." },
    { name: "commencementDate", label: "Lease commencement", type: "date" }, { name: "expiryDate", label: "Lease expiry (last day)", type: "date" },
    { name: "lockInMonths", label: "Lock-in (months)", type: "int" }, { name: "noticePeriodMonths", label: "Notice period (months)", type: "int" },
    { name: "escalationPct", label: "Rent escalation (%)", type: "pct" }, { name: "escalationEveryMonths", label: "Escalate every (months)", type: "int", hint: "Compounds at each step." },
  ] },
  { title: "Terms as written in the lease", description: "Paste or summarise the relevant wording. Keep the signed document in the Documents section.", fields: [
    { name: "escalationClause", label: "Escalation clause", type: "textarea", span: 3 }, { name: "renewalOptions", label: "Renewal options", type: "textarea", span: 3 },
    { name: "permittedActivities", label: "Permitted activities", type: "textarea", span: 3 }, { name: "terminationClauses", label: "Termination clauses", type: "textarea", span: 3 },
    { name: "disasterClauses", label: "Disaster-related clauses", type: "textarea", span: 3 }, { name: "depositRefundConditions", label: "Deposit refund conditions", type: "textarea", span: 3 },
    { name: "notes", label: "Notes", type: "textarea", span: 3 },
  ] },
];
