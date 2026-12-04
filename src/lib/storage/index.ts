import "server-only";
import { env } from "@/lib/env";
import { LocalDiskProvider } from "./local";
import type { StorageProvider } from "./types";

let provider: StorageProvider | undefined;
export function storage(): StorageProvider {
  if (!provider) {
    const e = env();
    if (e.STORAGE_DRIVER === "local") provider = new LocalDiskProvider(e.STORAGE_LOCAL_DIR);
    else throw new Error("S3 storage driver is not implemented yet (planned); set STORAGE_DRIVER=local");
  }
  return provider;
}
export type { StorageProvider };
