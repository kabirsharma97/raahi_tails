import {
  LayoutDashboard, MapPinned, Wallet, FileSignature, Calculator, ShieldCheck, BedDouble, CalendarCheck,
  Coffee, Boxes, Receipt, Users, Wrench, BarChart3, Settings, type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/lib/rbac/permissions";

export type Stage = "SETUP" | "LIVE";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Permission needed to see/open the section. */
  permission: Permission;
  /** Other permissions that also open the section (e.g. record-only roles). */
  alsoPermissions?: Permission[];
  /** Which business stage shows this item. Omitted = always. */
  stages?: Stage[];
  /** Roadmap note shown on placeholder pages. */
  milestone: number;
  blurb: string;
}

/**
 * Phase gating (documented in docs/ARCHITECTURE.md):
 *  - Phase 1 only (SETUP): scouting
 *  - Phase 1 → continues in LIVE: investment (budget vs actual), lease (rent reminders), planning
 *  - Phase 2 only (LIVE): accommodation, bookings, café, inventory, staff, maintenance
 *  - Always: overview, compliance, expenses, reports, settings
 */
export const NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard, permission: "overview.view", milestone: 1, blurb: "Business snapshot." },
  { href: "/scouting", label: "Property Scouting", icon: MapPinned, permission: "scouting.view", stages: ["SETUP"], milestone: 2, blurb: "Candidate properties, side-by-side comparison, weighted scorecard and red flags." },
  { href: "/investment", label: "Investment & Setup", icon: Wallet, permission: "investment.view", stages: ["SETUP", "LIVE"], milestone: 2, blurb: "Funding sources, setup budget vs actual and asset/expense classification." },
  { href: "/lease", label: "Lease Management", icon: FileSignature, permission: "lease.view", stages: ["SETUP", "LIVE"], milestone: 2, blurb: "Lease terms, clause checklist, reminders and documents." },
  { href: "/planning", label: "Financial Planning", icon: Calculator, permission: "planning.view", stages: ["SETUP", "LIVE"], milestone: 3, blurb: "Scenario simulator, 36-month forecast and cash runway." },
  { href: "/compliance", label: "Compliance & Documents", icon: ShieldCheck, permission: "compliance.view", milestone: 2, blurb: "Licences, registrations, expiry reminders and inspections." },
  { href: "/accommodation", label: "Accommodation", icon: BedDouble, permission: "accommodation.view", stages: ["LIVE"], milestone: 4, blurb: "Rooms, apartments, dormitories and beds." },
  { href: "/bookings", label: "Bookings", icon: CalendarCheck, permission: "bookings.view", stages: ["LIVE"], milestone: 4, blurb: "Reservations, calendar, payments and daily check-in/out." },
  { href: "/cafe", label: "Café & Restaurant", icon: Coffee, permission: "cafe.view", alsoPermissions: ["cafe.record_sales"], stages: ["LIVE"], milestone: 5, blurb: "Menu, recipes, sales and menu engineering." },
  { href: "/inventory", label: "Inventory", icon: Boxes, permission: "inventory.view", stages: ["LIVE"], milestone: 5, blurb: "Stock, purchases, wastage and theoretical vs actual consumption." },
  { href: "/ledger", label: "Expenses & Transactions", icon: Receipt, permission: "ledger.view", alsoPermissions: ["ledger.record"], milestone: 5, blurb: "Append-only ledger, GST, accounts and reconciliation." },
  { href: "/staff", label: "Staff", icon: Users, permission: "staff.view", alsoPermissions: ["tasks.own"], stages: ["LIVE"], milestone: 6, blurb: "Employees, attendance, leave and tasks." },
  { href: "/maintenance", label: "Maintenance & Safety", icon: Wrench, permission: "maintenance.view", alsoPermissions: ["maintenance.update_assigned"], stages: ["LIVE"], milestone: 6, blurb: "Maintenance tasks, incidents and seasonal safety checklists." },
  { href: "/reports", label: "Reports", icon: BarChart3, permission: "reports.operational", alsoPermissions: ["reports.financial"], milestone: 6, blurb: "Operational and financial reports, GST reports and CSV export." },
  { href: "/settings", label: "Settings", icon: Settings, permission: "settings.view", milestone: 1, blurb: "Property, phase and users." },
];

/** Settings must be reachable by anyone who can see it; ledger.record users reach ledger via its own permission later. */
export function visibleNav(stage: Stage, can: (p: Permission) => boolean): NavItem[] {
  return NAV.filter((n) => (!n.stages || n.stages.includes(stage)) && (can(n.permission) || (n.alsoPermissions ?? []).some(can)));
}

export function findNav(href: string): NavItem | undefined {
  return NAV.find((n) => n.href === href);
}
