/**
 * Lease clause CHECKLIST. A management aid for what to look for and negotiate — not a legal opinion.
 * Nothing here marks a lease "compliant"; have a lawyer review the actual document.
 */
export const LEASE_CLAUSES = [
  { key: "guest_accommodation", label: "Guest accommodation permitted", hint: "Does the lease allow paying guests to stay?" },
  { key: "dormitory", label: "Dormitory operation permitted", hint: "Shared sleeping with multiple unrelated guests." },
  { key: "public_restaurant", label: "Public restaurant operation permitted", hint: "Serving outside customers, not just residents." },
  { key: "terrace_cafe", label: "Terrace café use permitted", hint: "Use of terrace / open areas for seating." },
  { key: "signage", label: "Signage permitted", hint: "Boards, hoardings, branding on the building." },
  { key: "renovations", label: "Renovations / alterations permitted", hint: "Scope, approval process and restoration obligations." },
  { key: "licence_cooperation", label: "Landlord cooperation with licence applications", hint: "NOCs, signatures, documents needed by authorities." },
  { key: "building_documents", label: "Landlord's building-document obligations", hint: "Completion / occupancy / approvals the owner must provide." },
  { key: "deposit_refund", label: "Security-deposit refund terms", hint: "Conditions, deductions and timeline." },
  { key: "remove_movables", label: "Tenant may remove movable equipment", hint: "Furniture, kitchen equipment on exit." },
  { key: "structural_repairs", label: "Structural repair responsibility", hint: "Who pays for roof, walls, drainage, retaining structures." },
  { key: "force_majeure", label: "Force majeure / property unavailability", hint: "Landslide, flood, snow, road closure; rent abatement." },
] as const;

export type ClauseKey = (typeof LEASE_CLAUSES)[number]["key"];
export const CLAUSE_KEYS: string[] = LEASE_CLAUSES.map((c) => c.key);
