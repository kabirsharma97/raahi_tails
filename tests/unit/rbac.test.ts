import { describe, expect, it } from "vitest";
import { PERMISSIONS, assertCan, can, ForbiddenError, permissionsFor, type RoleName } from "@/lib/rbac/permissions";

const p = (role: RoleName, grants: string[] = []) => ({ id: "u1", role, grants });

describe("RBAC", () => {
  it("owner has every permission", () => {
    expect(permissionsFor(p("OWNER")).size).toBe(PERMISSIONS.length);
  });
  it("manager cannot see investments, personal funds, cash/profit, salaries or admin", () => {
    for (const x of ["investment.view", "owner.personal", "finance.sensitive", "staff.salary", "users.manage", "ledger.view", "audit.view", "guest_identity.view"] as const) {
      expect(can(p("MANAGER"), x), x).toBe(false);
    }
    expect(can(p("MANAGER"), "bookings.manage")).toBe(true);
  });
  it("partner sees business finances but not owner-personal data, salaries or user admin", () => {
    expect(can(p("PARTNER"), "finance.sensitive")).toBe(true);
    expect(can(p("PARTNER"), "investment.view")).toBe(true);
    for (const x of ["owner.personal", "staff.salary", "users.manage", "investment.manage"] as const) expect(can(p("PARTNER"), x), x).toBe(false);
  });
  it("explicit grant lets a partner see owner-personal data", () => {
    expect(can(p("PARTNER", ["owner.personal"]), "owner.personal")).toBe(true);
  });
  it("unknown grant strings are ignored", () => {
    expect(permissionsFor(p("STAFF", ["root.everything"])).size).toBe(permissionsFor(p("STAFF")).size);
  });
  it("staff has no financial, investment, salary or management access", () => {
    for (const x of PERMISSIONS) {
      if (/^(ledger|gst|investment|lease|planning|scouting|finance|owner|users|audit|reports\.financial|export)/.test(x) || x === "staff.salary") {
        expect(can(p("STAFF"), x), x).toBe(false);
      }
    }
  });
  it("only owners hold admin-level permissions by default", () => {
    for (const role of ["PARTNER", "MANAGER", "STAFF"] as const) {
      for (const x of ["users.manage", "audit.view", "settings.manage", "owner.personal"] as const) expect(can(p(role), x), `${role}:${x}`).toBe(false);
    }
  });
  it("assertCan throws ForbiddenError", () => {
    expect(() => assertCan(p("STAFF"), "ledger.view")).toThrow(ForbiddenError);
    expect(() => assertCan(p("OWNER"), "ledger.view")).not.toThrow();
  });
});
