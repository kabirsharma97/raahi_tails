import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateToken, hashTokenWith } from "@/lib/auth/token-core";
import { LocalDiskProvider } from "@/lib/storage/local";
import { assertSafeKey } from "@/lib/storage/types";
import { passwordSchema } from "@/lib/auth/password-policy";

describe("tokens", () => {
  it("generates unique 256-bit URL-safe tokens", () => {
    const a = generateToken(), b = generateToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it("hash is deterministic, keyed, and never equals the token", () => {
    const t = generateToken();
    const h1 = hashTokenWith("s".repeat(32), t);
    expect(h1).toBe(hashTokenWith("s".repeat(32), t));
    expect(h1).not.toBe(hashTokenWith("x".repeat(32), t));
    expect(h1).not.toContain(t);
  });
});

describe("password policy", () => {
  it("enforces length and mixed character types", () => {
    expect(passwordSchema.safeParse("short1").success).toBe(false);
    expect(passwordSchema.safeParse("onlylettersonly").success).toBe(false);
    expect(passwordSchema.safeParse("123456789012").success).toBe(false);
    expect(passwordSchema.safeParse("mountain-view-42").success).toBe(true);
  });
});

describe("storage", () => {
  let dir: string;
  beforeAll(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "raahi-store-")); });
  afterAll(async () => { await fs.rm(dir, { recursive: true, force: true }); });

  it("round-trips a file in nested folders", async () => {
    const s = new LocalDiskProvider(dir);
    await s.put("prop1/lease/abc.pdf", Buffer.from("hello"));
    expect(await s.exists("prop1/lease/abc.pdf")).toBe(true);
    expect((await s.get("prop1/lease/abc.pdf")).toString()).toBe("hello");
    await s.delete("prop1/lease/abc.pdf");
    expect(await s.exists("prop1/lease/abc.pdf")).toBe(false);
  });
  it.each(["../escape", "a/../../b", "/etc/passwd", "a//b", "", ".hidden", "a b", "a\\b"])("rejects unsafe key %j", (key) => {
    expect(() => assertSafeKey(key)).toThrow();
  });
  it("cannot read outside the root", async () => {
    const s = new LocalDiskProvider(dir);
    await expect(s.get("../etc/passwd")).rejects.toThrow();
  });
});
