import { D, dec, round2, sum, type Dec, type DecimalInput } from "../money";

/** Default criteria. Weights are editable per property; 10 = best (e.g. for disaster risk, 10 = lowest risk). */
export const DEFAULT_CRITERIA = [
  { key: "location_demand", label: "Location and demand", weight: 15, description: "Tourist footfall, nearby attractions, visibility. 10 = excellent demand." },
  { key: "rental_economics", label: "Rental economics", weight: 15, description: "Rent, deposit and escalation versus achievable revenue. 10 = very favourable." },
  { key: "accommodation_capacity", label: "Accommodation capacity", weight: 10, description: "Rooms, dorm beds and bathrooms relative to your plan." },
  { key: "cafe_potential", label: "Café potential", weight: 10, description: "Seating, terrace, kitchen space, passing trade." },
  { key: "accessibility", label: "Accessibility", weight: 8, description: "Road access, parking, distance from the main road or bus stand." },
  { key: "building_condition", label: "Building condition", weight: 10, description: "Structure, damp, roof, wiring, plumbing." },
  { key: "disaster_risk", label: "Natural disaster risk", weight: 8, description: "Landslide, flood, snow load, seismic. 10 = lowest risk." },
  { key: "legal_readiness", label: "Legal readiness", weight: 10, description: "Document availability and clarity. A score is NOT an approval." },
  { key: "required_investment", label: "Required investment", weight: 7, description: "Fit-out cost needed to open. 10 = minimal." },
  { key: "operating_profitability", label: "Expected operating profitability", weight: 7, description: "Your modelled margin. 10 = strong." },
] as const;

export interface CriterionIn { id: string; weight: DecimalInput; active: boolean }

export interface WeightedScore {
  /** 0–100, one decimal; null when nothing is scored. */
  score: Dec | null;
  /** % of active weight that has been scored. A score on low coverage is provisional. */
  coveragePct: Dec;
  scored: number;
  total: number;
  missingCriterionIds: string[];
}

/** score = Σ(weight × rating) / Σ(weight of SCORED criteria) × 10. Unscored criteria don't count as zero; coverage shows the gap. */
export function weightedScore(criteria: CriterionIn[], ratings: Record<string, number | undefined>): WeightedScore {
  const active = criteria.filter((c) => c.active && dec(c.weight).greaterThan(0));
  const totalWeight = sum(active.map((c) => c.weight));
  const scoredCs = active.filter((c) => ratings[c.id] !== undefined);
  for (const c of scoredCs) {
    const r = ratings[c.id]!;
    if (!Number.isInteger(r) || r < 0 || r > 10) throw new Error("Ratings must be whole numbers from 0 to 10");
  }
  const scoredWeight = sum(scoredCs.map((c) => c.weight));
  const missing = active.filter((c) => ratings[c.id] === undefined).map((c) => c.id);
  if (scoredWeight.isZero()) {
    return { score: null, coveragePct: new D(0), scored: 0, total: active.length, missingCriterionIds: missing };
  }
  const weighted = sum(scoredCs.map((c) => dec(c.weight).times(ratings[c.id]!)));
  return {
    score: weighted.dividedBy(scoredWeight).times(10).toDecimalPlaces(1, D.ROUND_HALF_UP),
    coveragePct: round2(scoredWeight.dividedBy(totalWeight).times(100)),
    scored: scoredCs.length,
    total: active.length,
    missingCriterionIds: missing,
  };
}
