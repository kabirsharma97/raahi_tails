/**
 * Small in-memory sliding-window limiter for the few unauthenticated endpoints (sign-in, password setup).
 * It protects a single app instance; if you run several instances, put a limit at the reverse proxy too (docs/DEPLOY.md).
 * The per-account lockout in the database (5 failures → 15 minutes) works across instances.
 */
const hits = new Map<string, number[]>();
let lastSweep = 0;

export function rateLimit(key: string, max: number, windowMs: number, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
  if (now - lastSweep > 60_000) { lastSweep = now; for (const [k, v] of hits) if (v.every((t) => now - t > 3_600_000)) hits.delete(k); }
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) { hits.set(key, recent); return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) }; }
  recent.push(now);
  hits.set(key, recent);
  return { allowed: true, retryAfterSec: 0 };
}
export const _resetRateLimits = () => hits.clear();

/** Tunable per deployment; tests and CI raise the ceiling because every browser shares one address. */
export const loginLimit = () => Number(process.env.RATE_LIMIT_AUTH_PER_10MIN ?? 30);
