/**
 * Seasonal safety checklists for a Himalayan guesthouse. These are practical prompts to help you prepare; they are NOT a
 * statement of legal requirements or a safety certification. Local rules and your insurer's conditions are what bind you.
 */
export type Season = "PRE_SEASON" | "MONSOON" | "WINTER";
export const SEASONS: { value: Season; label: string; blurb: string }[] = [
  { value: "PRE_SEASON", label: "Pre-season opening", blurb: "Before the busy months start." },
  { value: "MONSOON", label: "Monsoon & landslide season", blurb: "Roads, drainage and water ingress." },
  { value: "WINTER", label: "Winter & snow", blurb: "Heating, frozen pipes and snow access." },
];
export const SAFETY_ITEMS: Record<Season, { key: string; text: string }[]> = {
  PRE_SEASON: [
    { key: "fire-extinguishers", text: "Fire extinguishers present, in date, and staff know where they are" },
    { key: "smoke-alarms", text: "Smoke alarms / detectors tested" },
    { key: "wiring", text: "Electrical wiring, sockets and geysers inspected by a qualified person" },
    { key: "first-aid", text: "First-aid kit stocked; emergency numbers displayed" },
    { key: "exits", text: "Exits and staircases clear, lit and unobstructed" },
    { key: "water-tank", text: "Water tanks cleaned and drinking water source checked" },
    { key: "cctv-locks", text: "Door locks, windows and CCTV working" },
  ],
  MONSOON: [
    { key: "roof-leaks", text: "Roof, gutters and downpipes cleared and checked for leaks" },
    { key: "drainage", text: "Drains and slope drainage around the building clear" },
    { key: "slope", text: "Retaining walls and slopes above/below the property checked for cracks or movement" },
    { key: "road-access", text: "Alternate route and local road-closure information known; guests warned of delays" },
    { key: "power-backup", text: "Power backup, torches and a charged phone/power bank ready" },
    { key: "damp-electrics", text: "Damp areas checked for electrical hazards" },
    { key: "stock-buffer", text: "Buffer stock of food, water and medicines for road closures" },
  ],
  WINTER: [
    { key: "heating-vent", text: "Heaters and chimneys serviced; rooms ventilated (carbon-monoxide risk with burners)" },
    { key: "pipes", text: "Exposed water pipes insulated; plan to prevent freezing" },
    { key: "snow-access", text: "Snow-clearing plan for the approach and steps; grit or salt available" },
    { key: "blankets", text: "Extra blankets and hot-water arrangements ready" },
    { key: "fuel", text: "Fuel and LPG stock and safe storage checked" },
    { key: "frost-electrics", text: "Outdoor wiring and lights checked for frost damage" },
    { key: "guest-advice", text: "Guests advised on road conditions, clothing and altitude" },
  ],
};
export const INCIDENT_KINDS = ["Guest injury / illness", "Fire or smoke", "Electrical fault", "Water / flooding", "Theft or loss", "Landslide / road closure", "Property damage", "Other"] as const;
