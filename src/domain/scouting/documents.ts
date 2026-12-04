/** Documents worth collecting for each candidate. Having a file is NOT verification of its validity. */
export const REQUIRED_DOCS = [
  { type: "ownership_title", label: "Ownership / title documents", core: true },
  { type: "building_completion", label: "Building completion / occupancy documents", core: true },
  { type: "building_plan", label: "Sanctioned building plan", core: false },
  { type: "local_body_noc", label: "Local-body NOC / property-tax receipts", core: false },
  { type: "electricity_bill", label: "Latest electricity bill", core: false },
  { type: "tourism_registration", label: "Existing tourism registration (if any)", core: false },
  { type: "fire_safety", label: "Fire-safety documents (if any)", core: false },
  { type: "lease_draft", label: "Draft lease / rent agreement", core: false },
  { type: "site_photos", label: "Site photographs", core: false },
] as const;

export type DocType = (typeof REQUIRED_DOCS)[number]["type"];
export const DOC_TYPES: string[] = REQUIRED_DOCS.map((d) => d.type);

export function missingDocuments(uploadedTypes: Iterable<string | null>, notApplicable: string[]) {
  const have = new Set(uploadedTypes);
  const na = new Set(notApplicable);
  return REQUIRED_DOCS.filter((d) => !have.has(d.type) && !na.has(d.type));
}
