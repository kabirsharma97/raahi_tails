/** Storage abstraction. Local disk now; an S3-compatible provider can implement the same interface later. */
export interface StorageProvider {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
}

/** Keys are server-generated, e.g. "<propertyId>/lease/<cuid>.pdf". Never trust a user-supplied key. */
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_\-./]*$/;
export function assertSafeKey(key: string): void {
  if (!KEY_RE.test(key) || key.includes("..") || key.includes("//") || key.length > 300) {
    throw new Error("Invalid storage key");
  }
}
