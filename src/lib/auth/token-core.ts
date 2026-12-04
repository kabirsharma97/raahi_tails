import { createHmac, randomBytes } from "node:crypto";

/** Pure helpers (no Next/server-only imports) so the seed script and tests can share them. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}
export function hashTokenWith(secret: string, token: string): string {
  return createHmac("sha256", secret).update(token).digest("hex");
}
