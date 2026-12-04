import "server-only";
import { hash, verify } from "@node-rs/argon2";

/** Argon2id (the library default) with OWASP-recommended minimums. */
const OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(plain: string): Promise<string> {
  return hash(plain, OPTS);
}

export async function verifyPassword(hashed: string, plain: string): Promise<boolean> {
  try {
    return await verify(hashed, plain);
  } catch {
    return false;
  }
}

// Used to equalise timing when the email doesn't exist (avoids user enumeration by latency).
let dummy: Promise<string> | undefined;
export function dummyHash(): Promise<string> {
  return (dummy ??= hashPassword("dummy-password-for-timing-0"));
}
