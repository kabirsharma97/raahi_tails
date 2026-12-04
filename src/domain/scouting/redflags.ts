/**
 * Automatic red flags. They are PROMPTS TO INVESTIGATE, worded as "unverified"/"not confirmed", never as a legal conclusion.
 * Thresholds are review triggers, not legal or market standards; adjust them here.
 */
import { dec, safeDiv, type DecimalInput } from "../money";
import { missingDocuments } from "./documents";
import type { FlagSeverity } from "@prisma/client";

export const THRESHOLDS = { highDepositMonths: 6, highEscalationPct: 10, lowDisasterScore: 4 } as const;

export interface RedFlagInput {
  askingMonthlyRent?: DecimalInput | null;
  securityDeposit?: DecimalInput | null;
  annualEscalationPct?: DecimalInput | null;
  leaseDurationMonths?: number | null;
  lockInMonths?: number | null;
  generatorKva?: DecimalInput | null;
  water: "YES" | "NO" | "UNKNOWN";
  internet: "YES" | "NO" | "UNKNOWN";
  condition: "EXCELLENT" | "GOOD" | "FAIR" | "POOR" | "UNKNOWN";
  tourismRegistrationClaim: "YES" | "NO" | "UNKNOWN";
  buildingApprovalsClaim: "YES" | "NO" | "UNKNOWN";
  uploadedDocTypes: (string | null)[];
  docsNotApplicable: string[];
  disasterRiskScore?: number;
}

export interface AutoFlag { code: string; severity: FlagSeverity; title: string; detail: string }

export function autoRedFlags(p: RedFlagInput): AutoFlag[] {
  const f: AutoFlag[] = [];
  if (p.buildingApprovalsClaim === "NO") f.push({ code: "approvals_no", severity: "CRITICAL", title: "Owner states there are no building approvals", detail: "Do not rely on this property for guest accommodation until your own advisor has reviewed the position." });
  else if (p.buildingApprovalsClaim === "UNKNOWN") f.push({ code: "approvals_unknown", severity: "WARNING", title: "Building approvals not confirmed", detail: "Ask the owner for completion / occupancy documents and verify with the local authority." });
  if (p.tourismRegistrationClaim === "UNKNOWN") f.push({ code: "tourism_unknown", severity: "WARNING", title: "Tourism registration status unknown", detail: "Unverified. Registration requirements depend on the activity and the state rules; confirm with the authority." });
  const missing = missingDocuments(p.uploadedDocTypes, p.docsNotApplicable);
  const core = missing.filter((d) => d.core);
  if (core.length) f.push({ code: "core_docs_missing", severity: "CRITICAL", title: `Key documents missing: ${core.map((d) => d.label).join("; ")}`, detail: "No file has been uploaded for these." });
  if (p.water === "NO") f.push({ code: "no_water", severity: "CRITICAL", title: "No water availability reported", detail: "Water supply is essential for a guesthouse and café." });
  if (p.water === "UNKNOWN") f.push({ code: "water_unknown", severity: "WARNING", title: "Water availability not recorded", detail: "Check source, seasonal reliability and storage." });
  if (p.internet === "NO") f.push({ code: "no_internet", severity: "WARNING", title: "No internet reported", detail: "Guests and booking operations depend on connectivity." });
  if (!p.generatorKva || dec(p.generatorKva).isZero()) f.push({ code: "no_generator", severity: "WARNING", title: "No generator capacity recorded", detail: "Power cuts are common in remote areas." });
  if (p.condition === "POOR") f.push({ code: "poor_condition", severity: "WARNING", title: "Property condition reported as poor", detail: "Get a structural / electrical / plumbing inspection and a renovation estimate." });
  const depMonths = safeDiv(p.securityDeposit ?? 0, p.askingMonthlyRent ?? 0);
  if (depMonths && depMonths.greaterThan(THRESHOLDS.highDepositMonths)) f.push({ code: "high_deposit", severity: "WARNING", title: `Security deposit is ${depMonths.toFixed(1)} months of rent`, detail: "Check the refund conditions and timeline carefully." });
  if (p.annualEscalationPct && dec(p.annualEscalationPct).greaterThan(THRESHOLDS.highEscalationPct)) f.push({ code: "high_escalation", severity: "WARNING", title: `Annual escalation of ${dec(p.annualEscalationPct).toString()}%`, detail: "Model the rent over the full lease term." });
  if (p.leaseDurationMonths && p.lockInMonths && p.lockInMonths >= p.leaseDurationMonths) f.push({ code: "full_lock_in", severity: "WARNING", title: "Lock-in covers the entire lease term", detail: "You cannot exit early without liability." });
  if (p.disasterRiskScore !== undefined && p.disasterRiskScore <= THRESHOLDS.lowDisasterScore) f.push({ code: "disaster_risk", severity: "CRITICAL", title: `Natural-disaster risk rated ${p.disasterRiskScore}/10 (10 = safest)`, detail: "Check landslide, flood and snow-load exposure and insurance availability." });
  return f.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "CRITICAL" ? -1 : 1));
}
