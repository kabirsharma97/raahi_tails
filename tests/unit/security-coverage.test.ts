import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { rateLimit, _resetRateLimits } from "@/lib/rate-limit";
import { PERMISSIONS, can, permissionsFor } from "@/lib/rbac/permissions";

/**
 * Structural guard: it is easy to add a page or action and forget to check permission. These tests read the source and fail
 * if any server action, page or route handler lacks an authorisation call, so a future change can't silently open a hole.
 */
const ROOT = path.resolve(__dirname, "../..");
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = path.join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const rel = (p: string) => path.relative(ROOT, p);

describe("every server action authorises the caller", () => {
  const files = walk(path.join(ROOT, "src/modules")).filter((f) => f.endsWith("actions.ts"));
  it("finds the action files", () => expect(files.length).toBeGreaterThan(10));
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    // helpers such as `const manage = () => actionContext(...)` or `async function ctx() { await authorize(...) }`
    const helpers = [
      ...[...src.matchAll(/const (\w+) = \(\) =>\s*(?:authorize|actionContext)\(/g)].map((m) => m[1]),
      ...[...src.matchAll(/async function (\w+)\(\)\s*\{[\s\S]{0,120}?(?:authorize|actionContext)\(/g)].map((m) => m[1]),
    ];
    const exported = src.split(/\bexport async function /).slice(1);
    it(`${rel(f)}: ${exported.length} actions`, () => {
      for (const body of exported) {
        const name = body.slice(0, body.indexOf("("));
        // Public by design: sign-in, password setup and sign-out (the first two are rate-limited; logout only destroys the caller's session).
        if (rel(f) === "src/modules/auth/actions.ts") continue;
        const ok = /actionContext\(|authorize\(/.test(body) || helpers.some((h) => new RegExp(`\\b${h}\\(\\)`).test(body));
        expect(ok, `${rel(f)} → ${name} has no permission check`).toBe(true);
      }
    });
  }
});

describe("every page is guarded", () => {
  const pages = walk(path.join(ROOT, "src/app/(app)")).filter((f) => /\/page\.tsx$/.test(f));
  it("finds the pages", () => expect(pages.length).toBeGreaterThan(30));
  const STATIC = new Set(["src/app/(app)/forbidden/page.tsx"]); // a fixed "no access" message; the (app) layout already requires sign-in
  for (const f of pages) {
    it(rel(f), () => {
      if (STATIC.has(rel(f))) return;
      const src = readFileSync(f, "utf8");
      expect(/pageContext\(|pageContextAny\(|requirePermission\(|requireAuth\(/.test(src), `${rel(f)} renders without a permission check`).toBe(true);
    });
  }
});

describe("every route handler authenticates", () => {
  const routes = walk(path.join(ROOT, "src/app/api")).filter((f) => /route\.ts$/.test(f));
  const PUBLIC = new Set(["src/app/api/health/route.ts"]); // up/down only
  for (const f of routes) {
    it(rel(f), () => {
      if (PUBLIC.has(rel(f))) return;
      const src = readFileSync(f, "utf8");
      expect(/getAuth\(|requireAuth\(|CRON_SECRET/.test(src), `${rel(f)} has no authentication`).toBe(true);
    });
  }
});

describe("restricted permissions are never bulk-granted", () => {
  it("only the owner can see guest IDs, the audit trail and manage users", () => {
    for (const role of ["PARTNER", "MANAGER", "STAFF"] as const) {
      for (const p of ["guest_identity.view", "audit.view", "users.manage", "owner.personal", "ledger.manage"] as const) expect(can({ id: "x", role }, p), `${role} ${p}`).toBe(false);
    }
    expect(permissionsFor({ id: "o", role: "OWNER" }).size).toBe(PERMISSIONS.length);
  });
  it("salary, cash and profit stay away from managers and staff", () => {
    for (const role of ["MANAGER", "STAFF"] as const) for (const p of ["staff.salary", "finance.sensitive", "reports.financial", "export.data", "gst.view", "ledger.view"] as const) expect(can({ id: "x", role }, p), `${role} ${p}`).toBe(false);
  });
});

describe("rate limiter", () => {
  it("allows up to the limit inside the window, then blocks, then recovers", () => {
    _resetRateLimits();
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 60_000, t + i).allowed).toBe(true);
    const blocked = rateLimit("k", 3, 60_000, t + 10);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(rateLimit("other", 3, 60_000, t + 10).allowed).toBe(true);
    expect(rateLimit("k", 3, 60_000, t + 61_000).allowed).toBe(true);
  });
});
