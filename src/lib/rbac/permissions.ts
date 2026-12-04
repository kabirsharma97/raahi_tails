/**
 * Central permission model. The ONLY place roles are mapped to capabilities.
 * Enforced server-side (DAL / services); the UI merely mirrors it for navigation.
 *
 * Effective permissions = role defaults ∪ explicit per-user grants (UserPermissionGrant).
 * Explicit grants can only ADD capabilities; to restrict, change the user's role.
 */
export const PERMISSIONS = [
  "overview.view",
  // Phase 1
  "scouting.view", "scouting.manage",
  "investment.view", "investment.manage",
  "lease.view", "lease.manage",
  "planning.view", "planning.manage",
  "compliance.view", "compliance.manage",
  // Phase 2
  "accommodation.view", "accommodation.manage", "accommodation.update_status",
  "bookings.view", "bookings.manage",
  "guest_identity.view", // stored ID documents — restricted
  "cafe.view", "cafe.manage", "cafe.record_sales",
  "inventory.view", "inventory.manage",
  "ledger.view", "ledger.record", "ledger.manage",
  "gst.view", "gst.manage",
  "staff.view", "staff.manage", "staff.salary",
  "tasks.own",
  "maintenance.view", "maintenance.manage", "maintenance.update_assigned",
  // Cross-cutting
  "finance.sensitive", // cash balances, profit, runway
  "owner.personal", // owner's personal funds, mutual-fund allocation, confidential partner agreements
  "reports.operational", "reports.financial",
  "export.data",
  "settings.view", "settings.manage",
  "users.manage",
  "audit.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];
export type RoleName = "OWNER" | "PARTNER" | "MANAGER" | "STAFF";

// Restricted views are never bulk-granted: guest IDs, audit trail, salaries (staff.view hides roster from partners too).
const RESTRICTED_VIEWS = new Set<Permission>(["guest_identity.view", "audit.view", "staff.view"]);
const viewAll = PERMISSIONS.filter((p) => p.endsWith(".view") && !RESTRICTED_VIEWS.has(p));

const ROLE_PERMISSIONS: Record<RoleName, ReadonlySet<Permission>> = {
  OWNER: new Set(PERMISSIONS),

  // Business information and finances, read-only by default; no personal-owner data, no salaries, no user admin.
  PARTNER: new Set<Permission>([
    ...viewAll,
    "finance.sensitive", "reports.operational", "reports.financial", "export.data",
  ]),

  // Day-to-day operations. No investments, partner agreements, cash/profit or salaries.
  MANAGER: new Set<Permission>([
    "overview.view",
    "compliance.view", "compliance.manage",
    "accommodation.view", "accommodation.manage", "accommodation.update_status",
    "bookings.view", "bookings.manage",
    "cafe.view", "cafe.manage", "cafe.record_sales",
    "inventory.view", "inventory.manage",
    "ledger.record", // may record operational expenses, cannot see balances
    "staff.view", "staff.manage", "tasks.own",
    "maintenance.view", "maintenance.manage", "maintenance.update_assigned",
    "reports.operational",
  ]),

  // Assigned daily tasks only.
  STAFF: new Set<Permission>([
    "overview.view",
    "accommodation.view", "accommodation.update_status",
    "bookings.view",
    "cafe.record_sales",
    "maintenance.view", "maintenance.update_assigned",
    "tasks.own",
  ]),
};

export interface Principal {
  id: string;
  role: RoleName;
  /** Explicit extra grants for this user. */
  grants?: readonly string[];
}

export function permissionsFor(p: Principal): Set<Permission> {
  const set = new Set<Permission>(ROLE_PERMISSIONS[p.role]);
  for (const g of p.grants ?? []) {
    if ((PERMISSIONS as readonly string[]).includes(g)) set.add(g as Permission);
  }
  return set;
}

export function can(p: Principal, permission: Permission): boolean {
  return permissionsFor(p).has(permission);
}

export class ForbiddenError extends Error {
  constructor(public permission: Permission) {
    super(`Forbidden: missing permission ${permission}`);
    this.name = "ForbiddenError";
  }
}

export function assertCan(p: Principal, permission: Permission): void {
  if (!can(p, permission)) throw new ForbiddenError(permission);
}
