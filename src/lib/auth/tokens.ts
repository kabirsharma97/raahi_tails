import "server-only";
import { env } from "@/lib/env";
import { generateToken, hashTokenWith } from "./token-core";

export { generateToken };
export function hashToken(token: string): string {
  return hashTokenWith(env().APP_SECRET, token);
}
