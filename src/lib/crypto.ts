import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Field-level encryption for sensitive values (guest ID numbers). AES-256-GCM with a key derived from APP_SECRET
 * (HKDF, purpose-bound). Output format: v1.<iv>.<tag>.<ciphertext> (base64url). Rotating APP_SECRET makes old values
 * undecryptable, so rotate only with a re-encryption step.
 */
const key = (purpose: string) => Buffer.from(hkdfSync("sha256", env().APP_SECRET, "raahi-tails", `field:${purpose}`, 32));

export function encryptField(plain: string, purpose = "guest-id"): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(purpose), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptField(blob: string, purpose = "guest-id"): string {
  const [v, iv, tag, ct] = blob.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Unrecognised encrypted value");
  const d = createDecipheriv("aes-256-gcm", key(purpose), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
}
